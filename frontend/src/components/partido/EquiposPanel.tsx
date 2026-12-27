import { useMemo, useState, type CSSProperties } from "react";
import { Copy, Pencil, Plus, Share2, Shuffle, Trash2 } from "lucide-react";
import api from "@/services/api";
import type { Asistencia, BandoConvocatoria, Convocatoria } from "@/types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { Spinner } from "@/components/ui/spinner";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { esDelBando, nombreJugador, posicionesDe, textoAlineacion } from "@/lib/alineacion";
import { getApiErrorMessage, getTeamColorHex } from "@/lib/constants";
import { logError } from "@/lib/utils";

interface EquiposPanelProps {
  conv: Convocatoria;
  asistencias: Asistencia[];
  bandos: BandoConvocatoria[];
  /** Quien organiza, mientras el partido no haya empezado. */
  puedeOrganizar: boolean;
  onCambio: () => void;
  onNuevoEquipo: () => void;
  onEditarEquipo: (bando: BandoConvocatoria) => void;
}

/** Valor que entiende el servidor como «sin equipo». */
const SIN_EQUIPO = -1;

/** Repartir a la gente en equipos y compartir el resultado. */
export function EquiposPanel({ conv, asistencias, bandos, puedeOrganizar, onCambio, onNuevoEquipo, onEditarEquipo }: EquiposPanelProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const porGrupos = conv.modoFormacion === "EQUIPOS_POR_GRUPO";
  const minimo = conv.deporteEsPorEquipos === false ? 1 : 2;
  const [cantidadElegida, setCantidadElegida] = useState<number | null>(null);
  const [armando, setArmando] = useState(false);
  const cantidad = cantidadElegida ?? Math.max(minimo, bandos.length || minimo);

  const van = useMemo(() => asistencias.filter((a) => a.estado === "ASISTIRE"), [asistencias]);
  const equipos = useMemo(
    () => bandos.map((team) => ({ team, players: van.filter((a) => esDelBando(a, team)) })),
    [bandos, van]
  );
  const sinEquipo = van.filter((a) => a.bandoId == null && a.bandoNombre == null);
  const repartidos = equipos.some((e) => e.players.length > 0);
  const puedeCompartir = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const faltanParaArmar = cantidad - van.length;

  async function armar() {
    if (repartidos) {
      const ok = await confirm({
        title: "Volver a armar los equipos",
        description: "Se reparte a todos otra vez y se pierden los cambios que hayas hecho a mano.",
        confirmLabel: "Volver a armar",
        variant: "warning",
      });
      if (!ok) return;
    }
    setArmando(true);
    try {
      await api.post(`/api/convocatorias/${conv.id}/matchmaking?numEquipos=${cantidad}`);
      toast.success("Equipos listos", "Puedes mover a cualquiera de un equipo a otro.");
      onCambio();
    } catch (err) {
      toast.error("No se pudieron armar los equipos", getApiErrorMessage(err));
    } finally {
      setArmando(false);
    }
  }

  async function mover(asistencia: Asistencia, bandoId: number) {
    try {
      await api.put(`/api/asistencias/${asistencia.id}`, { bandoId, estado: "ASISTIRE" });
      onCambio();
    } catch (err) {
      toast.error(`No se pudo mover a ${nombreJugador(asistencia)}`, getApiErrorMessage(err));
    }
  }

  async function eliminar(bando: BandoConvocatoria) {
    const ok = await confirm({
      title: `Eliminar ${bando.nombre}`,
      description: "Sus jugadores siguen en el partido, pero quedan sin equipo.",
      confirmLabel: "Eliminar equipo",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/bandos/${bando.id}`);
      toast.success("Equipo eliminado", bando.nombre);
      onCambio();
    } catch (err) {
      toast.error("No se pudo eliminar", getApiErrorMessage(err));
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${textoAlineacion(conv, equipos, sinEquipo)}\n${window.location.href}`);
      toast.success("Equipos copiados", "Pégalos en el chat del grupo.");
    } catch (err) {
      logError("Error al copiar los equipos", err);
      toast.error("No se pudo copiar", "Tu navegador no lo permite.");
    }
  }

  async function compartir() {
    try {
      await navigator.share({ title: conv.titulo, text: textoAlineacion(conv, equipos, sinEquipo), url: window.location.href });
    } catch (err) {
      if ((err as DOMException)?.name !== "AbortError") await copiar();
    }
  }

  const jugador = (a: Asistencia) => (
    <li key={a.id} className="lineup-player-row">
      <PlayerIdentity
        nombre={a.usuarioNombre}
        nombreExterno={a.nombreExterno}
        invitadoPorNombre={a.nombreExterno ? a.invitadoPorNombre : null}
        detalle={a.posicionAsignadaNombre ?? posicionesDe(a)[0]}
        variant="lineup"
        className="min-w-0 flex-1 basis-28"
      />
      {puedeOrganizar && bandos.length > 0 && (
          <select
            value={bandos.find((b) => esDelBando(a, b))?.id ?? SIN_EQUIPO}
            onChange={(e) => mover(a, Number(e.target.value))}
            aria-label={`Equipo de ${nombreJugador(a)}`}
            className="select-native min-h-9 max-w-40 rounded-md border border-input bg-card pl-3 text-sm font-semibold pointer-coarse:min-h-11"
          >
            <option value={SIN_EQUIPO}>Sin equipo</option>
            {bandos.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
      )}
    </li>
  );

  return (
    <div className="space-y-4">
      {puedeOrganizar && (
        <div className="grid gap-4 rounded-lg border border-border bg-card p-4">
          <div>
            <h3 className="font-semibold">{porGrupos ? "Un equipo por grupo" : "Armar equipos parejos"}</h3>
            <p className="text-sm text-muted-foreground">
              {porGrupos
                ? `Cada grupo juega como un equipo${conv.cupoMaximo ? `, con ${conv.cupoMaximo} plazas cada uno` : ""}. Si se llena, el resto queda en espera.`
                : `Repartimos a los ${van.length} que van según sus posiciones. Después puedes mover a quien quieras.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!porGrupos && (
              <>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <span className="sr-only">Cantidad de equipos</span>
                  <select
                    value={cantidad}
                    onChange={(e) => setCantidadElegida(Number(e.target.value))}
                    className="select-native min-h-11 rounded-md border border-input bg-card pl-3 font-semibold"
                  >
                    {Array.from({ length: 9 - minimo }, (_, i) => i + minimo).map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? "1 equipo" : `${n} equipos`}
                      </option>
                    ))}
                  </select>
                </label>
                <Button onClick={armar} variant={repartidos ? "outline" : "default"} disabled={armando || faltanParaArmar > 0}>
                  {armando ? <Spinner /> : <Shuffle aria-hidden />}
                  {repartidos ? "Volver a armar" : "Armar equipos"}
                </Button>
              </>
            )}
            <Button variant="outline" onClick={onNuevoEquipo}>
              <Plus aria-hidden /> Añadir equipo
            </Button>
          </div>
          {!porGrupos && faltanParaArmar > 0 && (
            <p className="text-sm text-muted-foreground">
              {faltanParaArmar === 1 ? "Falta que confirme 1 persona más" : `Faltan ${faltanParaArmar} confirmados`} para armar {cantidad}{" "}
              {cantidad === 1 ? "equipo" : "equipos"}.
            </p>
          )}
        </div>
      )}

      {bandos.length === 0 && !puedeOrganizar ? (
        <EmptyState title="Aún no hay equipos" description="Los verás aquí cuando quien organiza los arme." />
      ) : (
        <>
          {repartidos && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={copiar}>
                <Copy aria-hidden /> Copiar para el chat
              </Button>
              {puedeCompartir && (
                <Button variant="outline" size="sm" onClick={compartir}>
                  <Share2 aria-hidden /> Compartir
                </Button>
              )}
            </div>
          )}

          <div className="lineup-board">
            {equipos.map(({ team, players }) => (
              <article
                key={team.id}
                className="lineup-team"
                style={{ "--lineup-team-color": getTeamColorHex(team.color ?? "") } as CSSProperties}
              >
                <header className="lineup-team-header">
                  <h3 className="lineup-team-name min-w-0">
                    {team.nombre}{" "}
                    <span className="lineup-team-count ml-1 text-muted-foreground">
                      {players.length}
                      {porGrupos && conv.cupoMaximo ? `/${conv.cupoMaximo}` : ""}
                    </span>
                  </h3>
                  {puedeOrganizar && (
                    <div className="-mr-2 flex shrink-0">
                      <Button variant="ghost" size="icon" onClick={() => onEditarEquipo(team)} aria-label={`Editar ${team.nombre}`}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => eliminar(team)} aria-label={`Eliminar ${team.nombre}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  )}
                </header>
                {players.length > 0 ? (
                  <ol className="lineup-team-roster">{players.map(jugador)}</ol>
                ) : (
                  <p className="lineup-team-empty">Sin jugadores todavía</p>
                )}
              </article>
            ))}
          </div>

          {bandos.length > 0 && sinEquipo.length > 0 && (
            <section aria-labelledby="sin-equipo" className="rounded-lg border border-dashed border-input">
              <h3 id="sin-equipo" className="px-4 pt-3 font-semibold">
                Sin equipo <span className="marcador text-sm text-muted-foreground">{sinEquipo.length}</span>
              </h3>
              <ol className="lineup-bench-list">{sinEquipo.map(jugador)}</ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}
