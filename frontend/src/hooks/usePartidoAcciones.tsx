import { useCallback, useMemo } from "react";
import api from "@/services/api";
import type { Convocatoria } from "@/types";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { buildConvocatoriaDeleteConfirm, countInscritosConvocatoria } from "@/lib/convocatoriaDelete";
import { logError } from "@/lib/utils";

/** Publicar, cancelar y eliminar un partido, con la misma confirmación en toda la app. */
export function usePartidoAcciones({ onCambio, onEliminado }: { onCambio: () => void; onEliminado: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();

  const publicar = useCallback(
    async (conv: Convocatoria) => {
      try {
        await api.put(`/api/convocatorias/${conv.id}/abrir`);
        toast.success("Partido publicado", "Ya se puede responder.");
        onCambio();
      } catch (err) {
        logError("Error al publicar", err);
        toast.error("No se pudo publicar", getApiErrorMessage(err));
      }
    },
    [toast, onCambio]
  );

  const cancelar = useCallback(
    async (conv: Convocatoria) => {
      const ok = await confirm({
        title: "Cancelar el partido",
        description: (
          <>
            <strong>{conv.titulo}</strong> quedará como cancelado y nadie más podrá apuntarse.
          </>
        ),
        confirmLabel: "Cancelar partido",
        variant: "danger",
      });
      if (!ok) return;
      try {
        await api.put(`/api/convocatorias/${conv.id}/cancelar`);
        toast.success("Partido cancelado", conv.titulo);
        onCambio();
      } catch (err) {
        logError("Error al cancelar", err);
        toast.error("No se pudo cancelar", getApiErrorMessage(err));
      }
    },
    [confirm, toast, onCambio]
  );

  const eliminar = useCallback(
    async (conv: Convocatoria) => {
      const inscritos = conv.estado === "ABIERTA" ? await countInscritosConvocatoria(conv.id).catch(() => 0) : 0;
      const { title, description } = buildConvocatoriaDeleteConfirm(conv, inscritos);
      if (!(await confirm({ title, description, confirmLabel: "Eliminar", variant: "danger" }))) return;
      try {
        await api.delete(`/api/convocatorias/${conv.id}`);
        toast.success(conv.estado === "BORRADOR" ? "Borrador eliminado" : "Partido eliminado", conv.titulo);
        onEliminado();
      } catch (err) {
        logError("Error al eliminar", err);
        toast.error("No se pudo eliminar", getApiErrorMessage(err));
      }
    },
    [confirm, toast, onEliminado]
  );

  return useMemo(() => ({ publicar, cancelar, eliminar }), [publicar, cancelar, eliminar]);
}
