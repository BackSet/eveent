import { useState } from "react";
import api from "@/services/api";
import type { PosicionesDeporte, UsuarioPosicionDto } from "@/types";
import { FormModal } from "@/components/ui/form-modal";
import { PosicionesSelector } from "@/components/partido/PosicionesSelector";
import { getApiErrorMessage } from "@/lib/constants";

interface MisPosicionesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deporteId: number;
  deporteNombre?: string;
  posiciones: PosicionesDeporte[];
  /** Posiciones guardadas en el perfil, de todos los deportes. */
  misPosiciones: UsuarioPosicionDto[];
  onGuardadas: (posiciones: UsuarioPosicionDto[]) => void;
}

/** La primera vez que te apuntas a un deporte: eliges de qué juegas sin salir del partido. */
export function MisPosicionesDialog({
  open,
  onOpenChange,
  deporteId,
  deporteNombre = "este deporte",
  posiciones,
  misPosiciones,
  onGuardadas,
}: MisPosicionesDialogProps) {
  const [elegidas, setElegidas] = useState<number[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const nuevas = elegidas.map((posicionId, i) => ({
        posicionId,
        posicionNombre: posiciones.find((p) => p.id === posicionId)?.nombre ?? "",
        deporteId,
        deporteNombre,
        prioridad: i + 1,
      }));
      const { data } = await api.put<UsuarioPosicionDto[]>("/api/usuarios/me/posiciones", [...misPosiciones, ...nuevas]);
      onGuardadas(data);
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
      title="¿De qué juegas?"
      description={`Elige tus posiciones de ${deporteNombre}, empezando por tu favorita. Se guardan en tu perfil y sirven para armar equipos parejos.`}
      onSubmit={guardar}
      submitLabel="Guardar y confirmar"
      disabled={elegidas.length === 0}
      loading={guardando}
      error={error}
    >
      <PosicionesSelector posiciones={posiciones} elegidas={elegidas} onChange={setElegidas} />
    </FormModal>
  );
}
