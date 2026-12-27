import type { ReactNode } from "react";
import api from "@/services/api";
import type { Asistencia, Convocatoria } from "@/types";

export async function countInscritosConvocatoria(convocatoriaId: number): Promise<number> {
  const { data } = await api.get<Asistencia[]>(`/api/convocatorias/${convocatoriaId}/asistencias`);
  return data.filter(
    (a) => a.estado === "ASISTIRE" || a.estado === "LISTA_ESPERA"
  ).length;
}

export function buildConvocatoriaDeleteConfirm(
  conv: Pick<Convocatoria, "titulo" | "estado">,
  inscritosCount = 0
): { title: string; description: ReactNode } {
  const { titulo, estado } = conv;

  if (estado === "BORRADOR") {
    return {
      title: "Eliminar borrador",
      description: (
        <>
          Se borra <strong>{titulo}</strong>. No se puede deshacer.
        </>
      ),
    };
  }

  if (estado === "ABIERTA") {
    return {
      title: "Eliminar partido",
      description: (
        <>
          Se borran <strong>{titulo}</strong>, las respuestas y los equipos. No se puede deshacer.
          {inscritosCount > 0 && (
            <>
              {" "}
              {inscritosCount === 1 ? "Ya hay una persona apuntada." : `Ya hay ${inscritosCount} personas apuntadas.`} Si solo
              quieres suspenderlo, cancélalo: así todos ven que no se juega.
            </>
          )}
        </>
      ),
    };
  }

  return {
    title: "Eliminar partido cancelado",
    description: (
      <>
        Se borran <strong>{titulo}</strong> y sus respuestas. No se puede deshacer.
      </>
    ),
  };
}
