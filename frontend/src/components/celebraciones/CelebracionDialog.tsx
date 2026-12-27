import { useEffect, useState } from "react";
import api from "@/services/api";
import type { Cobro, FechaEspecial, MotivoCelebracion, PartidoCercano } from "@/types";
import { CampoTexto, Pregunta } from "@/components/crear/campos";
import { CampoDinero } from "@/components/cuentas/CampoDinero";
import { Participantes, useParticipantes } from "@/components/cuentas/Participantes";
import { Checkbox } from "@/components/ui/checkbox";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/hooks/useAuth";
import { MOTIVOS, finDeSemanaSiguiente, proximoCumpleanos } from "@/lib/celebraciones";
import { getApiErrorMessage } from "@/lib/constants";
import { diferencia, dineroEditable, fechaLocal, formatDinero, leerDinero, personas, sugerirCuotas, sumar } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

interface CelebracionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grupos: { id: number; nombre: string }[];
  /** El cumpleaños que se quiere celebrar; sin él, se pregunta qué celebran. */
  fecha?: FechaEspecial;
  /** Para cambiar una que ya existe. */
  cobro?: Cobro | null;
  /** El partido desde el que se abre; sin él, se busca uno cerca del día. */
  convocatoriaId?: number;
  onGuardado: (cobro: Cobro) => void;
}

const OTRA_PERSONA = "otra";
const claseSelect = "select-native h-11 w-full rounded-md border border-input pl-3 text-base";

