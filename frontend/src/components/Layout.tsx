import { memo, useCallback, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MobileNavDrawer, Sidebar, type MobileNavDrawerHandle } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { SeoHead } from "@/components/SeoHead";

export const Layout = memo(function Layout() {
  const { pathname } = useLocation();
  const drawerRef = useRef<MobileNavDrawerHandle>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => drawerRef.current?.open(), []);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a href="#main-content" className="skip-link">
        Saltar al contenido
      </a>
      <SeoHead noindex canonicalPath={pathname} />
      <Sidebar />
      <MobileNavDrawer ref={drawerRef} onOpenChange={setMenuOpen} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header onOpenMenu={openMenu} menuOpen={menuOpen} />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-x-hidden overflow-y-auto p-4 outline-none sm:p-6 lg:p-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
});
