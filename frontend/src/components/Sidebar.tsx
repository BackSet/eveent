import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  NAV_ADMIN,
  NAV_CONFIG,
  NAV_CONVOCATORIAS,
  NAV_GENERAL,
  type NavItemConfig,
} from "@/lib/iconography";
import { NavIcon } from "@/components/ui/page-icon";
import { cn } from "@/lib/utils";
import { PlayerIdentity } from "@/components/ui/player-identity";

function isItemActive(item: NavItemConfig, path: string) {
  return item.path === "/dashboard" ? path === item.path : path.startsWith(item.path);
}

function NavSection({
  title,
  items,
  locationPath,
  onNavigate,
}: {
  title: string;
  items: NavItemConfig[];
  locationPath: string;
  onNavigate?: () => void;
}) {
  if (items.length === 0) return null;
  const headingId = `nav-${title.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <section aria-labelledby={headingId} className="space-y-0.5">
      <h2 id={headingId} className="px-3 pb-1 text-xs font-semibold text-muted-foreground">
        {title}
      </h2>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = isItemActive(item, locationPath);
          return (
            <li key={item.path}>
              <Link
                to={item.path}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring lg:min-h-9",
                  active
                    ? "bg-primary/10 font-semibold text-foreground before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <NavIcon icon={item.icon} active={active} size={17} />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Contenido de navegación compartido por la barra lateral (escritorio) y el cajón (móvil). */
function NavigationContent({ onNavigate, closeButton }: { onNavigate?: () => void; closeButton?: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { hasPermission, user, logout } = useAuth();

  const filterByPermission = useCallback(
    (items: NavItemConfig[]) =>
      items.filter((item) => {
        if (item.permission && !hasPermission(item.permission)) return false;
        if (item.anyPermissions?.length && !item.anyPermissions.some(hasPermission)) return false;
        return true;
      }),
    [hasPermission]
  );

  const general = useMemo(() => filterByPermission(NAV_GENERAL), [filterByPermission]);
  const config = useMemo(() => filterByPermission(NAV_CONFIG), [filterByPermission]);
  const admin = useMemo(() => filterByPermission(NAV_ADMIN), [filterByPermission]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <Link to="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5 rounded-md">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-primary text-sm font-black text-primary-foreground shadow-sm">
            E
          </span>
          <span className="text-base font-bold tracking-tight text-foreground">Event</span>
        </Link>
        {closeButton}
      </div>

      <Link
        to="/perfil"
        onClick={onNavigate}
        className="mx-2 mt-2 rounded-md px-2 py-2 transition-colors hover:bg-secondary"
        aria-label="Ver mi perfil"
      >
        <PlayerIdentity nombre={user?.nombre} username={user?.username} variant="compact" className="w-full min-w-0" />
      </Link>

      <nav aria-label="Principal" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
        <NavSection title="Mi espacio" items={general} locationPath={location.pathname} onNavigate={onNavigate} />
        <NavSection title="Encuentros" items={NAV_CONVOCATORIAS} locationPath={location.pathname} onNavigate={onNavigate} />
        <NavSection title="Configuración" items={config} locationPath={location.pathname} onNavigate={onNavigate} />
        <NavSection title="Administración" items={admin} locationPath={location.pathname} onNavigate={onNavigate} />
      </nav>

      <div className="border-t border-border p-2">
        <button
          type="button"
          onClick={() => {
            logout();
            navigate("/login");
          }}
          className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive lg:min-h-9"
        >
          <LogOut size={16} className="shrink-0" aria-hidden />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

/** Barra lateral fija, visible desde `lg`. */
export const Sidebar = memo(function Sidebar() {
  return (
    <aside className="hidden h-full w-64 shrink-0 border-r border-border bg-muted/40 dark:bg-card/45 lg:block">
      <NavigationContent />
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
          <div ref={sheetRef} className="nav-drawer-sheet border-r border-border bg-background">
            <NavigationContent
              onNavigate={close}
              closeButton={
                <button
                  type="button"
                  onClick={close}
                  autoFocus
                  aria-label="Cerrar menú"
                  className="grid h-10 w-10 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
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
