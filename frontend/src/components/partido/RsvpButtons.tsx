import { Check, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { EstadoAsistencia } from "@/types";
import { cn } from "@/lib/utils";

export type Respuesta = "ASISTIRE" | "NO_ASISTIRE";

interface RsvpButtonsProps {
  estado?: EstadoAsistencia | `${EstadoAsistencia}` | null;
  onResponder: (respuesta: Respuesta) => void;
  /** Respuesta que se está guardando. */
  guardando?: Respuesta | null;
  disabled?: boolean;
  /** Confirmaciones cerradas: ya no se puede entrar, pero sí avisar que no vas. */
  cerrado?: boolean;
  /** El partido está completo: «Voy» apunta a la lista de espera. */
  completo?: boolean;
  /** Para lectores de pantalla cuando hay varios partidos en la lista. */
  titulo?: string;
  /** En una lista: compacto y sin naranja, que se reserva para el partido principal. */
  size?: "sm" | "default" | "lg";
  className?: string;
}

/** Voy / No voy. Naranja mientras falta la respuesta; después se ve claramente qué contestaste. */
export function RsvpButtons({
  estado,
  onResponder,
  guardando,
  disabled,
  cerrado,
  completo,
  titulo,
  size = "default",
  className,
}: RsvpButtonsProps) {
  const enEspera = estado === "LISTA_ESPERA";
  const voy = estado === "ASISTIRE" || enEspera;
  const noVoy = estado === "NO_ASISTIRE";
  const bloqueado = disabled || !!guardando;
  const textoVoy = enEspera ? "En espera" : completo && !voy ? "Entrar en espera" : "Voy";
  const IconoVoy = enEspera || (completo && !voy) ? Clock : Check;

  return (
    <div
      role="group"
      aria-label={titulo ? `Tu respuesta a ${titulo}` : "Tu respuesta"}
      className={cn("grid grid-cols-2 gap-2", className)}
    >
      <Button
        size={size}
        variant={voy ? "voy" : noVoy || size === "sm" ? "outline" : "default"}
        aria-pressed={voy}
        disabled={bloqueado || (cerrado && !voy)}
        onClick={() => !voy && onResponder("ASISTIRE")}
        className="px-3"
      >
        {guardando === "ASISTIRE" ? <Spinner /> : <IconoVoy aria-hidden />}
        {textoVoy}
      </Button>
      <Button
        size={size}
        variant={noVoy ? "novoy" : "outline"}
        aria-pressed={noVoy}
        disabled={bloqueado}
        onClick={() => !noVoy && onResponder("NO_ASISTIRE")}
        className="px-3"
      >
        {guardando === "NO_ASISTIRE" ? <Spinner /> : <X aria-hidden />}
        No voy
      </Button>
    </div>
  );
}
