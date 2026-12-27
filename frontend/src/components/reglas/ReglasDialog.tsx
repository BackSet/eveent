import { useEffect, useState } from "react";
import type { Regla, ReglaEditable } from "@/types";
import { ReglasEditor } from "@/components/reglas/ReglasEditor";
import { FormModal } from "@/components/ui/form-modal";
import { getApiErrorMessage } from "@/lib/constants";
import { aEditable, reglasParaGuardar } from "@/lib/reglas";

interface ReglasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Reglas propias, sin las heredadas. */
  reglas: Regla[];
  deporteNombre?: string;
  grupoId?: number | null;
  onGuardar: (reglas: ReglaEditable[]) => Promise<void>;
}

export function ReglasDialog({ open, onOpenChange, title, description, reglas, deporteNombre, grupoId, onGuardar }: ReglasDialogProps) {
  const [borrador, setBorrador] = useState<ReglaEditable[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setBorrador(reglas.map(aEditable));
    setError("");
    // Solo al abrir: una recarga de fondo no debe pisar lo que se está escribiendo.
  }, [open]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    try {
      await onGuardar(reglasParaGuardar(borrador));
      onOpenChange(false);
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
      title={title}
      description={description}
      onSubmit={guardar}
      submitLabel="Guardar reglas"
      loading={guardando}
      error={error}
      className="sm:max-w-xl"
    >
      <ReglasEditor reglas={borrador} onChange={setBorrador} deporteNombre={deporteNombre} grupoId={grupoId} />
    </FormModal>
  );
}
