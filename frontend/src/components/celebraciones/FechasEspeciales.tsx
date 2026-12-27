import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Cake, ChevronRight, PartyPopper } from "lucide-react";
import api from "@/services/api";
import type { FechaEspecial, FechasEspeciales as Respuesta } from "@/types";
import { CelebracionDialog } from "@/components/celebraciones/CelebracionDialog";
import { Button } from "@/components/ui/button";
import { aDia } from "@/lib/celebraciones";
import { fechaLocal } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

const dia = (fecha: string) => formatDia(fechaLocal(fecha));

function detalle({ fecha, celebracion }: FechaEspecial): string {
  if (!celebracion) return dia(fecha);
  return [dia(fecha), celebracion.fecha !== fecha && `Se celebra: ${dia(celebracion.fecha)}`, celebracion.sorpresa && "Sorpresa"]
    .filter(Boolean)
    .join(" · ");
}

interface FechasEspecialesProps {
  /** Solo las de un grupo. Ahí siempre se pueden añadir; en Inicio, sin fechas no sale nada. */
  grupoId?: number;
}

/** Cumpleaños y otras fechas de mis grupos. El servidor nunca manda mi cumpleaños ni mis sorpresas. */
export function FechasEspeciales({ grupoId }: FechasEspecialesProps) {
  const navigate = useNavigate();
  const [datos, setDatos] = useState<Respuesta | null>(null);
  /** El cumpleaños que se va a celebrar, o "nueva" para cualquier otra fecha. */
  const [abierta, setAbierta] = useState<FechaEspecial | "nueva" | null>(null);

  useEffect(() => {
    let cancelado = false;
    setDatos(null);
    api
      .get<Respuesta>(`/api/fechas-especiales${grupoId ? `?grupoId=${grupoId}` : ""}`)
      .then(({ data }) => !cancelado && setDatos(data))
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [grupoId]);

  if (!datos) return null;
  const hoy = aDia(new Date());
  const fechas = datos.fechas.filter((f) => f.fecha >= hoy || (f.celebracion?.fecha ?? "") >= hoy);
  const puedeAnadir = datos.grupos.length > 0;
  if (fechas.length === 0 && !(grupoId && puedeAnadir)) return null;

  const Titulo = grupoId ? "h3" : "h2";
  return (
    <section aria-labelledby="fechas-especiales" className={grupoId ? "rounded-lg border border-border bg-card" : "space-y-3"}>
      <div className={`flex items-center justify-between gap-3 ${grupoId ? "px-4 py-3" : ""}`}>
        <div className="min-w-0">
          <Titulo id="fechas-especiales" className={grupoId ? "font-semibold" : "titulo-seccion"}>
            Fechas especiales
          </Titulo>
          {fechas.length === 0 && <p className="text-sm text-muted-foreground">Un cumpleaños, una boda, una graduación o lo que quieran.</p>}
        </div>
        {puedeAnadir && (
          <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setAbierta("nueva")}>
            Añadir
          </Button>
        )}
      </div>
      {fechas.length > 0 && (
        <ul className={`divide-y divide-border ${grupoId ? "border-t border-border" : "overflow-hidden rounded-lg border border-border bg-card"}`}>
          {fechas.map((f) => {
            const Icono = f.motivo === "CUMPLEANOS" ? Cake : PartyPopper;
            const contenido = (
              <>
                <Icono size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{f.nombre}</span>
                  <span className="block text-sm text-muted-foreground">{detalle(f)}</span>
                </span>
              </>
            );
            return (
              <li key={f.celebracion ? `c${f.celebracion.id}` : `u${f.homenajeadoId}`}>
                {f.celebracion ? (
                  <Link
                    to={`/mis-grupos/${f.celebracion.grupoId}/cuentas/${f.celebracion.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]"
                  >
                    {contenido}
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
                  </Link>
                ) : (
                  <div className="flex min-h-16 items-center gap-3 px-4 py-3">
                    {contenido}
                    {f.grupos.length > 0 && (
                      <Button variant="outline" size="sm" className="shrink-0" onClick={() => setAbierta(f)}>
                        Celebrar
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {abierta && (
        <CelebracionDialog
          open
          onOpenChange={(abre) => !abre && setAbierta(null)}
          grupos={abierta === "nueva" ? datos.grupos : abierta.grupos}
          fecha={abierta === "nueva" ? undefined : abierta}
          onGuardado={(c) => navigate(`/mis-grupos/${c.grupoId}/cuentas/${c.id}`)}
        />
      )}
    </section>
  );
}
