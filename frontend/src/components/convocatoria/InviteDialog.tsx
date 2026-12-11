import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, MessageCircle, Share2, UserPlus, Users } from "lucide-react";
import api from "@/services/api";
import type { InvitacionLink } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { inviteShareText, inviteUrl, whatsappShareUrl } from "@/lib/invite";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";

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
  const toast = useToast();
  const [link, setLink] = useState<InvitacionLink | null>(null);
  const [qrSvg, setQrSvg] = useState<string>("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError("");
    api
      .post<InvitacionLink>(`/api/convocatorias/${convocatoriaId}/invitaciones`, {})
      .then(async ({ data }) => {
        if (cancelled) return;
        setLink(data);
        const svg = await QRCode.toString(inviteUrl(data.token), {
          type: "svg",
          margin: 1,
          errorCorrectionLevel: "M",
          color: { dark: "#0a0a0a", light: "#ffffff" },
        });
        if (!cancelled) setQrSvg(svg);
      })
      .catch((err) => {
        if (!cancelled) setError(getApiErrorMessage(err) || "No pudimos generar el enlace de invitación.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, convocatoriaId]);

  const url = link ? inviteUrl(link.token) : "";
  const shareText = inviteShareText(titulo, url);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Enlace copiado", "Pégalo en el chat de tu grupo.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No se pudo copiar", "Mantén pulsado el enlace para copiarlo.");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: titulo, text: inviteShareText(titulo, "").trim(), url });
    } catch (err) {
      if ((err as DOMException)?.name !== "AbortError") copyLink();
    }
  }

  async function downloadQr() {
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M" });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `invitacion-${convocatoriaId}.png`;
      a.click();
    } catch {
      toast.error("No se pudo descargar el QR");
    }
  }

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
          <div className="min-w-0 space-y-4">
            <div className="mx-auto w-full max-w-[16rem]">
              {qrSvg ? (
                <div
                  role="img"
                  aria-label={`Código QR de la invitación a ${titulo}`}
                  className="aspect-square overflow-hidden rounded-xl border border-border bg-white p-2 shadow-sm [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <Skeleton className="aspect-square w-full rounded-xl" />
              )}
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2">
              <input
                readOnly
                size={1}
                value={url}
                aria-label="Enlace de invitación"
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 truncate bg-transparent px-1 text-sm text-foreground outline-none"
              />
              <Button type="button" size="sm" variant="secondary" onClick={copyLink} disabled={!link} className="shrink-0">
                {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                {copied ? "Copiado" : "Copiar"}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {canShare && (
                <Button type="button" onClick={share} disabled={!link} className="h-11 sm:h-9">
                  <Share2 size={16} aria-hidden /> Compartir
                </Button>
              )}
              <Button asChild variant="outline" className="h-11 sm:h-9">
                <a
                  href={link ? whatsappShareUrl(shareText) : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!link}
                >
                  <MessageCircle size={16} aria-hidden /> WhatsApp
                </a>
              </Button>
              <Button type="button" variant="outline" onClick={downloadQr} disabled={!link} className="h-11 sm:h-9">
                <Download size={16} aria-hidden /> QR
              </Button>
            </div>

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
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default InviteDialog;
