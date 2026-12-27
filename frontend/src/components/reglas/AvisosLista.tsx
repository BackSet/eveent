import { Megaphone, Trash2 } from "lucide-react";
import type { Aviso } from "@/types";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/formatDate";
import { cn } from "@/lib/utils";

/** Avisos de quien organiza, del más reciente al más antiguo. */
export function AvisosLista({ avisos, onEliminar }: { avisos: Aviso[]; onEliminar?: (aviso: Aviso) => void }) {
  return (
    <ul className="space-y-2" aria-label="Avisos">
      {avisos.map((a) => (
        <li key={a.id} className={cn("callout", a.importante ? "tone-warning" : "tone-info")}>
          <Megaphone size={20} className="callout-icon" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="whitespace-pre-line break-words text-base font-semibold">{a.texto}</p>
            <p className="mt-0.5 text-muted-foreground">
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
