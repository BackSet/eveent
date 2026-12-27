import { useMemo, useState } from "react";
import { Check, ListChecks, MoreVertical, Pencil, Phone, Trash2, UserPlus, X } from "lucide-react";
import api from "@/services/api";
import type { Asistencia } from "@/types";
import { AutoAceptadaBadge } from "@/components/ui/auto-aceptada-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { Spinner } from "@/components/ui/spinner";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/hooks/useAuth";
import { nombreJugador, posicionesDe } from "@/lib/alineacion";
import { getApiErrorMessage } from "@/lib/constants";
import { canManageAsistencia, type ConvocatoriaCapabilities } from "@/lib/permissions";
import { cn } from "@/lib/utils";

interface JugadoresPanelProps {
  asistencias: Asistencia[];
  caps: ConvocatoriaCapabilities;
  /** Partido empezado, terminado o cancelado. */
  soloLectura: boolean;
  onCambio: () => void;
  onEditar: (asistencia: Asistencia) => void;
  /** Abre la invitación por enlace, si se puede invitar. */
  onInvitar?: () => void;
}

const GRUPOS = [
  { estado: "ASISTIRE", titulo: "Van" },
  { estado: "LISTA_ESPERA", titulo: "En espera", ayuda: "Si alguien se baja, entra la primera persona de la lista." },
  { estado: "PENDIENTE", titulo: "Sin responder" },
  { estado: "NO_ASISTIRE", titulo: "No van" },
];

const esInvitado = (a: Asistencia) => a.nombreExterno != null || a.invitadoPorId != null;
const porLlegada = (a: Asistencia, b: Asistencia) =>
  new Date(a.fechaRespuesta).getTime() - new Date(b.fechaRespuesta).getTime();

