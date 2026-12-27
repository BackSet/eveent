import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, X } from "lucide-react";
import api from "@/services/api";
import type { RetoPendiente } from "@/types";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { formatDia, formatTime } from "@/lib/formatDate";

/** Grupos que quieren jugar contra los míos y esperan respuesta. No muestra nada si no hay. */
export function RetosPendientes({ onCambio }: { onCambio: () => void }) {
  const toast = useToast();
  const [retos, setRetos] = useState<RetoPendiente[]>([]);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    api.get<RetoPendiente[]>("/api/retos/pendientes").then(({ data }) => setRetos(data)).catch(() => {});
  }, []);
  useEffect(cargar, [cargar]);

  async function contestar(r: RetoPendiente, acepta: boolean) {
    const base = `/api/convocatorias/${r.convocatoriaId}/reto/${r.grupo.id}`;
    setOcupado(true);
    try {
      await (acepta ? api.post(`${base}/aceptar`) : api.delete(base));
      toast.success(acepta ? `${r.grupo.nombre} juega` : "Avisamos que no pueden");
      onCambio();
    } catch (err) {
      toast.error("No se guardó la respuesta", getApiErrorMessage(err));
    } finally {
      setOcupado(false);
      cargar();
    }
  }

  if (retos.length === 0) return null;

  return (
    <section aria-labelledby="retos" className="space-y-3">
      <h2 id="retos" className="titulo-seccion">
        Quieren jugar contra ustedes
      </h2>
      <ul className="divide-y divide-border rounded-lg border border-primary-text bg-card">
        {retos.map((r) => (
          <li key={`${r.convocatoriaId}-${r.grupo.id}`} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-56">
              <Link to={`/convocatorias/${r.convocatoriaId}`} className="break-words font-semibold underline-offset-4 hover:underline">
                {r.retador?.nombre ?? r.titulo} contra {r.grupo.nombre}
              </Link>
              <p className="text-sm text-muted-foreground">
                {[`${formatDia(r.fechaHora)}, ${formatTime(r.fechaHora)}`, r.lugar, r.porEquipo ? `${r.porEquipo} por grupo` : null].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 max-sm:w-full">
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => contestar(r, true)}>
                <Check aria-hidden /> Aceptar
              </Button>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => contestar(r, false)}>
                <X aria-hidden /> No podemos
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
