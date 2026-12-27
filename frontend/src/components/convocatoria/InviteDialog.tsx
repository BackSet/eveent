import { useEffect, useState } from "react";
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
  /** Texto opcional sobre el partido recién creado (p. ej. tras un partido rápido). */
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invitar al partido</DialogTitle>
          <DialogDescription>
            {intro ?? "Comparte el enlace o enseña el QR."}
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
              <p className="text-sm text-muted-foreground">
                {link.permiteSinRegistro
                  ? "Pueden apuntarse sin cuenta, con su nombre y teléfono."
                  : "Como se juega por grupos, necesitan crear una cuenta."}
                {link.grupoNombre &&
                  (link.unionDirecta
                    ? ` Quien se registre entra al grupo ${link.grupoNombre}.`
                    : ` Quien se registre podrá pedir entrar al grupo ${link.grupoNombre}.`)}{" "}
                El enlace funciona hasta que empiece el partido.
              </p>
            )}
          </ShareLinkPanel>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default InviteDialog;
