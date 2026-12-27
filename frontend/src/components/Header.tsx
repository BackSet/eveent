import { memo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { APP_NAME } from "@/lib/brand";
import { getRouteMeta } from "@/lib/iconography";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/Logo";
import { PlayerAvatar } from "@/components/ui/player-identity";

/**
 * Cabecera: en el teléfono lleva el logotipo (o «volver») y el perfil. En pantallas grandes la
 * navegación lateral ya hace ese trabajo, así que solo aparece «volver» en pantallas interiores.
 */
export const Header = memo(function Header() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const parent = getRouteMeta(pathname)?.parent;

  return (
    <header
      className={cn(
        "app-header z-30 shrink-0 border-b border-border bg-card md:border-0 md:bg-transparent",
        !parent && "md:hidden"
      )}
    >
      <div className="mx-auto flex min-h-14 w-full max-w-[72rem] items-center justify-between gap-2 px-4 sm:px-6 md:min-h-0 md:pt-4">
        {parent ? (
          <Link
            to={parent.path}
            className="-ml-2 flex min-h-11 min-w-0 items-center gap-2 rounded-md px-2 text-sm font-semibold text-foreground hover:bg-accent"
          >
            <ArrowLeft size={20} className="shrink-0" aria-hidden />
            <span className="truncate">{parent.label}</span>
          </Link>
        ) : (
          <Link to="/dashboard" aria-label={`${APP_NAME}, ir al inicio`} className="flex min-h-11 items-center rounded-sm">
            <Logo className="h-6" />
          </Link>
        )}
        <Link to="/perfil" aria-label="Mi perfil" className="grid size-11 place-items-center rounded-full md:hidden">
          <PlayerAvatar nombre={user?.nombre} username={user?.username} />
        </Link>
      </div>
    </header>
  );
});
