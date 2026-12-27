import { MoreVertical, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export interface AccionMenu {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  peligro?: boolean;
}

/** Botón de tres puntos con las acciones escritas. Las que no aplican se pasan como `false`. */
export function MenuAcciones({ label, acciones }: { label: string; acciones: (AccionMenu | false)[] }) {
  const visibles = acciones.filter((a): a is AccionMenu => !!a);
  if (visibles.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className="shrink-0">
          <MoreVertical aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {visibles.map(({ label: texto, icon: Icon, onSelect, peligro }) => (
          <DropdownMenuItem key={texto} onSelect={onSelect} className={peligro ? "text-destructive focus:text-destructive" : undefined}>
            <Icon aria-hidden /> {texto}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
