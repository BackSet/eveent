import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Cake, ChevronRight } from "lucide-react";
import api from "@/services/api";
import type { Cumpleanos } from "@/types";
import { CobroDialog } from "@/components/cuentas/CobroDialog";
import { Button } from "@/components/ui/button";
import { fechaLocal } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

/** Quién cumple años pronto en mis grupos. El servidor nunca manda el mío. */
export function ProximosCumpleanos() {
  const navigate = useNavigate();
  const [cumples, setCumples] = useState<Cumpleanos[]>([]);
  const [festejar, setFestejar] = useState<Cumpleanos | null>(null);

  useEffect(() => {
    let cancelado = false;
    const hoy = new Date().setHours(0, 0, 0, 0);
    api
      .get<Cumpleanos[]>("/api/cumpleanos")
      .then(({ data }) => !cancelado && setCumples(data.filter((c) => fechaLocal(c.fecha).getTime() >= hoy)))
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, []);

  if (cumples.length === 0) return null;

  return (
    <section aria-labelledby="cumpleanos" className="space-y-3">
      <h2 id="cumpleanos" className="titulo-seccion">
        Cumpleaños
      </h2>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {cumples.map((c) => {
          const [festejo] = c.festejos;
          const quien = (
            <>
              <Cake size={20} aria-hidden className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{c.nombre}</span>
                <span className="block text-sm text-muted-foreground">
                  {formatDia(fechaLocal(c.fecha))}
                  {festejo && " · Hay sorpresa"}
                </span>
              </span>
            </>
          );
          return (
            <li key={c.usuarioId}>
              {festejo ? (
                <Link
                  to={`/mis-grupos/${festejo.grupoId}/cuentas/${festejo.id}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]"
                >
                  {quien}
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
                </Link>
              ) : (
                <div className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
                  {quien}
                  {c.grupos.length > 0 && (
                    <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setFestejar(c)}>
                      Organizar
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {festejar && (
        <CobroDialog
          open
          onOpenChange={(abierto) => !abierto && setFestejar(null)}
          tipo="CUMPLEANOS"
          grupos={festejar.grupos}
          cumple={festejar}
          onGuardado={(c) => navigate(`/mis-grupos/${c.grupoId}/cuentas/${c.id}`)}
        />
      )}
    </section>
  );
}
