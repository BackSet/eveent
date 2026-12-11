import { memo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ClipboardCheck, LayoutDashboard, Megaphone, Menu, UserCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type TabItem = { path: string; label: string; icon: LucideIcon };

const TABS: TabItem[] = [
  { path: "/dashboard", label: "Inicio", icon: LayoutDashboard },
  { path: "/convocatorias", label: "Partidos", icon: Megaphone },
  { path: "/mis-asistencias", label: "Asistencias", icon: ClipboardCheck },
  { path: "/perfil", label: "Perfil", icon: UserCircle },
];

function isActive(path: string, current: string) {
  return path === "/dashboard" ? current === path : current.startsWith(path);
}

const tabClass =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-xs font-medium leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring";

/**
 * Barra de pestañas inferior para teléfonos y tablets (< lg): acceso con el pulgar a las
 * secciones que más se usan. "Más" abre el cajón con el resto del menú.
 */
export const MobileTabBar = memo(function MobileTabBar({
  onOpenMenu,
  menuOpen,
}: {
  onOpenMenu: () => void;
  menuOpen: boolean;
}) {
  const { pathname } = useLocation();
  const anyTabActive = TABS.some((t) => isActive(t.path, pathname));

  return (
    <nav aria-label="Accesos rápidos" className="mobile-tabbar lg:hidden">
      <ul className="mx-auto flex max-w-lg items-stretch gap-1">
        {TABS.map(({ path, label, icon: Icon }) => {
          const active = isActive(path, pathname);
          return (
            <li key={path} className="flex flex-1">
              <Link
                to={path}
                aria-current={active ? "page" : undefined}
                className={cn(
                  tabClass,
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid h-7 w-12 place-items-center rounded-full transition-colors",
                    active && "bg-primary/15 text-primary"
                  )}
                >
                  <Icon size={20} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                </span>
                <span className={cn(active && "font-semibold")}>{label}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            className={cn(
              tabClass,
              !anyTabActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span
              className={cn(
                "grid h-7 w-12 place-items-center rounded-full transition-colors",
                !anyTabActive && "bg-primary/15 text-primary"
              )}
            >
              <Menu size={20} aria-hidden />
            </span>
            <span className={cn(!anyTabActive && "font-semibold")}>Más</span>
          </button>
        </li>
      </ul>
    </nav>
  );
});
