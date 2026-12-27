import { useEffect, useState } from "react";
import api from "@/services/api";
import type { Cuentas } from "@/types";
import { CampoTexto } from "@/components/crear/campos";
import { CampoDinero } from "@/components/cuentas/CampoDinero";
import { FormModal } from "@/components/ui/form-modal";
import { PresetChips } from "@/components/ui/preset-chips";
import { getApiErrorMessage } from "@/lib/constants";
import { dineroEditable, leerDinero } from "@/lib/dinero";

interface RecaudoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grupo: { id: number; nombre: string };
  /** Lo que ya tiene configurado, si lleva cuentas. */
  actual?: Pick<Cuentas, "cajaChica" | "cuotaPartido">;
  onGuardado: (cuentas: Cuentas) => void;
}

/** Cómo junta el dinero un grupo: con caja chica o solo repartiendo lo que cuesta cada partido. */
export function RecaudoDialog({ open, onOpenChange, grupo, actual, onGuardado }: RecaudoDialogProps) {
  const [conCaja, setConCaja] = useState(false);
  const [aporte, setAporte] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setConCaja(actual?.cajaChica ?? false);
    setAporte(dineroEditable(actual?.cuotaPartido));
    setError("");
    // Solo al abrir: una recarga de fondo no debe pisar lo que se está eligiendo.
  }, [open]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const { data } = await api.put<Cuentas>(`/api/grupos/${grupo.id}/cuentas`, {
        activas: true,
        cajaChica: conCaja,
        cuotaPartido: conCaja ? leerDinero(aporte) : null,
      });
      onOpenChange(false);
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
      title="Cómo recaudan"
      description={grupo.nombre}
      onSubmit={guardar}
      loading={guardando}
      error={error}
    >
      <div className="space-y-2">
        <PresetChips
          label="Cómo recaudan"
          activeId={conCaja ? "caja" : "repartir"}
          options={[
            { id: "repartir", label: "Repartir el costo", onClick: () => setConCaja(false) },
            { id: "caja", label: "Con caja chica", onClick: () => setConCaja(true) },
          ]}
        />
        <p className="text-sm text-muted-foreground">
          {conCaja
            ? "Cada persona pone un aporte por partido. Lo que sobra queda en la caja del grupo."
            : "Lo que cuesta cada partido se divide entre quienes juegan. No se guarda nada."}
        </p>
      </div>
      {conCaja && (
        <CampoTexto id="recaudo-aporte" label="Aporte por persona en cada partido" opcional>
          <CampoDinero id="recaudo-aporte" value={aporte} onChange={setAporte} />
        </CampoTexto>
      )}
    </FormModal>
  );
}
