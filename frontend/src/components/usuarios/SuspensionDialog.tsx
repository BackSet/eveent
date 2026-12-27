import { useState } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatDate";
import { toLocalISOString } from "@/lib/dateUtils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormModal } from "@/components/ui/form-modal";
import { PresetChips } from "@/components/ui/preset-chips";
import { useToast } from "@/components/ui/toast";

const DURATION_OPTIONS = [
  { id: "24h", label: "24 h" },
  { id: "3d", label: "3 días" },
  { id: "1w", label: "1 semana" },
  { id: "1m", label: "1 mes" },
  { id: "custom", label: "Otra fecha" },
];

const MOTIVOS = ["Confirmó y no vino", "Conducta inapropiada", "Lesión"];

function computeEndDate(duration: string, customDate: string): Date | null {
  const now = new Date();
  if (duration === "24h") return new Date(now.getTime() + 24 * 60 * 60 * 1000);
  if (duration === "3d") return new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  if (duration === "1w") return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  if (duration === "1m") return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  if (duration === "custom" && customDate) {
    const d = new Date(customDate);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

interface SuspensionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number | null;
  userName: string;
  onSuccess?: () => void;
}

export function SuspensionDialog({
  open,
  onOpenChange,
  userId,
  userName,
  onSuccess,
}: SuspensionDialogProps) {
  const toast = useToast();
  const [duration, setDuration] = useState("24h");
  const [customDate, setCustomDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setDuration("24h");
    setCustomDate("");
    setReason("");
    setError("");
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    if (!reason.trim()) {
      setError("Escribe el motivo.");
      return;
    }
    if (duration === "custom" && !customDate) {
      setError("Elige hasta cuándo.");
      return;
    }

    const fechaFin = computeEndDate(duration, customDate);
    if (!fechaFin) {
      setError("Esa fecha no es válida.");
      return;
    }
    if (fechaFin.getTime() <= Date.now()) {
      setError("Elige una fecha que no haya pasado.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await api.post(`/api/usuarios/${userId}/suspender`, {
        fechaFin: toLocalISOString(fechaFin),
        motivo: reason.trim(),
      });
      toast.warning(
        "Jugador suspendido",
        `${userName} no puede apuntarse hasta ${formatDateTime(fechaFin)}.`
      );
      handleClose(false);
      onSuccess?.();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al suspender al usuario";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={handleClose}
      title={`Suspender a ${userName}`}
      description="No podrá apuntarse a partidos durante ese tiempo."
      onSubmit={handleSubmit}
      submitLabel="Suspender"
      submitVariant="destructive"
      loading={submitting}
      disabled={!reason.trim() || (duration === "custom" && !customDate)}
      error={error}
    >
      <div className="space-y-2">
        <p className="text-sm font-semibold">¿Cuánto tiempo?</p>
        <PresetChips
          label="Duración"
          options={DURATION_OPTIONS.map((o) => ({ id: o.id, label: o.label, onClick: () => setDuration(o.id) }))}
          activeId={duration}
        />
        {duration === "custom" && (
          <Input
            type="datetime-local"
            aria-label="Hasta cuándo"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            required
          />
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="suspension-reason">Motivo</Label>
        <PresetChips
          label="Motivos frecuentes"
          options={MOTIVOS.map((m) => ({ id: m, label: m, onClick: () => setReason(m) }))}
          activeId={reason}
        />
        <Input
          id="suspension-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Lo verá el jugador"
          maxLength={255}
        />
      </div>
    </FormModal>
  );
}
