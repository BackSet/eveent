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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Compartir la votación</DialogTitle>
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
          <p className="text-sm text-muted-foreground">
            Se vota sin cuenta, solo con el nombre. El grupo {grupoNombre} también la ve en la app.
          </p>
        </ShareLinkPanel>
      </DialogContent>
    </Dialog>
  );
}

export default VotacionShareDialog;
