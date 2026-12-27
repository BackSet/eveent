import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MobileNavDrawer, Sidebar, TabletRail, type MobileNavDrawerHandle } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { SeoHead } from "@/components/SeoHead";
import { MobileTabBar } from "@/components/MobileTabBar";
import { getRouteMeta } from "@/lib/iconography";

/** Teléfono: barra inferior. Tableta: riel lateral. Computadora: barra lateral completa. */
export const Layout = memo(function Layout() {
  const { pathname } = useLocation();
  const drawerRef = useRef<MobileNavDrawerHandle>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => drawerRef.current?.open(), []);

  // El contenido se desplaza dentro de <main>: cada pantalla nueva empieza arriba.
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a href="#main-content" className="skip-link">
        Saltar al contenido
      </a>
      <SeoHead noindex title={getRouteMeta(pathname)?.title} canonicalPath={pathname} />
      <Sidebar />
      <TabletRail onOpenMenu={openMenu} menuOpen={menuOpen} />
      <MobileNavDrawer ref={drawerRef} onOpenChange={setMenuOpen} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header />
        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="app-main flex-1 overflow-y-auto overflow-x-hidden py-4 outline-none sm:py-6"
        >
          <Outlet />
        </main>
        <MobileTabBar onOpenMenu={openMenu} menuOpen={menuOpen} />
      </div>
    </div>
  );
});
