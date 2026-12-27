import { useNavigate } from "react-router-dom";
import { MoreVertical, Pencil, Trash2, XCircle } from "lucide-react";
import type { Convocatoria } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import type { usePartidoAcciones } from "@/hooks/usePartidoAcciones";
import { canCancelConvocatoria, canDeleteConvocatoria, canEditConvocatoria } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface PartidoMenuProps {
  conv: Convocatoria;
  acciones: ReturnType<typeof usePartidoAcciones>;
  className?: string;
}

/** Acciones de quien organiza, juntas y con nombre. No aparece si no puedes hacer ninguna. */
export function PartidoMenu({ conv, acciones, className }: PartidoMenuProps) {
  const navigate = useNavigate();
  const { hasPermission, user } = useAuth();
  const puedeEditar = canEditConvocatoria(conv, hasPermission, user?.id);
  const puedeCancelar = canCancelConvocatoria(conv, hasPermission, user?.id);
  const puedeEliminar = canDeleteConvocatoria(conv, hasPermission, user?.id);
  if (!puedeEditar && !puedeCancelar && !puedeEliminar) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Organizar ${conv.titulo}`} className={cn("text-current", className)}>
          <MoreVertical aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {puedeEditar && (
          <DropdownMenuItem onSelect={() => navigate(`/convocatorias/${conv.id}/edit`)}>
            <Pencil aria-hidden /> Editar
          </DropdownMenuItem>
        )}
        {puedeEditar && (puedeCancelar || puedeEliminar) && <DropdownMenuSeparator />}
        {puedeCancelar && (
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => acciones.cancelar(conv)}>
            <XCircle aria-hidden /> Cancelar partido
          </DropdownMenuItem>
        )}
        {puedeEliminar && (
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => acciones.eliminar(conv)}>
            <Trash2 aria-hidden /> Eliminar
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
