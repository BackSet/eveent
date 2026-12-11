import { useCallback, useEffect, useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import api from "@/services/api";
import type { SolicitudGrupo } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

/**
 * Solicitudes para unirse a los grupos que gestiona el usuario (llegan cuando alguien se registra
 * desde el enlace de invitación de un jugador). No muestra nada si no hay pendientes.
 */
export function SolicitudesGrupoPanel({ onResolved }: { onResolved?: () => void }) {
  const toast = useToast();
  const [solicitudes, setSolicitudes] = useState<SolicitudGrupo[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(() => {
    api
      .get<SolicitudGrupo[]>("/api/grupos/solicitudes/pendientes")
      .then(({ data }) => setSolicitudes(data))
      .catch(() => setSolicitudes([]));
  }, []);

  useEffect(load, [load]);

  async function resolver(s: SolicitudGrupo, aprobar: boolean) {
    setBusyId(s.id);
    try {
      await api.put(`/api/grupos/solicitudes/${s.id}?aprobar=${aprobar}`);
      setSolicitudes((prev) => prev.filter((x) => x.id !== s.id));
      if (aprobar) {
        toast.success("Solicitud aprobada", `${s.usuarioNombre} ya es parte de «${s.grupoNombre}».`);
        onResolved?.();
      } else {
        toast.info("Solicitud rechazada");
      }
    } catch (err) {
      toast.error("No se pudo resolver la solicitud", getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (solicitudes.length === 0) return null;

  return (
    <section aria-labelledby="solicitudes-grupo-titulo" className="rounded-lg border border-primary/30 bg-primary/5 p-4 animate-fadeIn">
      <h2 id="solicitudes-grupo-titulo" className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground">
        <UserPlus size={16} aria-hidden className="text-primary" />
        Solicitudes para unirse
        <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{solicitudes.length}</span>
      </h2>
      <ul className="divide-y divide-border rounded-md border border-border bg-card">
        {solicitudes.map((s) => (
          <li key={s.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold text-foreground">
                {s.usuarioNombre}
                {s.usuarioUsername && <span className="ml-1 font-normal text-muted-foreground">@{s.usuarioUsername}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                Quiere unirse a «{s.grupoNombre}»
                {s.invitadoPorNombre ? ` · invitado por ${s.invitadoPorNombre}` : ""}
              </p>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2">
              <Button size="sm" className="h-10 sm:h-8" disabled={busyId === s.id} onClick={() => resolver(s, true)}>
                {busyId === s.id ? <Spinner size="sm" /> : <Check size={14} aria-hidden />} Aprobar
              </Button>
              <Button size="sm" variant="outline" className="h-10 sm:h-8" disabled={busyId === s.id} onClick={() => resolver(s, false)}>
                <X size={14} aria-hidden /> Rechazar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
