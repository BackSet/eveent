import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import api from "@/services/api";
import type { Cobro, CuentaPartido, Cumpleanos, GrupoMiembro, TipoCobro } from "@/types";
import { CampoTexto, Pregunta } from "@/components/crear/campos";
import { CampoDinero } from "@/components/cuentas/CampoDinero";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { PresetChips } from "@/components/ui/preset-chips";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { diferencia, dineroEditable, formatDinero, leerDinero, personas, restar, sugerirCuotas, sumar } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

interface CobroDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tipo: TipoCobro;
  /** Uno, o varios si el partido se puede anotar en más de un grupo. */
  grupos: (CuentaPartido["grupos"][number] & Pick<Cumpleanos["grupos"][number], "partido">)[];
  /** Null = nuevo. */
  cobro?: Cobro | null;
  /** Solo en partidos: cuál es y entre cuántas personas se reparte, según la convocatoria. */
  partido?: { id: number; personas: number };
  /** Solo en cumpleaños nuevos: de quién y qué día. */
  cumple?: Pick<Cumpleanos, "usuarioId" | "nombre" | "fecha">;
  /** Dinero libre en la caja, para los eventos. */
  disponible?: number;
  onGuardado: (cobro: Cobro) => void;
}

interface Invitado {
  aporteId?: number;
  nombre: string;
}

const TITULOS: Record<TipoCobro, [nuevo: string, editar: string]> = {
  PARTIDO: ["Costo del partido", "Costo del partido"],
  EVENTO: ["Crear evento", "Editar evento"],
  FONDO: ["Recaudar fondos", "Editar recaudación"],
  CUMPLEANOS: ["Organizar cumpleaños", "Editar cumpleaños"],
};

const DESCRIPCIONES: Record<TipoCobro, string> = {
  PARTIDO: "Paga cada persona que va. Lo que sobre queda en la caja del grupo.",
  EVENTO: "Una cena, un paseo, lo que quieran. Pueden usar la caja y completar entre todos.",
  FONDO: "Todo lo que pongan entra en la caja del grupo.",
  CUMPLEANOS: "",
};

