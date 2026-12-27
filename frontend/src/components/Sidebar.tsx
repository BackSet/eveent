import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, Plus, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  NAV_ADMIN,
  NAV_CONFIG,
  NAV_GENERAL,
  filterNavItems,
  isNavItemActive,
  type NavItemConfig,
} from "@/lib/iconography";
import { canCreateConvocatorias } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Logo, LogoSymbol } from "@/components/Logo";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { Button } from "@/components/ui/button";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { APP_NAME } from "@/lib/brand";

function NavSection({ title, items, onNavigate }: { title?: string; items: NavItemConfig[]; onNavigate?: () => void }) {
  const { pathname } = useLocation();
  if (items.length === 0) return null;

  return (
    <section aria-label={title}>
      {title && <h2 className="px-3 pb-1 font-sans text-sm font-semibold tracking-normal text-muted-foreground">{title}</h2>}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = isNavItemActive(item, pathname);
          const Icon = item.icon;
          return (
            <li key={item.path}>
              <Link
                to={item.path}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-md px-3 text-base lg:min-h-10",
                  active ? "bg-primary-soft font-semibold text-primary-text" : "text-foreground hover:bg-accent"
                )}
              >
                <Icon size={20} className={cn("shrink-0", !active && "text-muted-foreground")} aria-hidden />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Navegación completa: barra lateral en computadora y menú «Más» en móvil y tableta. */
function NavigationContent({ onNavigate, closeButton }: { onNavigate?: () => void; closeButton?: React.ReactNode }) {
  const navigate = useNavigate();
  const { hasPermission, user, logout } = useAuth();

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-16 items-center justify-between gap-2 px-5">
        <Link to="/dashboard" onClick={onNavigate} className="rounded-sm" aria-label={`${APP_NAME}, ir al inicio`}>
          <Logo className="h-6" />
        </Link>
        {closeButton}
      </div>

      {canCreateConvocatorias(hasPermission) && (
        <div className="px-3 pb-3 pt-1">
          <Button asChild variant="outline" className="w-full">
            <Link to="/convocatorias/rapido" onClick={onNavigate}>
              <Plus aria-hidden /> Crear partido
            </Link>
          </Button>
        </div>
      )}

      <nav aria-label="Principal" className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
        <NavSection items={filterNavItems(NAV_GENERAL, hasPermission)} onNavigate={onNavigate} />
        <NavSection title="Organizar" items={filterNavItems(NAV_CONFIG, hasPermission)} onNavigate={onNavigate} />
        <NavSection title="Administrar" items={filterNavItems(NAV_ADMIN, hasPermission)} onNavigate={onNavigate} />
      </nav>

      <div className="space-y-1 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Link to="/perfil" onClick={onNavigate} className="block rounded-md p-2 hover:bg-accent" aria-label="Ver mi perfil">
          <PlayerIdentity nombre={user?.nombre} username={user?.username} variant="compact" />
        </Link>
        <ThemeSwitch />
        <button
          type="button"
          onClick={() => {
            logout();
            navigate("/login");
          }}
          className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-base text-muted-foreground hover:bg-accent hover:text-foreground lg:min-h-10"
        >
          <LogOut size={20} className="shrink-0" aria-hidden />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

/** Barra lateral fija en computadora (desde `lg`). */
export const Sidebar = memo(function Sidebar() {
  return (
    <aside className="hidden h-full w-64 shrink-0 border-r border-border bg-card lg:block">
      <NavigationContent />
    </aside>
  );
});

const railItem =
  "flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-md px-1 text-center text-xs font-semibold";

/** Riel lateral para tableta (`md` a `lg`): iconos con nombre, sin quitar alto a la pantalla. */
export const TabletRail = memo(function TabletRail({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const { pathname } = useLocation();
  const { hasPermission } = useAuth();
  const items = filterNavItems(NAV_GENERAL, hasPermission);

  return (
    <aside className="hidden h-full w-24 shrink-0 flex-col items-center gap-2 border-r border-border bg-card px-2 py-4 md:flex lg:hidden">
      <Link to="/dashboard" aria-label={`${APP_NAME}, ir al inicio`} className="mb-2 grid size-11 place-items-center rounded-md">
        <LogoSymbol className="h-8" />
      </Link>
      <nav aria-label="Principal" className="w-full space-y-1">
        {canCreateConvocatorias(hasPermission) && (
          <Link to="/convocatorias/rapido" className={cn(railItem, "text-foreground hover:bg-accent")}>
            <span className="grid h-7 w-12 place-items-center rounded-md bg-foreground text-background">
              <Plus size={20} aria-hidden />
            </span>
            Crear
          </Link>
        )}
        {items.map((item) => {
          const active = isNavItemActive(item, pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={active ? "page" : undefined}
              className={cn(railItem, active ? "text-foreground" : "text-muted-foreground hover:bg-accent")}
            >
              <span className={cn("grid h-7 w-12 place-items-center rounded-md", active && "bg-primary-soft text-primary-text")}>
                <Icon size={20} aria-hidden />
              </span>
              {item.label.replace("Mis a", "A").replace("Mis g", "G")}
            </Link>
          );
        })}
      </nav>
      <button
        type="button"
        onClick={onOpenMenu}
        aria-expanded={menuOpen}
        aria-controls="mobile-nav"
        className={cn(railItem, "mt-auto text-muted-foreground hover:bg-accent")}
      >
        <Menu size={20} aria-hidden />
        Más
      </button>
    </aside>
  );
});

export interface MobileNavDrawerHandle {
  open: () => void;
}

/**
 * Cajón de navegación para móvil/tablet: `<dialog>` modal (el resto de la página queda inerte,
 * Escape y foco gestionados por el navegador) con deslizamiento nativo vía scroll-snap.
 */
export const MobileNavDrawer = forwardRef<MobileNavDrawerHandle, { onOpenChange: (open: boolean) => void }>(
  function MobileNavDrawer({ onOpenChange }, ref) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const scrollerRef = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const location = useLocation();

    const close = useCallback(() => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      // El IntersectionObserver cierra el diálogo cuando la hoja termina de salir.
      scroller.scrollTo({ left: scroller.scrollWidth, behavior: "auto" });
    }, []);

    useImperativeHandle(ref, () => ({
      open: async () => {
        const dialog = dialogRef.current;
        const scroller = scrollerRef.current;
        if (!dialog || !scroller || dialog.open) return;
        dialog.showModal();
        onOpenChange(true);
        if (!CSS.supports("scroll-initial-target", "nearest")) {
          scroller.scrollTo({ left: scroller.scrollWidth, behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }
        scroller.scrollTo({ left: 0, behavior: "auto" });
      },
    }));

    useEffect(() => {
      const dialog = dialogRef.current;
      const sheet = sheetRef.current;
      const scroller = scrollerRef.current;
      if (!dialog || !sheet || !scroller) return;

      const threshold = 1 / window.innerWidth;
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries.at(-1);
          if (entry && entry.intersectionRatio < threshold && dialog.open) {
            dialog.close();
            onOpenChange(false);
          }
        },
        { root: dialog, threshold: [threshold, 1] }
      );
      observer.observe(sheet);

      const onCancel = (event: Event) => {
        if (event.cancelable) {
          event.preventDefault();
          close();
        }
      };
      const onClick = (event: MouseEvent) => {
        if (!sheet.contains(event.target as Node)) close();
      };
      // Fallback del atenuado para navegadores sin animaciones ligadas al scroll.
      const onScroll = () => {
        const ratio = 1 - scroller.scrollLeft / sheet.offsetWidth;
        dialog.style.setProperty("--drawer-backdrop", String(Math.max(0, Math.min(1, ratio))));
      };
      const needsScrollFallback = !CSS.supports("animation-timeline: scroll()");

      dialog.addEventListener("cancel", onCancel);
      dialog.addEventListener("click", onClick);
      if (needsScrollFallback) scroller.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        observer.disconnect();
        dialog.removeEventListener("cancel", onCancel);
        dialog.removeEventListener("click", onClick);
        scroller.removeEventListener("scroll", onScroll);
      };
    }, [close, onOpenChange]);

    // Al navegar a otra ruta, cerrar el cajón.
    useEffect(() => {
      if (dialogRef.current?.open) close();
    }, [location.pathname, close]);

    return (
      <dialog ref={dialogRef} id="mobile-nav" className="nav-drawer lg:hidden" aria-label="Menú de navegación">
        <div ref={scrollerRef} className="nav-drawer-scroller">
          <div ref={sheetRef} className="nav-drawer-sheet border-r border-border bg-card">
            <NavigationContent
              onNavigate={close}
              closeButton={
                <button
                  type="button"
                  onClick={close}
                  autoFocus
                  aria-label="Cerrar menú"
                  className="-mr-3 grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X size={18} aria-hidden />
                </button>
              }
            />
          </div>
        </div>
      </dialog>
    );
  }
);
