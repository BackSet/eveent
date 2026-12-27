import { Link } from "react-router-dom";
import type { Convocatoria } from "@/types";
import { Cancha } from "@/components/partido/Cancha";
import { CupoMeter } from "@/components/partido/CupoMeter";
import { RsvpButtons, type Respuesta } from "@/components/partido/RsvpButtons";
import { puedeResponder } from "@/components/partido/PartidoCard";
import { resumenPartido } from "@/lib/convocatoriaList";
import { formatDia, formatDiaLargo, formatTime } from "@/lib/formatDate";
import { deadlineCountdown } from "@/lib/invite";
import { plazasTotales } from "@/lib/quienJuega";
import { horaLlegada } from "@/lib/reglas";

interface ProximoPartidoProps {
  conv: Convocatoria;
  onResponder: (conv: Convocatoria, respuesta: Respuesta) => void;
  guardando?: Respuesta | null;
  bloqueado?: boolean;
}

/** El partido más cercano, en grande y con la respuesta a un toque. */
export function ProximoPartido({ conv, onResponder, guardando, bloqueado }: ProximoPartidoProps) {
  const plazas = plazasTotales(conv);
  const completo = plazas > 0 && (conv.confirmados ?? 0) >= plazas;
  const dia = formatDia(conv.fechaHora);
  const llegada = horaLlegada(conv.fechaHora, conv.minutosAntes);
  const cierre = conv.inscripcionCerrada ? "Confirmaciones cerradas" : deadlineCountdown(conv.fechaLimiteInscripcion);

  return (
    <Cancha aria-labelledby="proximo-partido">
      <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_18rem] md:items-end lg:p-8">
        <div className="min-w-0">
          <p className="font-semibold">
            {conv.estado === "EN_PROGRESO"
              ? "Se está jugando"
              : dia === "Hoy" || dia === "Mañana"
                ? dia
                : formatDiaLargo(conv.fechaHora)}
          </p>
          <p className="marcador mt-2 text-[3.25rem] leading-none sm:text-6xl">
            {conv.fechaHora ? formatTime(conv.fechaHora) : "--:--"}
          </p>
          {llegada && <p className="mt-2 text-sm font-semibold">Llega a las {llegada}</p>}
          <h2 id="proximo-partido" className="mt-4 break-words text-xl font-bold">
            {/* Todo el panel lleva al partido; los botones quedan por encima. */}
            <Link to={`/convocatorias/${conv.id}`} className="after:absolute after:inset-0">
              {conv.titulo}
            </Link>
          </h2>
          <p className="text-sm">{resumenPartido(conv)}</p>
        </div>

        <div className="grid gap-4">
          {conv.confirmados != null && (
            <CupoMeter confirmados={conv.confirmados} cupoMaximo={plazas} sobreCancha />
          )}
          {puedeResponder(conv) && (
            <RsvpButtons
              size="lg"
              estado={conv.miEstado}
              completo={completo}
              guardando={guardando}
              disabled={bloqueado}
              titulo={conv.titulo}
              onResponder={(r) => onResponder(conv, r)}
              className="relative z-10"
            />
          )}
          {cierre && <p className="text-sm">{cierre}</p>}
        </div>
      </div>
    </Cancha>
  );
}
