import { useEffect, useState } from "react";
import api from "@/services/api";
import type { Cobro, CuentaPartido, TipoCobro } from "@/types";
import { CampoTexto } from "@/components/crear/campos";
import { CampoDinero } from "@/components/cuentas/CampoDinero";
import { Participantes, useParticipantes } from "@/components/cuentas/Participantes";
import { Button } from "@/components/ui/button";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { diferencia, dineroEditable, formatDinero, leerDinero, personas, restar, sugerirCuotas } from "@/lib/dinero";

interface CobroDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tipo: TipoDeCuenta;
  /** Uno, o varios si el partido se puede anotar en más de un grupo. */
  grupos: CuentaPartido["grupos"];
  /** Null = nuevo. */
  cobro?: Cobro | null;
  /** Solo en partidos: cuál es y entre cuántas personas se reparte, según la convocatoria. */
  partido?: { id: number; personas: number };
  /** Dinero libre en la caja, para los eventos. */
  disponible?: number;
  onGuardado: (cobro: Cobro) => void;
}

type TipoDeCuenta = Exclude<TipoCobro, "CELEBRACION">;

const TITULOS: Record<TipoDeCuenta, [nuevo: string, editar: string]> = {
  PARTIDO: ["Costo del partido", "Costo del partido"],
  EVENTO: ["Crear evento", "Editar evento"],
  FONDO: ["Recaudar fondos", "Editar recaudación"],
};

const DESCRIPCIONES: Record<TipoDeCuenta, string> = {
  PARTIDO: "Paga cada persona que va. Lo que sobre queda en la caja del grupo.",
  EVENTO: "Una cena, un paseo, lo que quieran. Pueden usar la caja y completar entre todos.",
  FONDO: "Todo lo que pongan entra en la caja del grupo.",
};

/** Poner o cambiar cuánto cuesta algo y cuánto paga cada quien. */
export function CobroDialog({ open, onOpenChange, tipo, grupos, cobro, partido, disponible = 0, onGuardado }: CobroDialogProps) {
  const toast = useToast();
  const [grupoId, setGrupoId] = useState<number>();
  const [nombre, setNombre] = useState("");
  const [fecha, setFecha] = useState("");
  const [costo, setCosto] = useState("");
  const [cuota, setCuota] = useState("");
  const [aporteCaja, setAporteCaja] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const esPartido = tipo === "PARTIDO";
  const grupo = grupos.find((g) => g.id === grupoId) ?? grupos[0];
  const participantes = useParticipantes({ open, grupoId: esPartido ? undefined : grupo?.id, cobro });

  useEffect(() => {
    if (!open) return;
    const ultimo = grupos[0];
    setGrupoId(ultimo?.id);
    setNombre(cobro?.nombre ?? "");
    setFecha(cobro?.fecha ?? "");
    setCosto(dineroEditable(cobro ? cobro.costo : esPartido ? ultimo?.ultimoCosto : null));
    setCuota(dineroEditable(cobro ? cobro.cuota : esPartido ? ultimo?.ultimaCuota : null));
    setAporteCaja(dineroEditable(cobro?.aporteCaja));
    setError("");
    // Solo al abrir: una recarga de fondo no debe pisar lo que se está escribiendo.
  }, [open]);

  function elegirGrupo(id: number) {
    const g = grupos.find((x) => x.id === id);
    setGrupoId(id);
    setCosto(dineroEditable(g?.ultimoCosto));
    setCuota(dineroEditable(g?.ultimaCuota));
  }

  const n = esPartido ? (partido?.personas ?? 0) : participantes.total;
  const montoCosto = leerDinero(costo) ?? 0;
  const montoCuota = leerDinero(cuota) ?? 0;
  const montoCaja = tipo === "EVENTO" ? (leerDinero(aporteCaja) ?? 0) : 0;
  const maximoCaja = Math.max(0, disponible + (cobro?.aporteCaja ?? 0));
  const cajaExcedida = montoCaja > maximoCaja;
  const sugeridas = tipo === "FONDO" ? [] : sugerirCuotas(restar(montoCosto, montoCaja), n);
  const queda = diferencia({ costo: montoCosto, aporteCaja: montoCaja, cuota: montoCuota, personas: n });
  const valido = (esPartido || participantes.listo) && !cajaExcedida && (tipo === "FONDO" || montoCosto > 0) && (esPartido || (!!nombre.trim() && n > 0));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    const datos = {
      tipo,
      convocatoriaId: partido?.id,
      nombre: nombre.trim(),
      fecha: fecha || null,
      costo: montoCosto,
      cuota: montoCuota,
      aporteCaja: montoCaja,
      ...(!esPartido && participantes.datos),
    };
    try {
      const { data } = cobro
        ? await api.put<Cobro>(`/api/cuentas/cobros/${cobro.id}`, datos)
        : await api.post<Cobro>(`/api/grupos/${grupo.id}/cuentas/cobros`, datos);
      onOpenChange(false);
      toast.success(cobro ? "Cambios guardados" : esPartido ? "Costo guardado" : tipo === "EVENTO" ? "Evento creado" : "Recaudación creada");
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
      title={TITULOS[tipo][cobro ? 1 : 0]}
      description={DESCRIPCIONES[tipo]}
      onSubmit={guardar}
      submitLabel={cobro || esPartido ? "Guardar" : tipo === "EVENTO" ? "Crear evento" : "Empezar"}
      disabled={!valido}
      loading={guardando}
      error={error || participantes.error}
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

      {!esPartido && (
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

      {tipo === "EVENTO" && (
        <CampoTexto id="cobro-fecha" label="Día" opcional>
          <Input id="cobro-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-44" />
        </CampoTexto>
      )}

      {tipo !== "FONDO" && (
        <CampoTexto id="cobro-costo" label={esPartido ? "Cuesta la cancha" : "Cuesta en total"}>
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

      {!esPartido && <Participantes p={participantes} />}

      <div className="space-y-2">
        <CampoTexto id="cobro-cuota" label="Pone cada persona" opcional={tipo === "FONDO"}>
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
                ? `Alcanza y ${formatDinero(queda)} van a la caja.`
                : queda === 0
                  ? "Alcanza justo."
                  : `Faltan ${formatDinero(-queda)}, que saldrían de la caja.`)}
        </p>
      )}
    </FormModal>
  );
}
