import { formatDia, formatTime } from "@/lib/formatDate";
import { fechaApertura } from "@/lib/horarioFijo";
import { humanizeRRule } from "@/lib/rruleHumanizer";
import { horarioDelDia, nextOccurrences } from "@/lib/rruleOccurrences";
import type { HorarioDia } from "@/types";

/** El próximo partido con sus horas reales, para comprobar de un vistazo que todo está como se quería. */
export function ResumenFijo({
  rrule,
  horarios,
  horasLimite,
  publicaSolo,
}: {
  rrule: string;
  horarios: Record<string, HorarioDia>;
  horasLimite: number | null;
  publicaSolo: boolean;
}) {
  const [proximo, ...siguientes] = nextOccurrences(rrule, horarios, 3);
  const horario = proximo && horarioDelDia(horarios, proximo);
  if (!proximo || !horario?.horaApertura || !horario.horaEvento) return null;

  const abre = fechaApertura(proximo, horario);
  const cierra = horasLimite ? new Date(proximo.getTime() - horasLimite * 3_600_000) : null;
  const fin = new Date(proximo.getTime() + horario.duracionMinutos * 60_000);
  const momento = (d: Date) => `${formatDia(d)}, ${formatTime(d)}`;

  const pasos: [string, string][] = [
    [!publicaSolo ? "Cuando lo publiques" : abre <= new Date() ? "Desde ya" : momento(abre), "El grupo ya puede confirmar"],
    ...(cierra ? [[momento(cierra), "Se cierran las confirmaciones"] as [string, string]] : []),
    [momento(proximo), `Empieza el partido, hasta las ${formatTime(fin)}`],
  ];

  return (
    <div className="rounded-lg bg-muted p-4" aria-live="polite">
      <p className="font-semibold">Así será el próximo partido</p>
      <ol className="mt-3">
        {pasos.map(([cuando, que], i) => (
          <li key={que} className="relative flex gap-3 pb-3 last:pb-0">
            {i < pasos.length - 1 && <span aria-hidden className="absolute bottom-0 left-[5px] top-3 w-0.5 bg-input" />}
            <span
              aria-hidden
              className={`relative mt-1.5 size-3 shrink-0 rounded-full ${i === pasos.length - 1 ? "bg-primary" : "bg-foreground"}`}
            />
            <span className="min-w-0 text-sm">
              <span className="block font-semibold">{cuando}</span>
              <span className="block text-muted-foreground">{que}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t border-border pt-3 text-sm text-muted-foreground">
        {humanizeRRule(rrule)}
        {siguientes.length > 0 && `. Después: ${siguientes.map((d) => formatDia(d).toLowerCase()).join(" y ")}`}.
      </p>
    </div>
  );
}
