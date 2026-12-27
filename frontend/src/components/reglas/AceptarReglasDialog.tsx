import type { InformacionPartido } from "@/types";
import { AvisosLista } from "@/components/reglas/AvisosLista";
import { ReglasLista } from "@/components/reglas/ReglasLista";
import { FormModal } from "@/components/ui/form-modal";

interface AceptarReglasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  info: InformacionPartido;
  fechaHora?: string;
  onAceptar: () => void;
}

/** Antes de confirmar: lo que hay que saber para ir. */
export function AceptarReglasDialog({ open, onOpenChange, info, fechaHora, onAceptar }: AceptarReglasDialogProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Antes de confirmar"
      description="Al apuntarte aceptas las reglas de este partido."
      submitLabel="Entendido, voy"
      cancelLabel="Volver"
      onSubmit={(e) => {
        e.preventDefault();
        onOpenChange(false);
        onAceptar();
      }}
    >
      <div className="divide-y divide-border">
        {info.avisos.length > 0 && <AvisosLista avisos={info.avisos} />}
        {info.reglas.length > 0 && <ReglasLista reglas={info.reglas} fechaHora={fechaHora} />}
      </div>
    </FormModal>
  );
}
