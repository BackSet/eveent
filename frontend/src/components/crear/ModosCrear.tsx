import { Link, useLocation } from "react-router-dom";
import { Repeat, SlidersHorizontal, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

const MODOS = [
  { to: "/convocatorias/rapido", icon: Zap, titulo: "Rápido", texto: "Lo básico y a jugar" },
  { to: "/convocatorias/new", icon: SlidersHorizontal, titulo: "A medida", texto: "Con todas las opciones" },
  { to: "/convocatorias/recurrentes/new", icon: Repeat, titulo: "Se repite", texto: "Mismo día, cada semana" },
];

/** Las tres formas de crear un partido, siempre a la vista para poder cambiar. */
export function ModosCrear() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Forma de crear el partido" className="grid grid-cols-3 gap-2">
      {MODOS.map(({ to, icon: Icon, titulo, texto }) => {
        const actual = pathname === to;
        return (
          <Link
            key={to}
            to={to}
            replace
            aria-current={actual ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-center text-sm sm:items-start sm:px-4 sm:text-left",
              actual ? "border-primary-text bg-primary-soft text-primary-text" : "border-input bg-card hover:bg-accent"
            )}
          >
            <span className="flex flex-col items-center gap-1 font-semibold min-[26rem]:flex-row min-[26rem]:gap-1.5">
              <Icon size={18} aria-hidden /> {titulo}
            </span>
            <span className={cn("hidden sm:block", !actual && "text-muted-foreground")}>{texto}</span>
          </Link>
        );
      })}
    </nav>
  );
}
