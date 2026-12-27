import { cn } from "@/lib/utils";

interface CupoMeterProps {
  confirmados: number;
  /** 0 o ausente: sin límite. */
  cupoMaximo?: number | null;
  enEspera?: number;
  /** Sobre fondo de cancha los puntos van en cal. */
  sobreCancha?: boolean;
  className?: string;
}

/** Con más plazas que estas los puntos ya no se leen de un vistazo: solo cifras. */
const MAX_PUNTOS = 22;

/** Un punto por plaza. Cuando falta una sola, esa va en naranja: es la idea del logotipo. */
export function CupoMeter({ confirmados, cupoMaximo, enEspera = 0, sobreCancha, className }: CupoMeterProps) {
  const cupo = cupoMaximo ?? 0;
  const libres = Math.max(0, cupo - confirmados);
  const faltaUno = cupo > 0 && libres === 1;

  let texto: string;
  if (cupo === 0) texto = confirmados === 1 ? "va, sin límite de plazas" : "van, sin límite de plazas";
  else if (faltaUno) texto = "Falta uno";
  else if (libres === 0) texto = enEspera > 0 ? `Completo, ${enEspera} en espera` : "Completo";
  else texto = `Faltan ${libres}`;

  return (
    <div className={cn("grid gap-2", className)}>
      {cupo > 0 && cupo <= MAX_PUNTOS && (
        <div className="flex flex-wrap gap-1.5" aria-hidden>
          {Array.from({ length: cupo }, (_, i) => (
            <span
              key={i}
              className={cn(
                "size-3.5 rounded-full border-2",
                i < confirmados
                  ? sobreCancha
                    ? "border-cal bg-cal"
                    : "border-foreground bg-foreground"
                  : faltaUno
                    ? "border-primary bg-primary"
                    : sobreCancha
                      ? "border-cancha-linea"
                      : "border-input"
              )}
            />
          ))}
        </div>
      )}
      <p className="flex items-baseline gap-2 text-sm">
        <span className="marcador text-base">{cupo > 0 ? `${confirmados}/${cupo}` : confirmados}</span>
        <span
          className={cn(
            faltaUno && "font-semibold",
            sobreCancha ? "text-cal" : faltaUno ? "text-primary-text" : "text-muted-foreground"
          )}
        >
          {texto}
        </span>
      </p>
    </div>
  );
}
