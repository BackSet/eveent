import { useEffect, useState } from "react";
import api from "@/services/api";
import type { InformacionPartido } from "@/types";
import { CampoTexto } from "@/components/crear/campos";
import { Checkbox } from "@/components/ui/checkbox";
import { FormModal } from "@/components/ui/form-modal";
import { PresetChips } from "@/components/ui/preset-chips";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { AVISOS_HABITUALES } from "@/lib/reglas";

interface AvisoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  convocatoriaId: number;
  onPublicado: (info: InformacionPartido) => void;
}

export function AvisoDialog({ open, onOpenChange, convocatoriaId, onPublicado }: AvisoDialogProps) {
  const toast = useToast();
  const [texto, setTexto] = useState("");
  const [importante, setImportante] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setTexto("");
    setImportante(false);
    setError("");
  }, [open]);

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const { data } = await api.post<InformacionPartido>(`/api/convocatorias/${convocatoriaId}/avisos`, { texto: texto.trim(), importante });
      onPublicado(data);
      onOpenChange(false);
      toast.success("Aviso publicado", "Quienes van lo ven en su inicio.");
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Dar un aviso"
      description="Lo ven quienes van al partido, y tú ves quién lo ha leído."
      onSubmit={publicar}
      submitLabel="Publicar aviso"
      disabled={!texto.trim()}
      loading={guardando}
      error={error}
    >
      <CampoTexto id="aviso-texto" label="Aviso">
        <textarea
          id="aviso-texto"
          rows={4}
          maxLength={500}
          placeholder="El dueño reservó la hora y no puede esperar"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className="w-full rounded-md border border-input bg-card px-3 py-2 text-base placeholder:text-muted-foreground"
        />
      </CampoTexto>
      {!texto && (
        <PresetChips
          label="Avisos habituales"
          options={AVISOS_HABITUALES.map((a) => ({ id: a.label, label: a.label, onClick: () => setTexto(a.texto) }))}
        />
      )}
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <Checkbox checked={importante} onCheckedChange={(v) => setImportante(v === true)} />
        <span className="font-semibold">Es importante</span>
      </label>
    </FormModal>
  );
}