/** Quiénes van, quiénes esperan y quiénes faltan por contestar. Los invitados se gestionan en su propia fila. */
export function JugadoresPanel({ asistencias, caps, soloLectura, onCambio, onEditar, onInvitar }: JugadoresPanelProps) {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [seleccion, setSeleccion] = useState<number[] | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const grupos = useMemo(
    () =>
      GRUPOS.map((g) => ({ ...g, personas: asistencias.filter((a) => a.estado === g.estado).sort(porLlegada) })).filter(
        (g) => g.personas.length > 0
      ),
    [asistencias]
  );
  const invitados = asistencias.filter(esInvitado);
  const puedeSeleccionar = !soloLectura && caps.canManageAllAttendance && invitados.length > 1;
  const elegidos = seleccion ?? [];

  async function ejecutar(accion: () => Promise<unknown>, exito: string) {
    setOcupado(true);
    try {
      await accion();
      toast.success(exito);
      setSeleccion(null);
      onCambio();
    } catch (err) {
      toast.error("No se pudo guardar", getApiErrorMessage(err));
    } finally {
      setOcupado(false);
    }
  }

  const cambiarEstado = (ids: number[], estado: string) =>
    ejecutar(
      () => Promise.all(ids.map((id) => api.put(`/api/asistencias/${id}`, { estado }))),
      ids.length === 1 ? "Respuesta actualizada" : `${ids.length} respuestas actualizadas`
    );

  async function quitar(ids: number[], nombre: string) {
    const ok = await confirm({
      title: `Quitar a ${nombre}`,
      description: "Deja su plaza libre en este partido.",
      confirmLabel: "Quitar",
      variant: "danger",
    });
    if (!ok) return;
    await ejecutar(
      () => (ids.length === 1 ? api.delete(`/api/asistencias/${ids[0]}`) : api.delete(`/api/asistencias/bulk?ids=${ids.join(",")}`)),
      ids.length === 1 ? `Quitaste a ${nombre}` : `Quitaste a ${nombre} del partido`
    );
  }

  if (grupos.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay nadie"
        description={onInvitar ? "Comparte el enlace para que se apunte tu gente." : "Aquí verás quién va en cuanto alguien responda."}
        action={
          onInvitar && (
            <Button variant="outline" onClick={onInvitar}>
              <UserPlus aria-hidden /> Invitar
            </Button>
          )
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {puedeSeleccionar && (
        <div className="flex flex-wrap items-center gap-2">
          {seleccion === null ? (
            <Button variant="outline" size="sm" onClick={() => setSeleccion([])}>
              <ListChecks aria-hidden /> Seleccionar invitados
            </Button>
          ) : (
            <>
              <p className="mr-auto text-sm font-semibold" role="status">
                {elegidos.length === 1 ? "1 elegido" : `${elegidos.length} elegidos`}
              </p>
              <Button variant="ghost" size="sm" onClick={() => setSeleccion(elegidos.length === invitados.length ? [] : invitados.map((a) => a.id))}>
                {elegidos.length === invitados.length ? "Ninguno" : "Todos"}
              </Button>
              <Button variant="outline" size="sm" disabled={ocupado || !elegidos.length} onClick={() => cambiarEstado(elegidos, "ASISTIRE")}>
                <Check aria-hidden /> Van
              </Button>
              <Button variant="outline" size="sm" disabled={ocupado || !elegidos.length} onClick={() => cambiarEstado(elegidos, "NO_ASISTIRE")}>
                <X aria-hidden /> No van
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={ocupado || !elegidos.length}
                onClick={() => {
                  const uno = elegidos.length === 1 && asistencias.find((a) => a.id === elegidos[0]);
                  void quitar(elegidos, uno ? nombreJugador(uno) : `${elegidos.length} invitados`);
                }}
              >
                {ocupado ? <Spinner /> : <Trash2 aria-hidden />} Quitar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSeleccion(null)}>
                Listo
              </Button>
            </>
          )}
        </div>
      )}

      {grupos.map((grupo) => (
        <section key={grupo.estado} aria-labelledby={`jugadores-${grupo.estado}`}>
          <h3 id={`jugadores-${grupo.estado}`} className="flex items-baseline gap-2 font-semibold">
            {grupo.titulo} <span className="marcador text-sm text-muted-foreground">{grupo.personas.length}</span>
          </h3>
          {grupo.ayuda && <p className="text-sm text-muted-foreground">{grupo.ayuda}</p>}
          <ol className="mt-2 divide-y divide-border rounded-lg border border-border bg-card px-4">
            {grupo.personas.map((a, i) => {
              const gestionable = !soloLectura && esInvitado(a) && canManageAsistencia(caps, a, user?.id);
              const seleccionable = seleccion !== null && esInvitado(a);
              const nombre = nombreJugador(a);
              const detalle = [posicionesDe(a).slice(0, 2).join(", "), a.bandoNombre].filter(Boolean).join(" · ");
              return (
                <li key={a.id} className="flex min-h-14 items-center gap-3 py-2">
                  {seleccionable && (
                    <Checkbox
                      checked={elegidos.includes(a.id)}
                      onCheckedChange={(v) => setSeleccion(v ? [...elegidos, a.id] : elegidos.filter((id) => id !== a.id))}
                      aria-label={`Elegir a ${nombre}`}
                    />
                  )}
                  {grupo.estado === "LISTA_ESPERA" && <span className="marcador w-5 text-center">{i + 1}</span>}
                  <div className={cn("min-w-0 flex-1", grupo.estado === "NO_ASISTIRE" && "opacity-70")}>
                    <PlayerIdentity
                      nombre={a.usuarioNombre}
                      username={a.usuarioUsername}
                      nombreExterno={a.nombreExterno}
                      invitadoPorNombre={a.invitadoPorNombre}
                      variant="list"
                    />
                    {(detalle || a.viaEnlace) && (
                      <p className="pl-12 text-sm text-muted-foreground sm:hidden">
                        {[detalle, a.viaEnlace && "Entró por el enlace"].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  {a.usuarioId === user?.id && a.autoAceptada && <AutoAceptadaBadge />}
                  <span className="hidden max-w-[45%] text-right text-sm text-muted-foreground sm:block">
                    {[detalle, a.viaEnlace && "Entró por el enlace"].filter(Boolean).join(" · ")}
                  </span>
                  {a.telefonoExterno && (
                    <Button asChild variant="ghost" size="icon">
                      <a href={`tel:${a.telefonoExterno.replace(/[^+0-9]/g, "")}`} aria-label={`Llamar a ${nombre}, ${a.telefonoExterno}`} title={a.telefonoExterno}>
                        <Phone aria-hidden />
                      </a>
                    </Button>
                  )}
                  {gestionable && seleccion === null && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="-mr-3" aria-label={`Opciones de ${nombre}`} disabled={ocupado}>
                          <MoreVertical aria-hidden />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {a.estado !== "ASISTIRE" && (
                          <DropdownMenuItem onSelect={() => cambiarEstado([a.id], "ASISTIRE")}>
                            <Check aria-hidden /> Marcar que va
                          </DropdownMenuItem>
                        )}
                        {a.estado !== "NO_ASISTIRE" && (
                          <DropdownMenuItem onSelect={() => cambiarEstado([a.id], "NO_ASISTIRE")}>
                            <X aria-hidden /> Marcar que no va
                          </DropdownMenuItem>
                        )}
                        {a.nombreExterno && (
                          <DropdownMenuItem onSelect={() => onEditar(a)}>
                            <Pencil aria-hidden /> Editar nombre y posición
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => quitar([a.id], nombre)}>
                          <Trash2 aria-hidden /> Quitar del partido
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
