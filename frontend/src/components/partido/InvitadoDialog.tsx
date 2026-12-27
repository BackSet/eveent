import { useEffect, useState } from "react";
import api from "@/services/api";
import type { Asistencia, PosicionesDeporte } from "@/types";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { PosicionesSelector } from "@/components/partido/PosicionesSelector";
import { nombreJugador } from "@/lib/alineacion";
import { getApiErrorMessage } from "@/lib/constants";

interface InvitadoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  convocatoriaId: number;
  posiciones: PosicionesDeporte[];
  /** Si viene, se edita; si no, se añade alguien nuevo. */
  invitado: Asistencia | null;
  onGuardado: () => void;
}

/** Añadir o editar a alguien que juega contigo y no tiene cuenta. */
export function InvitadoDialog({ open, onOpenChange, convocatoriaId, posiciones, invitado, onGuardado }: InvitadoDialogProps) {
  const toast = useToast();
  const [nombre, setNombre] = useState("");
  const [elegidas, setElegidas] = useState<number[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setNombre(invitado?.nombreExterno ?? "");
    setElegidas(invitado?.posicionesPreferidasIds ?? []);
    setError("");
  }, [open, invitado]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    const datos = {
      convocatoriaId,
      nombreExterno: nombre.trim(),
      posicionPreferidaId: elegidas[0] ?? null,
      posicionesPreferidasIds: elegidas,
      estado: invitado?.estado ?? "ASISTIRE",
    };
    try {
      const { data } = invitado
        ? await api.put<Asistencia>(`/api/asistencias/${invitado.id}`, datos)
        : await api.post<Asistencia>(`/api/convocatorias/${convocatoriaId}/asistencias`, datos);
      if (invitado) toast.success("Cambios guardados", datos.nombreExterno);
      else if (data.estado === "LISTA_ESPERA") toast.info("El partido está completo", `${datos.nombreExterno} quedó en lista de espera.`);
      else toast.success("Invitado apuntado", datos.nombreExterno);
      onOpenChange(false);
      onGuardado();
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
      title={invitado ? `Editar a ${nombreJugador(invitado)}` : "Llevar un invitado"}
      description={invitado ? undefined : "Para alguien que juega contigo y no tiene cuenta. Tú respondes por esa persona."}
      onSubmit={guardar}
      submitLabel={invitado ? "Guardar" : "Apuntar invitado"}
      disabled={!nombre.trim()}
      loading={guardando}
      error={error}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="invitado-nombre">Nombre o apodo</Label>
        <Input
          id="invitado-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Juan Pérez"
          autoComplete="off"
        />
      </div>
      {posiciones.length > 0 && (
        <div className="grid gap-1.5">
          <Label>¿De qué juega? (opcional)</Label>
          <PosicionesSelector posiciones={posiciones} elegidas={elegidas} onChange={setElegidas} />
        </div>
      )}
    </FormModal>
  );
}
