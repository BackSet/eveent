import { useEffect, useState } from "react";
import { UserPlus, Users } from "lucide-react";
import api from "@/services/api";
import type { InvitacionLink } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { inviteShareText, inviteUrl } from "@/lib/invite";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ShareLinkPanel } from "@/components/convocatoria/ShareLinkPanel";

interface InviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  convocatoriaId: number;
  titulo: string;
  /** Texto opcional sobre la convocatoria recién creada (p. ej. tras un partido rápido). */
  intro?: string;
}

/**
 * Enlace + QR de invitación. Quien lo abra puede apuntarse sin cuenta (nombre y teléfono)
 * o crear una cuenta y unirse al grupo. El QR se genera en el navegador.
 */
export function InviteDialog({ open, onOpenChange, convocatoriaId, titulo, intro }: InviteDialogProps) {
  const [link, setLink] = useState<InvitacionLink | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError("");
    api
      .post<InvitacionLink>(`/api/convocatorias/${convocatoriaId}/invitaciones`, {})
      .then(({ data }) => {
        if (!cancelled) setLink(data);
      })
      .catch((err) => {
        if (!cancelled) setError(getApiErrorMessage(err) || "No pudimos generar el enlace de invitación.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, convocatoriaId]);

  const url = link ? inviteUrl(link.token) : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus size={18} aria-hidden className="text-primary" />
            Invitar al partido
          </DialogTitle>
          <DialogDescription>
            {intro ?? "Comparte el enlace o deja que escaneen el QR. No necesitan cuenta para apuntarse."}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : (
          <ShareLinkPanel
            url={url}
            titulo={titulo}
            shareText={inviteShareText(titulo, url)}
            qrLabel={`Código QR de la invitación a ${titulo}`}
            downloadName={`invitacion-${convocatoriaId}`}
          >
            {link && (
              <ul className="space-y-1.5 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                {link.permiteSinRegistro ? (
                  <li>• Pueden apuntarse <strong className="text-foreground">sin cuenta</strong> con su nombre y teléfono.</li>
                ) : (
                  <li>• Este partido se juega por grupos: necesitarán crear una cuenta.</li>
                )}
                {link.grupoNombre && (
                  <li className="flex gap-1">
                    <Users size={12} aria-hidden className="mt-0.5 shrink-0" />
                    <span>
                      Si se registran,{" "}
                      {link.unionDirecta ? (
                        <>entran directamente al grupo <strong className="text-foreground">«{link.grupoNombre}»</strong>.</>
                      ) : (
                        <>se enviará una solicitud para unirse a <strong className="text-foreground">«{link.grupoNombre}»</strong> que aprobará el organizador.</>
                      )}
                    </span>
                  </li>
                )}
                <li>• El enlace deja de funcionar cuando empieza el partido.</li>
              </ul>
            )}
          </ShareLinkPanel>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default InviteDialog;
