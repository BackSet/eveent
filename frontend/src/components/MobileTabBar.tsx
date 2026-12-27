import { memo } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, ClipboardCheck, House, Menu, Plus, UsersRound, type LucideIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { isNavItemActive } from "@/lib/iconography";
import { canCreateConvocatorias } from "@/lib/permissions";
import { cn } from "@/lib/utils";

type TabItem = { path: string; label: string; icon: LucideIcon; crear?: boolean };

const tabClass =
  "flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-md px-1 text-xs font-semibold focus-visible:outline-offset-[-2px]";

/**
 * Barra inferior del teléfono: lo que más se usa, al alcance del pulgar. «Crear» queda en el
 * centro para quien puede convocar; «Más» abre el menú completo.
 */
export const MobileTabBar = memo(function MobileTabBar({
  onOpenMenu,
  menuOpen,
}: {
  onOpenMenu: () => void;
  menuOpen: boolean;
}) {
  const { pathname } = useLocation();
  const { hasPermission } = useAuth();
  const creando = pathname === "/convocatorias/rapido" || pathname.endsWith("/new");

  const tabs: TabItem[] = [
    { path: "/dashboard", label: "Inicio", icon: House },
    { path: "/convocatorias", label: "Partidos", icon: CalendarDays },
  ];
  if (canCreateConvocatorias(hasPermission)) {
    tabs.push({ path: "/convocatorias/rapido", label: "Crear", icon: Plus, crear: true });
  } else {
    tabs.push({ path: "/mis-asistencias", label: "Asistencias", icon: ClipboardCheck });
  }
  if (hasPermission("ver_grupos")) tabs.push({ path: "/mis-grupos", label: "Grupos", icon: UsersRound });

  const isActive = (tab: TabItem) => (creando ? !!tab.crear : !tab.crear && isNavItemActive(tab, pathname));
  const enOtraSeccion = !tabs.some(isActive);

  return (
    <nav aria-label="Principal" className="mobile-tabbar md:hidden">
      <ul className="mx-auto flex max-w-lg items-stretch gap-1">
        {tabs.map((tab) => {
          const active = isActive(tab);
          const Icon = tab.icon;
          return (
            <li key={tab.path} className="flex flex-1">
              <Link
                to={tab.path}
                aria-current={active ? "page" : undefined}
                className={cn(tabClass, active || tab.crear ? "text-foreground" : "text-muted-foreground")}
              >
                <span
                  className={cn(
                    "grid h-7 w-12 place-items-center rounded-md",
                    tab.crear && !active && "bg-foreground text-background",
                    active && "bg-primary-soft text-primary-text"
                  )}
                >
                  <Icon size={20} aria-hidden />
                </span>
                {tab.label}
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
            className={cn(tabClass, enOtraSeccion ? "text-foreground" : "text-muted-foreground")}
          >
            <span
              className={cn("grid h-7 w-12 place-items-center rounded-md", enOtraSeccion && "bg-primary-soft text-primary-text")}
            >
              <Menu size={20} aria-hidden />
            </span>
            Más
          </button>
        </li>
      </ul>
    </nav>
  );
});
