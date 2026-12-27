import { Link } from "react-router-dom";
import { ArrowRight, Clock, MapPin } from "lucide-react";
import type { Convocatoria } from "@/types";
import { Cancha } from "@/components/partido/Cancha";
import { CupoMeter } from "@/components/partido/CupoMeter";
import { RsvpButtons, type Respuesta } from "@/components/partido/RsvpButtons";
import { puedeResponder } from "@/components/partido/PartidoCard";
import { DeporteIcon } from "@/components/ui/page-icon";
import { Button } from "@/components/ui/button";
import { formatDia, formatDiaLargo, formatTime } from "@/lib/formatDate";
import { deadlineCountdown } from "@/lib/invite";
import { horaLlegada } from "@/lib/reglas";

interface ProximoPartidoProps {
  conv: Convocatoria;
  onResponder: (conv: Convocatoria, respuesta: Respuesta) => void;
  guardando?: Respuesta | null;
  bloqueado?: boolean;
}

/** El partido más cercano, en grande y con la respuesta a un toque. */
export function ProximoPartido({ conv, onResponder, guardando, bloqueado }: ProximoPartidoProps) {
  const completo = !!conv.cupoMaximo && (conv.confirmados ?? 0) >= conv.cupoMaximo;
  const dia = formatDia(conv.fechaHora);
  const llegada = horaLlegada(conv.fechaHora, conv.minutosAntes);
  const cierre = conv.inscripcionCerrada ? "Confirmaciones cerradas" : deadlineCountdown(conv.fechaLimiteInscripcion);

  return (
    <Cancha aria-labelledby="proximo-partido">
      <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_18rem] md:items-end lg:p-8">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {conv.estado === "EN_PROGRESO" ? "Se está jugando" : "Tu próximo partido"}
          </p>
          <p className="marcador mt-3 text-[3.25rem] leading-none sm:text-6xl">
            {conv.fechaHora ? formatTime(conv.fechaHora) : "--:--"}
          </p>
          <p className="mt-2 text-base font-semibold">
            {dia === "Hoy" || dia === "Mañana" ? dia : formatDiaLargo(conv.fechaHora)}
          </p>
          {llegada && (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
              <Clock size={16} aria-hidden /> Llega a las {llegada}
            </p>
          )}
          <h2 id="proximo-partido" className="mt-4 break-words text-xl font-bold">
            <Link to={`/convocatorias/${conv.id}`} className="rounded-sm underline-offset-4 hover:underline">
              {conv.titulo}
            </Link>
          </h2>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <li className="flex items-center gap-1.5">
              <DeporteIcon nombre={conv.deporteNombre} className="text-current" /> {conv.deporteNombre}
            </li>
            {conv.lugar && (
              <li className="flex items-center gap-1.5">
                <MapPin size={16} aria-hidden /> {conv.lugar}
              </li>
            )}
          </ul>
        </div>

        <div className="grid gap-4">
          {conv.confirmados != null && (
            <CupoMeter confirmados={conv.confirmados} cupoMaximo={conv.cupoMaximo} sobreCancha />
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
            />
          )}
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 text-sm">
            <span>{cierre}</span>
            <Button asChild variant="ghost" size="sm" className="-mr-3 text-cal hover:bg-cal/10">
              <Link to={`/convocatorias/${conv.id}`}>
                Ver quién va <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </Cancha>
  );
}
