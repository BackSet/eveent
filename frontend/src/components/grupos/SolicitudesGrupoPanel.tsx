import { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";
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
        toast.success(`${s.usuarioNombre} ya está en ${s.grupoNombre}`);
        onResolved?.();
      } else {
        toast.info("Solicitud rechazada");
      }
    } catch (err) {
      toast.error("No se guardó la respuesta", getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (solicitudes.length === 0) return null;

  return (
    <section aria-labelledby="solicitudes-grupo-titulo" className="space-y-3">
      <h2 id="solicitudes-grupo-titulo" className="titulo-seccion">
        {solicitudes.length === 1 ? "1 persona quiere entrar" : `${solicitudes.length} personas quieren entrar`}
      </h2>
      <ul className="divide-y divide-border rounded-lg border border-primary-text bg-card">
        {solicitudes.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-semibold">{s.usuarioNombre}</p>
              <p className="text-sm text-muted-foreground">
                Al grupo {s.grupoNombre}
                {s.invitadoPorNombre && `, invitado por ${s.invitadoPorNombre}`}
              </p>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 max-sm:w-full">
              <Button size="sm" disabled={busyId === s.id} onClick={() => resolver(s, true)}>
                {busyId === s.id ? <Spinner size="sm" /> : <Check aria-hidden />} Aceptar
              </Button>
              <Button size="sm" variant="outline" disabled={busyId === s.id} onClick={() => resolver(s, false)}>
                <X aria-hidden /> Rechazar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