/** Organizar un cumpleaños, una boda o lo que sea: cuándo se celebra, en qué se gasta y quién lo sabe. */
export function CelebracionDialog({ open, onOpenChange, grupos, fecha, cobro, convocatoriaId, onGuardado }: CelebracionDialogProps) {
  const toast = useToast();
  const { user } = useAuth();
  const [grupoId, setGrupoId] = useState(grupos[0]?.id);
  const [motivo, setMotivo] = useState<MotivoCelebracion>("CUMPLEANOS");
  /** Id de alguien del grupo, OTRA_PERSONA o vacío. */
  const [quien, setQuien] = useState("");
  const [nombre, setNombre] = useState("");
  const [dia, setDia] = useState("");
  /** "partido", "otro" o un día. Null = lo que se propone. */
  const [cuando, setCuando] = useState<string | null>(null);
  const [otroDia, setOtroDia] = useState("");
  const [partido, setPartido] = useState<PartidoCercano | null>(null);
  const [concepto, setConcepto] = useState("");
  const [costo, setCosto] = useState("");
  const [cuota, setCuota] = useState("");
  const [sorpresa, setSorpresa] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const de = cobro ?? fecha;
    setGrupoId(cobro?.grupoId ?? grupos[0]?.id);
    setMotivo(de?.motivo ?? "CUMPLEANOS");
    setQuien(de?.homenajeadoId ? String(de.homenajeadoId) : "");
    setNombre(cobro?.nombre ?? "");
    setDia(cobro?.fechaEspecial ?? fecha?.fecha ?? "");
    setCuando(cobro?.convocatoriaId ? "partido" : (cobro?.fecha ?? null));
    setOtroDia("");
    setPartido(null);
    setConcepto(cobro?.concepto ?? "");
    setCosto(dineroEditable(cobro?.costo));
    setCuota(dineroEditable(cobro?.cuota));
    setSorpresa(cobro?.sorpresa ?? true);
    setError("");
    // Solo al abrir: una recarga de fondo no debe pisar lo que se está escribiendo.
  }, [open]);

  const nuevaLibre = !cobro && !fecha;
  const homenajeadoId = quien && quien !== OTRA_PERSONA ? Number(quien) : null;
  const participantes = useParticipantes({ open, grupoId, cobro, excluirId: homenajeadoId });
  const homenajeado =
    cobro?.homenajeadoNombre ?? fecha?.homenajeadoNombre ?? participantes.miembros.find((m) => m.id === homenajeadoId)?.nombre;
  const esCumple = motivo === "CUMPLEANOS";
  const puedeSerSorpresa = !!homenajeadoId && homenajeadoId !== user?.id;

  useEffect(() => {
    if (!open || cobro || !dia || !grupoId) return;
    let cancelado = false;
    const filtro = new URLSearchParams({ fecha: dia });
    if (homenajeadoId) filtro.set("homenajeadoId", String(homenajeadoId));
    if (convocatoriaId) filtro.set("convocatoriaId", String(convocatoriaId));
    api
      .get<PartidoCercano | null>(`/api/grupos/${grupoId}/partido-cercano?${filtro}`)
      .then(({ data }) => !cancelado && setPartido(data))
      .catch(() => !cancelado && setPartido(null));
    return () => {
      cancelado = true;
    };
  }, [open, cobro, dia, grupoId, homenajeadoId, convocatoriaId]);

  // Se propone el partido más cercano; si no hay, el fin de semana cuando el día cae entre semana.
  const finde = dia ? finDeSemanaSiguiente(dia) : [];
  const dias = dia ? [dia, ...finde] : [];
  const propuesta = partido ? "partido" : (finde[0] ?? dia);
  const sirve = (c: string) => c === "otro" || dias.includes(c) || (c === "partido" && (!!partido || !!cobro?.convocatoriaId));
  const elegido = cuando !== null && sirve(cuando) ? cuando : cobro ? "otro" : propuesta;
  const enPartido = elegido === "partido";
  const diaElegido = elegido === "otro" ? otroDia || (cobro?.fecha ?? "") : elegido;

  const montoCosto = leerDinero(costo) ?? 0;
  const montoCuota = leerDinero(cuota) ?? 0;
  const n = enPartido ? (partido?.personas ?? cobro?.previstas ?? 0) : participantes.total;
  const queda = diferencia({ costo: montoCosto, aporteCaja: 0, cuota: montoCuota, personas: n });

  // El nombre sale de lo elegido, salvo que haya que escribirlo.
  const pideNombre = cobro ? !esCumple : nuevaLibre && (motivo === "OTRO" || quien === OTRA_PERSONA);
  const escrito = nombre.trim();
  const nombreFinal = !pideNombre ? null : cobro || motivo === "OTRO" ? escrito : `${MOTIVOS[motivo]} de ${escrito}`;
  const valido =
    !!dia &&
    !!diaElegido &&
    (!pideNombre || !!escrito) &&
    (!!cobro || motivo === "OTRO" || !!quien) &&
    (montoCosto === 0 || enPartido || participantes.total > 0);

  function elegirPersona(valor: string, para = motivo) {
    setQuien(valor);
    // Si ya puso su cumpleaños, no hay que preguntarlo.
    const cumple = participantes.miembros.find((m) => String(m.id) === valor)?.cumpleanos;
    if (para === "CUMPLEANOS" && cumple) {
      setDia(proximoCumpleanos(cumple));
      setCuando(null);
    }
  }

  function elegirMotivo(m: MotivoCelebracion) {
    setMotivo(m);
    const yaNoVale = (m === "OTRO" && quien === OTRA_PERSONA) || (m === "CUMPLEANOS" && homenajeadoId === user?.id);
    elegirPersona(yaNoVale ? "" : quien, m);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    const datos = {
      tipo: "CELEBRACION",
      motivo,
      homenajeadoId,
      nombre: nombreFinal,
      fechaEspecial: dia,
      fecha: enPartido ? null : diaElegido,
      convocatoriaId: enPartido ? partido?.id : null,
      concepto: concepto.trim(),
      costo: montoCosto,
      cuota: montoCuota,
      sorpresa: puedeSerSorpresa && (esCumple || sorpresa),
      ...(!enPartido && montoCosto > 0 && participantes.datos),
    };
    try {
      const { data } = cobro
        ? await api.put<Cobro>(`/api/cuentas/cobros/${cobro.id}`, datos)
        : await api.post<Cobro>(`/api/grupos/${grupoId}/cuentas/cobros`, datos);
      onOpenChange(false);
      toast.success(cobro ? "Cambios guardados" : "Celebración guardada");
      onGuardado(data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={cobro ? "Editar celebración" : (fecha?.nombre ?? "Añadir fecha especial")}
      description={esCumple && homenajeado ? `Es sorpresa: ${homenajeado} no verá nada de esto.` : undefined}
      onSubmit={guardar}
      submitLabel="Guardar"
      disabled={!valido}
      loading={guardando}
      error={error || participantes.error}
      className="sm:max-w-lg"
    >
      {!cobro && grupos.length > 1 && (
        <CampoTexto id="celebra-grupo" label="¿En qué grupo?">
          <select
            id="celebra-grupo"
            value={grupoId}
            onChange={(e) => {
              setGrupoId(Number(e.target.value));
              if (nuevaLibre) setQuien("");
            }}
            className={claseSelect}
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </CampoTexto>
      )}

      {nuevaLibre && (
        <>
          <Pregunta titulo="¿Qué celebran?">
            <PresetChips
              label="Tipo de fecha"
              activeId={motivo}
              className="flex-wrap"
              options={(Object.keys(MOTIVOS) as MotivoCelebracion[]).map((m) => ({ id: m, label: MOTIVOS[m], onClick: () => elegirMotivo(m) }))}
            />
          </Pregunta>
          <CampoTexto id="celebra-quien" label="¿De quién?">
            <select id="celebra-quien" value={quien} onChange={(e) => elegirPersona(e.target.value)} className={claseSelect}>
              <option value="">{motivo === "OTRO" ? "De todo el grupo" : "Elige a alguien"}</option>
              {participantes.miembros
                .filter((m) => !esCumple || m.id !== user?.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === user?.id ? `${m.nombre} (tú)` : m.nombre}
                  </option>
                ))}
              {motivo !== "OTRO" && <option value={OTRA_PERSONA}>Alguien que no está en el grupo</option>}
            </select>
          </CampoTexto>
        </>
      )}

      {pideNombre && (
        <CampoTexto id="celebra-nombre" label={!cobro && motivo !== "OTRO" ? "¿Cómo se llama?" : "Nombre de la celebración"}>
          <Input
            id="celebra-nombre"
            maxLength={120}
            placeholder={motivo === "OTRO" ? "Aniversario del grupo" : undefined}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </CampoTexto>
      )}

      {(nuevaLibre || (cobro && !esCumple)) && (
        <CampoTexto id="celebra-dia" label="¿Qué día es?">
          <Input
            id="celebra-dia"
            type="date"
            value={dia}
            onChange={(e) => {
              setDia(e.target.value);
              if (!cobro) setCuando(null);
            }}
            className="w-44"
          />
        </CampoTexto>
      )}

      {dia && !cobro?.convocatoriaId && (
        <Pregunta titulo="¿Cuándo lo celebran?">
          <PresetChips
            label="Día de la celebración"
            activeId={elegido}
            className="flex-wrap"
            options={[
              ...(partido ? [{ id: "partido", label: `En el partido: ${formatDia(partido.fechaHora)}`, onClick: () => setCuando("partido") }] : []),
              ...dias.map((d, i) => ({
                id: d,
                label: i === 0 ? `El mismo día: ${formatDia(fechaLocal(d))}` : formatDia(fechaLocal(d)),
                onClick: () => setCuando(d),
              })),
              { id: "otro", label: "Otro día", onClick: () => setCuando("otro") },
            ]}
          />
          {elegido === "otro" && (
            <Input aria-label="Otro día" type="date" value={diaElegido} onChange={(e) => setOtroDia(e.target.value)} className="w-44" />
          )}
        </Pregunta>
      )}

      <CampoTexto id="celebra-concepto" label="¿En qué van a gastar?" opcional>
        <Input
          id="celebra-concepto"
          maxLength={150}
          placeholder="Comida, regalo, decoración…"
          value={concepto}
          onChange={(e) => setConcepto(e.target.value)}
        />
      </CampoTexto>
      <CampoTexto id="celebra-costo" label="Cuesta en total" opcional>
        <CampoDinero id="celebra-costo" value={costo} onChange={setCosto} />
      </CampoTexto>

      {montoCosto > 0 && (
        <>
          {!enPartido && <Participantes p={participantes} todos={homenajeadoId ? "todos los demás" : undefined} />}
          <div className="space-y-2">
            <CampoTexto id="celebra-cuota" label={enPartido ? "Pone cada persona, además de la cancha" : "Pone cada persona"}>
              <CampoDinero id="celebra-cuota" value={cuota} onChange={setCuota} />
            </CampoTexto>
            <PresetChips
              label="Cuotas que cubren el costo"
              activeId={String(montoCuota)}
              options={sugerirCuotas(montoCosto, n).map((s) => ({ id: String(s), label: formatDinero(s), onClick: () => setCuota(dineroEditable(s)) }))}
            />
          </div>
          {n > 0 && montoCuota > 0 && (
            <p role="status" className={`callout ${queda < 0 ? "tone-warning" : "tone-success"}`}>
              {`Si pagan ${personas(n)}, juntan ${formatDinero(montoCuota * n)}. `}
              {queda > 0 ? `Alcanza y sobran ${formatDinero(queda)}.` : queda === 0 ? "Alcanza justo." : `Faltan ${formatDinero(-queda)}.`}
              {!!partido?.cuota && enPartido && ` Con la cancha, cada persona pone ${formatDinero(sumar(partido.cuota, montoCuota))}.`}
            </p>
          )}
        </>
      )}

      {puedeSerSorpresa && !esCumple && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <Checkbox checked={sorpresa} onCheckedChange={(v) => setSorpresa(v === true)} />
          <span className="font-semibold">Es sorpresa: que {homenajeado} no lo vea</span>
        </label>
      )}
    </FormModal>
  );
}
