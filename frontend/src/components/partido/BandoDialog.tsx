import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import api from "@/services/api";
import type { BandoConvocatoria } from "@/types";
import { FormModal } from "@/components/ui/form-modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PresetChips } from "@/components/ui/preset-chips";
import { useToast } from "@/components/ui/toast";
import { COLOR_NOMBRES, TEAM_COLORS, getApiErrorMessage, getTeamColorHex } from "@/lib/constants";

interface BandoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  convocatoriaId: number;
  /** Si viene, se edita; si no, se crea. */
  bando: BandoConvocatoria | null;
  /** Los que ya hay: el nuevo toma el siguiente nombre y color libres. */
  existentes: BandoConvocatoria[];
  onGuardado: () => void;
}

const SUGERENCIAS = [
  { nombre: "Equipo A", color: "#3b82f6" },
  { nombre: "Equipo B", color: "#ef4444" },
  { nombre: "Local", color: "#22c55e" },
  { nombre: "Visitante", color: "#f97316" },
];

/** Nombre y color de peto de un equipo. */
export function BandoDialog({ open, onOpenChange, convocatoriaId, bando, existentes, onGuardado }: BandoDialogProps) {
  const toast = useToast();
  const [form, setForm] = useState({ nombre: "", color: "" });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const libre = SUGERENCIAS.find((s) => !existentes.some((b) => b.nombre === s.nombre || (b.color && getTeamColorHex(b.color) === s.color)));
    setForm(bando ? { nombre: bando.nombre, color: bando.color ? getTeamColorHex(bando.color) : "" } : (libre ?? { nombre: "", color: "" }));
    setError("");
  }, [open, bando]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    try {
      if (bando) await api.put(`/api/bandos/${bando.id}`, form);
      else await api.post(`/api/convocatorias/${convocatoriaId}/bandos`, form);
      toast.success(bando ? "Equipo actualizado" : "Equipo creado", form.nombre);
      onOpenChange(false);
      onGuardado();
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
      title={bando ? "Editar equipo" : "Nuevo equipo"}
      onSubmit={guardar}
      submitLabel={bando ? "Guardar" : "Crear equipo"}
      disabled={!form.nombre.trim()}
      loading={guardando}
      error={error}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="equipo-nombre">Nombre</Label>
        <Input
          id="equipo-nombre"
          value={form.nombre}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          placeholder="Los de naranja"
          required
        />
        {!bando && (
          <PresetChips
            label="Nombres sugeridos"
            activeId={form.nombre}
            options={SUGERENCIAS.map((s) => ({ id: s.nombre, label: s.nombre, onClick: () => setForm(s) }))}
          />
        )}
      </div>
      <div className="grid gap-1.5">
        <Label>Color del peto</Label>
        <div role="group" aria-label="Color del peto" className="flex flex-wrap gap-1">
          {TEAM_COLORS.map((color) => {
            const elegido = form.color.toLowerCase() === color;
            return (
              <button
                key={color}
                type="button"
                aria-label={COLOR_NOMBRES[color]}
                aria-pressed={elegido}
                onClick={() => setForm({ ...form, color })}
                className="grid size-11 place-items-center rounded-full"
              >
                <span
                  className={`grid size-8 place-items-center rounded-full text-tinta ${elegido ? "ring-2 ring-foreground ring-offset-2 ring-offset-popover" : ""}`}
                  style={{ backgroundColor: color }}
                >
                  {elegido && <Check size={18} strokeWidth={3} aria-hidden />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </FormModal>
  );
}
