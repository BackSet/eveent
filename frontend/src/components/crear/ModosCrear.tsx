import { Link, useLocation } from "react-router-dom";
import type { DatosPartido } from "@/lib/datosPartido";
import { cn } from "@/lib/utils";

const MODOS = [
  { to: "/convocatorias/rapido", titulo: "Rápido" },
  { to: "/convocatorias/new", titulo: "A medida" },
  { to: "/convocatorias/recurrentes/new", titulo: "Se repite" },
];

/** Las tres formas de crear un partido, siempre a la vista para poder cambiar. Lo ya escrito pasa de una a otra. */
export function ModosCrear({ datos }: { datos: DatosPartido }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Forma de crear el partido" className="flex gap-6 border-b border-border">
      {MODOS.map(({ to, titulo }) => {
        const actual = pathname === to;
        return (
          <Link
            key={to}
            to={to}
            state={{ datos }}
            replace
            aria-current={actual ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center border-b-[3px] text-sm font-semibold hover:text-foreground",
              actual ? "border-primary text-foreground" : "border-transparent text-muted-foreground"
            )}
          >
            {titulo}
          </Link>
        );
      })}
    </nav>
  );
}
