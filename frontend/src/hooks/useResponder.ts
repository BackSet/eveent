import { useCallback, useState } from "react";
import api from "@/services/api";
import type { Asistencia, Convocatoria } from "@/types";
import type { Respuesta } from "@/components/partido/RsvpButtons";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { logError } from "@/lib/utils";

/**
 * Responder a un partido desde una lista. Devuelve la convocatoria con mi respuesta y el cupo ya
 * actualizados para no tener que recargar toda la pantalla.
 */
export function useResponder(onActualizada: (conv: Convocatoria) => void) {
  const toast = useToast();
  const [guardando, setGuardando] = useState<Record<number, Respuesta | undefined>>({});

  const responder = useCallback(
    async (conv: Convocatoria, estado: Respuesta) => {
      setGuardando((prev) => ({ ...prev, [conv.id]: estado }));
      try {
        const { data } = conv.miAsistenciaId
          ? await api.put<Asistencia>(`/api/asistencias/${conv.miAsistenciaId}`, { estado })
          : await api.post<Asistencia>(`/api/convocatorias/${conv.id}/asistencias`, { convocatoriaId: conv.id, estado });

        // El servidor puede haber movido la lista de espera: se pide el cupo real.
        const { data: actualizada } = await api
          .get<Convocatoria>(`/api/convocatorias/${conv.id}`)
          .catch(() => ({ data: { ...conv, miEstado: data.estado, miAsistenciaId: data.id } }));
        onActualizada(actualizada);

        if (data.estado === "LISTA_ESPERA") {
          toast.info("Estás en lista de espera", "El partido está completo. Si alguien se baja, entras tú.");
        } else if (data.estado === "ASISTIRE") {
          toast.success("Vas al partido", conv.titulo);
        } else {
          toast.info("Avisamos que no vas", conv.titulo);
        }
      } catch (err) {
        logError("Error al responder", err);
        toast.error("No se guardó tu respuesta", getApiErrorMessage(err));
      } finally {
        setGuardando((prev) => ({ ...prev, [conv.id]: undefined }));
      }
    },
    [onActualizada, toast]
  );

  return { responder, guardando };
}
