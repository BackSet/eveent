import { useState } from "react";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";
import { textoDuracion } from "@/lib/horarioFijo";

const HABITUALES = [60, 90, 120];

/** Cuánto dura un partido, con lo habitual a un toque. */
export function DuracionPicker({ value, onChange }: { value: number; onChange: (minutos: number) => void }) {
  const [manual, setManual] = useState(false);
  const otra = manual || !HABITUALES.includes(value);
  return (
    <div className="space-y-2">
      <PresetChips
        label="Cuánto dura"
        activeId={otra ? "otra" : String(value)}
        options={[
          ...HABITUALES.map((m) => ({
            id: String(m),
            label: textoDuracion(m),
            onClick: () => {
              setManual(false);
              onChange(m);
            },
          })),
          { id: "otra", label: "Otra", onClick: () => setManual(true) },
        ]}
      />
      {otra && (
        <label className="flex items-center gap-2 text-sm">
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            step={15}
            value={value || ""}
            onChange={(e) => onChange(Math.max(0, parseInt(e.target.value, 10) || 0))}
            className="w-24"
          />
          minutos
        </label>
      )}
    </div>
  );
}
