import { Vote } from "lucide-react";
import { votacionShareText, votacionUrl } from "@/lib/invite";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ShareLinkPanel } from "@/components/convocatoria/ShareLinkPanel";

interface VotacionShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  titulo: string;
  grupoNombre: string;
  intro?: string;
}

/** Enlace + QR para que voten el horario, con o sin cuenta. */
export function VotacionShareDialog({ open, onOpenChange, token, titulo, grupoNombre, intro }: VotacionShareDialogProps) {
  const url = votacionUrl(token);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Vote size={18} aria-hidden className="text-primary" />
            Compartir la votación
          </DialogTitle>
          <DialogDescription>
            {intro ?? "Manda el enlace al chat del grupo para que marquen los horarios que les sirven."}
          </DialogDescription>
        </DialogHeader>
        <ShareLinkPanel
          url={url}
          titulo={titulo}
          shareText={votacionShareText(titulo, url)}
          qrLabel={`Código QR de la votación ${titulo}`}
          downloadName="votacion-horario"
        >
          <ul className="space-y-1.5 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
            <li>• Los miembros de <strong className="text-foreground">«{grupoNombre}»</strong> también la ven en la app.</li>
            <li>• Se puede votar <strong className="text-foreground">sin cuenta</strong>, solo con el nombre.</li>
            <li>• Cada uno marca todos los horarios que le sirven; gana el que más marcas tenga.</li>
          </ul>
        </ShareLinkPanel>
      </DialogContent>
    </Dialog>
  );
}

export default VotacionShareDialog;
