import { useEffect, useState, type ReactNode } from "react";
import { CampoTexto } from "@/components/crear/campos";
import { CampoDinero } from "@/components/cuentas/CampoDinero";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/constants";
import { dineroEditable, leerDinero } from "@/lib/dinero";

interface MontoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  label: string;
  submitLabel: string;
  inicial?: number | null;
  /** Pide también de qué es el dinero. */
  concepto?: { label: string; placeholder: string };
  permiteCero?: boolean;
  /** Explica qué pasará con el monto escrito. */
  resumen?: (monto: number) => ReactNode;
  onGuardar: (monto: number, concepto: string) => Promise<void>;
}

/** Escribir una cantidad: un pago, un movimiento de la caja o lo que costó al final. */
export function MontoDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  submitLabel,
  inicial,
  concepto,
  permiteCero,
  resumen,
  onGuardar,
}: MontoDialogProps) {
  const [texto, setTexto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setTexto(inicial === 0 && permiteCero ? "0" : dineroEditable(inicial));
    setMotivo("");
    setError("");
    // Solo al abrir, para no pisar lo que se está escribiendo.
  }, [open]);

  const monto = leerDinero(texto);
  const valido = monto !== null && (permiteCero || monto > 0) && (!concepto || !!motivo.trim());

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (monto === null) return;
    setGuardando(true);
    setError("");
    try {
      await onGuardar(monto, motivo.trim());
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
      submitLabel={submitLabel}
      disabled={!valido}
      loading={guardando}
      error={error}
    >
      {concepto && (
        <CampoTexto id="monto-concepto" label={concepto.label}>
          <Input id="monto-concepto" maxLength={150} placeholder={concepto.placeholder} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </CampoTexto>
      )}
      <CampoTexto id="monto-cantidad" label={label}>
        <CampoDinero id="monto-cantidad" value={texto} onChange={setTexto} />
      </CampoTexto>
      {resumen && monto !== null && <div role="status">{resumen(monto)}</div>}
    </FormModal>
  );
}
