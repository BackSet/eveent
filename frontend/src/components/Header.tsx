import { memo, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { Moon, Sun, Laptop, ChevronRight, Trophy } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";
import { getBreadcrumbIcon } from "@/lib/iconography";
import { NavIcon } from "@/components/ui/page-icon";

type CrumbSegment = { label: string; path: string; icon?: typeof Trophy | null };

export const Header = memo(function Header() {
  const { theme, setTheme } = useTheme();
  const location = useLocation();

  const cycleTheme = () => {
    if (theme === "light") setTheme("dark");
    else if (theme === "dark") setTheme("system");
    else setTheme("light");
  };

  const breadcrumbs = useMemo((): CrumbSegment[] => {
    const path = location.pathname;
    const segments: CrumbSegment[] = [
      { label: "Event", path: "/dashboard", icon: Trophy },
    ];

    const push = (label: string, segmentPath: string) => {
      segments.push({ label, path: segmentPath, icon: getBreadcrumbIcon(segmentPath) });
    };

    if (path.startsWith("/dashboard")) {
      push("Inicio", "/dashboard");
    } else if (path.startsWith("/deportes")) {
      push("Disciplinas", "/deportes");
    } else if (path.startsWith("/convocatorias")) {
      push("Convocatorias", "/convocatorias");
      if (path.includes("/recurrentes/new")) {
        push("Nueva regla", path);
      } else if (path.match(/\/convocatorias\/recurrentes\/\d+\/edit/)) {
        push("Editar regla", path);
      } else if (path.includes("/new")) {
        push("Nueva convocatoria", path);
      } else if (path.match(/\/convocatorias\/\d+\/edit/)) {
        push("Editar", path);
      } else if (path.match(/\/convocatorias\/\d+/)) {
        push("Detalle", path);
      }
    } else if (path.startsWith("/mis-asistencias")) {
      push("Mis asistencias", "/mis-asistencias");
    } else if (path.startsWith("/mis-grupos")) {
      push("Mis grupos", "/mis-grupos");
    } else if (path.startsWith("/perfil")) {
      push("Mi perfil", "/perfil");
    } else if (path.startsWith("/usuarios")) {
      push("Usuarios", "/usuarios");
    } else if (path.startsWith("/grupos")) {
      push("Grupos", "/grupos");
    } else if (path.startsWith("/roles")) {
      push("Roles", "/roles");
    } else if (path.startsWith("/permisos")) {
      push("Permisos", "/permisos");
    }

    return segments;
  }, [location.pathname]);

  type RenderCrumb = CrumbSegment | null;

  const mobileCrumbs = useMemo((): RenderCrumb[] => {
    // En móvil el logo ya lleva al inicio: se muestran solo la sección y la página actual.
    return breadcrumbs.slice(1).slice(-2);
  }, [breadcrumbs]);

  const renderCrumbs = (crumbs: RenderCrumb[]) =>
    crumbs.map((seg, idx) => {
      if (seg === null) {
        return (
          <div key="ellipsis" className="flex items-center gap-1.5 shrink-0">
            <ChevronRight size={12} className="text-muted-foreground/60 shrink-0" />
            <span className="text-muted-foreground">…</span>
          </div>
        );
      }
      const isLast = idx === crumbs.length - 1;
      const Icon = seg.icon;
      return (
        <div key={seg.path + idx} className="flex items-center gap-1.5 min-w-0 overflow-hidden">
          {idx > 0 && (
            <ChevronRight size={12} className="text-muted-foreground/60 shrink-0" />
          )}
          {isLast ? (
            <span aria-current="page" className="text-foreground font-semibold truncate flex items-center gap-1.5">
              {Icon && <NavIcon icon={Icon} active size={14} className="text-foreground" />}
              {seg.label}
            </span>
          ) : (
            <Link
              to={seg.path}
              className="text-muted-foreground hover:text-foreground transition-colors truncate flex items-center gap-1.5"
            >
              {Icon && <NavIcon icon={Icon} size={14} />}
              {seg.label}
            </Link>
          )}
        </div>
      );
    });

  return (
    <header className="app-header sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-border bg-background/80 px-2 backdrop-blur-md select-none sm:px-6 lg:min-h-12">
      <Link
        to="/dashboard"
        aria-label="Event, ir al inicio"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-md lg:hidden"
      >
        <span className="grid h-7 w-7 place-items-center rounded-md bg-primary text-sm font-black text-primary-foreground shadow-sm">
          E
        </span>
      </Link>
      <nav aria-label="Ruta de navegación" className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-sm font-medium">
        <span className="lg:hidden flex items-center gap-1.5 min-w-0 overflow-hidden">
          {renderCrumbs(mobileCrumbs)}
        </span>
        <span className="hidden lg:flex items-center gap-1.5 min-w-0 overflow-hidden">
          {renderCrumbs(breadcrumbs)}
        </span>
      </nav>

      <div className="flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={cycleTheme}
          className="h-10 w-10 rounded-md interactive-hover transition-colors lg:h-9 lg:w-9"
          title={`Tema: ${theme === "light" ? "Claro" : theme === "dark" ? "Oscuro" : "Sistema"}`}
          aria-label={`Cambiar tema (actual: ${theme === "light" ? "claro" : theme === "dark" ? "oscuro" : "sistema"})`}
        >
          {theme === "light" && <Sun size={17} className="text-warning" aria-hidden />}
          {theme === "dark" && <Moon size={17} className="text-muted-foreground hover:text-foreground" aria-hidden />}
          {theme === "system" && <Laptop size={17} className="text-info" aria-hidden />}
        </Button>
      </div>
    </header>
  );
});
