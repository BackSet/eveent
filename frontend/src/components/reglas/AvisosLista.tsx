import { Megaphone, Trash2 } from "lucide-react";
import type { Aviso } from "@/types";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/formatDate";
import { cn } from "@/lib/utils";

/** Avisos de quien organiza, del más reciente al más antiguo. */
export function AvisosLista({ avisos, onEliminar }: { avisos: Aviso[]; onEliminar?: (aviso: Aviso) => void }) {
  return (
    <ul className="divide-y divide-border" aria-label="Avisos">
      {avisos.map((a) => (
        <li key={a.id} className="flex items-start gap-3 py-3">
          <Megaphone size={20} className={cn("mt-px shrink-0", a.importante ? "text-warning" : "text-muted-foreground")} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="whitespace-pre-line break-words font-semibold">{a.texto}</p>
            <p className="text-sm text-muted-foreground">
              {[a.automatico ? "Aviso automático" : a.autorNombre, formatDateTime(a.fecha)].filter(Boolean).join(". ")}
            </p>
          </div>
          {onEliminar && (
            <Button type="button" variant="ghost" size="icon" className="-my-1 -mr-2" aria-label={`Eliminar el aviso: ${a.texto}`} onClick={() => onEliminar(a)}>
              <Trash2 aria-hidden />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
