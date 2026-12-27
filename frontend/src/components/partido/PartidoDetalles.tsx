import { CalendarPlus, Repeat } from "lucide-react";
import type { Convocatoria, InformacionPartido } from "@/types";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatDiaLargo, formatTime } from "@/lib/formatDate";
import { downloadIcs } from "@/lib/invite";
import { resumenTexto } from "@/lib/reglas";

const CATEGORIAS: Record<string, string> = {
  LIBRE: "Libre",
  COMPETITIVO: "Competitivo",
  AMISTOSO: "Amistoso",
  ENTRENAMIENTO: "Entrenamiento",
};

function quienPuedeEntrar(conv: Convocatoria): string {
  if (conv.tipoInvitacion === "GRUPO") {
    if (conv.gruposEquipo?.length) return conv.gruposEquipo.map((g) => g.grupoNombre).join(", ");
    return conv.grupoNombre ? `Quienes están en ${conv.grupoNombre}` : "Quienes están en el grupo";
  }
  if (conv.tipoInvitacion === "MANUAL") return "Solo quien reciba invitación";
  return `Cualquiera que juegue ${conv.deporteNombre?.toLowerCase() ?? "este deporte"}`;
}

/** Los datos del partido que no hacen falta a primera vista. */
export function PartidoDetalles({
  conv,
  info,
  conCalendario,
}: {
  conv: Convocatoria;
  info: InformacionPartido | null;
  conCalendario: boolean;
}) {
  const datos: [string, string | null | undefined | false][] = [
    ["Día", formatDiaLargo(conv.fechaHora)],
    ["Hora", conv.fechaHora && `${formatTime(conv.fechaHora)}${conv.fechaHoraFin ? ` a ${formatTime(conv.fechaHoraFin)}` : ""}`],
    ["Lugar", conv.lugar],
    ["Confirmar hasta", conv.fechaLimiteInscripcion && formatDateTime(conv.fechaLimiteInscripcion)],
    ["Plazas", conv.cupoMaximo ? `${conv.cupoMaximo}${conv.modoFormacion === "EQUIPOS_POR_GRUPO" ? " por equipo" : ""}` : "Sin límite"],
    ["Tipo", conv.categoria && (CATEGORIAS[conv.categoria.toUpperCase()] ?? conv.categoria)],
    ["Quién puede ir", quienPuedeEntrar(conv)],
    ["Organiza", conv.creadoPorNombre],
  ];

  return (
    <div className="space-y-4">
      {conv.descripcion && <p className="whitespace-pre-line break-words">{conv.descripcion}</p>}
      <dl className="props-grid">
        {datos.map(
          ([etiqueta, valor]) =>
            valor && (
              <div key={etiqueta} className="contents">
                <dt className="props-label">{etiqueta}</dt>
                <dd className="props-value">{valor}</dd>
              </div>
            )
        )}
      </dl>
      {conv.configuracionRecurrenteId && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Repeat size={16} aria-hidden /> Este partido se repite.
        </p>
      )}
      {conCalendario && conv.fechaHora && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() =>
            downloadIcs({
              titulo: conv.titulo,
              fechaHora: conv.fechaHora!,
              duracionMinutos: conv.duracionEstimadaMinutos,
              lugar: conv.lugar,
              descripcion: [conv.descripcion, info && resumenTexto(info, conv.fechaHora)].filter(Boolean).join("\n\n"),
              url: window.location.href,
            })
          }
        >
          <CalendarPlus aria-hidden /> Añadir al calendario
        </Button>
      )}
    </div>
  );
}
