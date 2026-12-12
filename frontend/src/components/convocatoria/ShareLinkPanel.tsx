import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, MessageCircle, Share2 } from "lucide-react";
import { whatsappShareUrl } from "@/lib/invite";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

interface ShareLinkPanelProps {
  /** Enlace a compartir; vacío mientras se genera. */
  url: string;
  titulo: string;
  /** Texto del mensaje (WhatsApp / compartir) con el enlace incluido. */
  shareText: string;
  qrLabel: string;
  downloadName: string;
  children?: ReactNode;
}

/** QR + enlace con copiar, compartir, WhatsApp y descarga del QR. */
export function ShareLinkPanel({ url, titulo, shareText, qrLabel, downloadName, children }: ShareLinkPanelProps) {
  const toast = useToast();
  const [qrSvg, setQrSvg] = useState("");
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toString(url, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0a0a0a", light: "#ffffff" },
    }).then((svg) => {
      if (!cancelled) setQrSvg(svg);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);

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
      await navigator.share({ title: titulo, text: shareText.replace(url, "").trim(), url });
    } catch (err) {
      if ((err as DOMException)?.name !== "AbortError") copyLink();
    }
  }

  async function downloadQr() {
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M" });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${downloadName}.png`;
      a.click();
    } catch {
      toast.error("No se pudo descargar el QR");
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="mx-auto w-full max-w-[16rem]">
        {qrSvg && url ? (
          <div
            role="img"
            aria-label={qrLabel}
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
          aria-label="Enlace"
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 truncate bg-transparent px-1 text-sm text-foreground outline-none"
        />
        <Button type="button" size="sm" variant="secondary" onClick={copyLink} disabled={!url} className="shrink-0">
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {canShare && (
          <Button type="button" onClick={share} disabled={!url} className="h-11 sm:h-9">
            <Share2 size={16} aria-hidden /> Compartir
          </Button>
        )}
        <Button asChild variant="outline" className="h-11 sm:h-9">
          <a href={url ? whatsappShareUrl(shareText) : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!url}>
            <MessageCircle size={16} aria-hidden /> WhatsApp
          </a>
        </Button>
        <Button type="button" variant="outline" onClick={downloadQr} disabled={!url} className="h-11 sm:h-9">
          <Download size={16} aria-hidden /> QR
        </Button>
      </div>

      {children}
    </div>
  );
}

export default ShareLinkPanel;
