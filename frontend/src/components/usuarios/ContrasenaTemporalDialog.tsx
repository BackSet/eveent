import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

export interface ContrasenaTemporal {
  nombre: string;
  contrasena: string;
}

/** Muestra la contraseña una sola vez. No se cierra al tocar fuera, para no perderla sin querer. */
export function ContrasenaTemporalDialog({ datos, onClose }: { datos: ContrasenaTemporal | null; onClose: () => void }) {
  const toast = useToast();
  const [copiada, setCopiada] = useState(false);

  useEffect(() => setCopiada(false), [datos]);

  const copiar = async () => {
    if (!datos) return;
    try {
      await navigator.clipboard.writeText(datos.contrasena);
      setCopiada(true);
    } catch {
      toast.error("No se pudo copiar", "Selecciona la contraseña y cópiala a mano.");
    }
  };

  return (
    <Dialog open={!!datos} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Contraseña de {datos?.nombre}</DialogTitle>
          <DialogDescription>Pásasela ahora: no se vuelve a mostrar.</DialogDescription>
        </DialogHeader>
        <p className="select-all rounded-md border border-border bg-muted px-4 py-3 text-center font-mono text-xl">
          {datos?.contrasena}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Listo
          </Button>
          <Button onClick={copiar}>
            {copiada ? <Check aria-hidden /> : <Copy aria-hidden />} {copiada ? "Copiada" : "Copiar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