/** Poner o cambiar cuánto cuesta algo y cuánto paga cada quien. */
export function CobroDialog({ open, onOpenChange, tipo, grupos, cobro, partido, cumple, disponible = 0, onGuardado }: CobroDialogProps) {
  const toast = useToast();
  const [grupoId, setGrupoId] = useState<number>();
  const [nombre, setNombre] = useState("");
  const [fecha, setFecha] = useState("");
  const [costo, setCosto] = useState("");
  const [cuota, setCuota] = useState("");
  const [aporteCaja, setAporteCaja] = useState("");
  /** Un cumpleaños se celebra en el partido cercano, si lo hay, o aparte. */
  const [enPartido, setEnPartido] = useState(true);
  const [miembros, setMiembros] = useState<GrupoMiembro[]>([]);
  const [elegidos, setElegidos] = useState<number[]>([]);
  const [invitados, setInvitados] = useState<Invitado[]>([]);
  const [nuevoInvitado, setNuevoInvitado] = useState("");
  const [verLista, setVerLista] = useState(false);
  const [listo, setListo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const esPartido = tipo === "PARTIDO";
  const esCumple = tipo === "CUMPLEANOS";
  const grupo = grupos.find((g) => g.id === grupoId) ?? grupos[0];
  const cercano = esCumple && !cobro ? grupo?.partido : null;
  const dondeSeCobra = partido ?? (cercano && enPartido ? cercano : undefined);
  const pagaQuienVa = esPartido || !!dondeSeCobra;
  const festejado = cobro?.homenajeadoNombre ?? cumple?.nombre;

  useEffect(() => {
    if (!open) return;
    const ultimo = grupos[0];
    setGrupoId(ultimo?.id);
    setNombre(cobro?.nombre ?? "");
    setFecha(cobro?.fecha ?? cumple?.fecha ?? "");
    setEnPartido(true);
    setCosto(dineroEditable(cobro ? cobro.costo : esPartido ? ultimo?.ultimoCosto : null));
    setCuota(dineroEditable(cobro ? cobro.cuota : esPartido ? ultimo?.ultimaCuota : null));
    setAporteCaja(dineroEditable(cobro?.aporteCaja));
    setElegidos((cobro?.personas ?? []).flatMap((p) => p.usuarioId ?? []));
    setInvitados((cobro?.personas ?? []).filter((p) => !p.usuarioId).map((p) => ({ aporteId: p.aporteId!, nombre: p.nombre })));
    setNuevoInvitado("");
    setVerLista(false);
    setError("");
    setListo(false);
  }, [open]);

  useEffect(() => {
    if (!open || pagaQuienVa || !grupo) return;
    let cancelado = false;
    api
      .get<GrupoMiembro[]>(`/api/grupos/${grupo.id}/jugadores`)
      .then(({ data: todos }) => {
        if (cancelado) return;
        const data = todos.filter((m) => m.id !== (cumple?.usuarioId ?? cobro?.homenajeadoId));
        // Quien dejó el grupo pero sigue en el evento también tiene que verse.
        const fuera = (cobro?.personas ?? [])
          .filter((p) => p.usuarioId && !data.some((m) => m.id === p.usuarioId))
          .map((p) => ({ id: p.usuarioId!, nombre: p.nombre, username: p.username ?? undefined, email: "" }));
        setMiembros([...data, ...fuera]);
        if (!cobro) setElegidos(data.map((m) => m.id));
        setListo(true);
      })
      .catch((err) => !cancelado && setError(getApiErrorMessage(err)));
    return () => {
      cancelado = true;
    };
    // Solo al abrir: una recarga de fondo no debe pisar lo que se está escribiendo.
  }, [open, pagaQuienVa, grupo?.id]);

  function elegirGrupo(id: number) {
    const g = grupos.find((x) => x.id === id);
    setGrupoId(id);
    if (esCumple) return;
    setCosto(dineroEditable(g?.ultimoCosto));
    setCuota(dineroEditable(g?.ultimaCuota));
  }

  const invitadoPendiente = nuevoInvitado.trim();
  const listaInvitados = invitadoPendiente ? [...invitados, { nombre: invitadoPendiente }] : invitados;
  const n = pagaQuienVa ? (dondeSeCobra?.personas ?? 0) : elegidos.length + listaInvitados.length;
  const montoCosto = leerDinero(costo) ?? 0;
  const montoCuota = leerDinero(cuota) ?? 0;
  const montoCaja = tipo === "EVENTO" ? (leerDinero(aporteCaja) ?? 0) : 0;
  const maximoCaja = Math.max(0, disponible + (cobro?.aporteCaja ?? 0));
  const cajaExcedida = montoCaja > maximoCaja;
  const sugeridas = tipo === "FONDO" ? [] : sugerirCuotas(restar(montoCosto, montoCaja), n);
  const queda = diferencia({ costo: montoCosto, aporteCaja: montoCaja, cuota: montoCuota, personas: n });
  const valido =
    (listo || pagaQuienVa) && !cajaExcedida && (tipo === "FONDO" || montoCosto > 0) && (pagaQuienVa || ((esCumple ? !!fecha : !!nombre.trim()) && n > 0));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    const datos = {
      tipo,
      convocatoriaId: dondeSeCobra?.id,
      homenajeadoId: cumple?.usuarioId,
      nombre: nombre.trim(),
      fecha: fecha || null,
      costo: montoCosto,
      cuota: montoCuota,
      aporteCaja: montoCaja,
      ...(!pagaQuienVa && { usuarioIds: elegidos, invitados: listaInvitados }),
    };
    try {
      const { data } = cobro
        ? await api.put<Cobro>(`/api/cuentas/cobros/${cobro.id}`, datos)
        : await api.post<Cobro>(`/api/grupos/${grupo.id}/cuentas/cobros`, datos);
      onOpenChange(false);
      toast.success(cobro ? "Cambios guardados" : esPartido ? "Costo guardado" : esCumple ? "Cumpleaños organizado" : tipo === "EVENTO" ? "Evento creado" : "Recaudación creada");
      onGuardado(data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  function anadirInvitado() {
    if (!invitadoPendiente) return;
    setInvitados(listaInvitados);
    setNuevoInvitado("");
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={TITULOS[tipo][cobro ? 1 : 0]}
      description={esCumple ? `Es sorpresa: ${festejado} no verá nada de esto.` : DESCRIPCIONES[tipo]}
      onSubmit={guardar}
      submitLabel={cobro || esPartido || esCumple ? "Guardar" : tipo === "EVENTO" ? "Crear evento" : "Empezar"}
      disabled={!valido}
      loading={guardando}
      error={error}
      className="sm:max-w-lg"
    >
      {!cobro && grupos.length > 1 && (
        <CampoTexto id="cobro-grupo" label="¿En qué grupo lo anotas?">
          <select
            id="cobro-grupo"
            value={grupo?.id}
            onChange={(e) => elegirGrupo(Number(e.target.value))}
            className="select-native h-11 w-full rounded-md border border-input pl-3 text-base"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </CampoTexto>
      )}

      {cercano && (
        <PresetChips
          label="¿Dónde se celebra?"
          activeId={enPartido ? "partido" : "aparte"}
          options={[
            { id: "partido", label: `En el partido: ${formatDia(cercano.fechaHora)}`, onClick: () => setEnPartido(true) },
            { id: "aparte", label: "Otro día", onClick: () => setEnPartido(false) },
          ]}
        />
      )}

      {!esPartido && !esCumple && (
        <CampoTexto id="cobro-nombre" label="Nombre">
          <Input
            id="cobro-nombre"
            maxLength={150}
            placeholder={tipo === "EVENTO" ? "Cena navideña" : "Uniformes nuevos"}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </CampoTexto>
      )}

      {(tipo === "EVENTO" || (esCumple && !pagaQuienVa)) && (
        <CampoTexto id="cobro-fecha" label="Día" opcional={!esCumple}>
          <Input id="cobro-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-44" />
        </CampoTexto>
      )}

      {tipo !== "FONDO" && (
        <CampoTexto id="cobro-costo" label={esPartido ? "Cuesta la cancha" : esCumple ? "Cuesta el pastel" : "Cuesta en total"}>
          <CampoDinero id="cobro-costo" value={costo} onChange={setCosto} />
        </CampoTexto>
      )}

      {tipo === "EVENTO" && maximoCaja > 0 && (
        <div className="space-y-2">
          <CampoTexto id="cobro-caja" label="Sale de la caja" opcional>
            <CampoDinero id="cobro-caja" value={aporteCaja} onChange={setAporteCaja} aria-invalid={cajaExcedida} />
          </CampoTexto>
          <p className={cajaExcedida ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            Hay {formatDinero(maximoCaja)} libres en la caja.
          </p>
          {montoCosto > 0 && montoCaja !== Math.min(maximoCaja, montoCosto) && (
            <Button type="button" variant="outline" size="sm" onClick={() => setAporteCaja(dineroEditable(Math.min(maximoCaja, montoCosto)))}>
              Usar {formatDinero(Math.min(maximoCaja, montoCosto))}
            </Button>
          )}
        </div>
      )}

      {!pagaQuienVa && !verLista && listo && (
        <div className="flex items-center justify-between gap-3">
          <p>
            <span className="font-semibold">Participan</span>{" "}
            {elegidos.length === miembros.length && listaInvitados.length === 0 ? `${esCumple ? "todos los demás" : "todo el grupo"} (${n})` : personas(n)}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => setVerLista(true)}>
            Cambiar
          </Button>
        </div>
      )}

      {!pagaQuienVa && verLista && (
        <Pregunta titulo={`¿Quiénes participan?${n > 0 ? ` (${n})` : ""}`}>
          {miembros.length > 0 && (
            <>
              <ul aria-label="Personas del grupo" className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {miembros.map((m) => (
                  <li key={m.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-accent">
                      <Checkbox
                        checked={elegidos.includes(m.id)}
                        onCheckedChange={(v) => setElegidos(v === true ? [...elegidos, m.id] : elegidos.filter((id) => id !== m.id))}
                      />
                      <PlayerIdentity nombre={m.nombre} username={m.username} variant="list" className="min-w-0 flex-1" />
                    </label>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setElegidos(elegidos.length === miembros.length ? [] : miembros.map((m) => m.id))}
              >
                {elegidos.length === miembros.length ? "Quitar a todos" : "Elegir a todos"}
              </Button>
            </>
          )}
          {invitados.length > 0 && (
            <ul aria-label="Invitados" className="divide-y divide-border rounded-md border border-border">
              {invitados.map((i, indice) => (
                <li key={i.aporteId ?? `nuevo-${indice}`} className="flex items-center gap-3 py-1 pl-3 pr-1">
                  <PlayerIdentity nombreExterno={i.nombre} variant="list" className="min-w-0 flex-1" />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Quitar a ${i.nombre}`} onClick={() => setInvitados(invitados.filter((x) => x !== i))}>
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Input
              aria-label="Añadir a alguien sin cuenta"
              maxLength={120}
              placeholder="Alguien que no está en el grupo"
              value={nuevoInvitado}
              onChange={(e) => setNuevoInvitado(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                anadirInvitado();
              }}
            />
            <Button type="button" variant="outline" size="icon" aria-label="Añadir" disabled={!invitadoPendiente} onClick={anadirInvitado}>
              <Plus aria-hidden />
            </Button>
          </div>
        </Pregunta>
      )}

      <div className="space-y-2">
        <CampoTexto id="cobro-cuota" label={esCumple && dondeSeCobra ? "Pone cada persona, además de la cancha" : "Pone cada persona"} opcional={tipo === "FONDO"}>
          <CampoDinero id="cobro-cuota" value={cuota} onChange={setCuota} />
        </CampoTexto>
        {tipo === "FONDO" && <p className="text-sm text-muted-foreground">Déjalo vacío si cada quien pone lo que quiera.</p>}
        <PresetChips
          label="Cuotas que cubren el costo"
          activeId={String(montoCuota)}
          options={sugeridas.map((s) => ({ id: String(s), label: formatDinero(s), onClick: () => setCuota(dineroEditable(s)) }))}
        />
      </div>

      {n > 0 && montoCuota > 0 && (tipo === "FONDO" || montoCosto > 0) && (
        <p role="status" className={`callout ${queda < 0 ? "tone-warning" : "tone-success"}`}>
          {tipo === "FONDO"
            ? `Si pagan ${personas(n)}, entran ${formatDinero(queda)} en la caja.`
            : `Si pagan ${personas(n)}, juntan ${formatDinero(montoCuota * n)}. ` +
              (queda > 0
                ? esCumple
                  ? `Alcanza y sobran ${formatDinero(queda)}.`
                  : `Alcanza y ${formatDinero(queda)} van a la caja.`
                : queda === 0
                  ? "Alcanza justo."
                  : `Faltan ${formatDinero(-queda)}${esCumple ? "." : ", que saldrían de la caja."}`)}
          {!!cercano?.cuota && enPartido && ` Con la cancha, cada persona pone ${formatDinero(sumar(cercano.cuota, montoCuota))}.`}
        </p>
      )}
    </FormModal>
  );
}
