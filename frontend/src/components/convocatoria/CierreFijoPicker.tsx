import { useState } from "react";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";

const HABITUALES = [1, 3, 24];

/** Cuántas horas antes de cada partido se cierran las confirmaciones; null = cuando empieza. */
export function CierreFijoPicker({ value, onChange }: { value: number | null; onChange: (horas: number | null) => void }) {
  const [manual, setManual] = useState(false);
  const otra = manual || (!!value && !HABITUALES.includes(value));
  const elegir = (horas: number | null) => {
    setManual(false);
    onChange(horas);
  };
  return (
    <>
      <PresetChips
        label="Hasta cuándo se puede confirmar"
        activeId={otra ? "otra" : value ? String(value) : "nunca"}
        options={[
          { id: "nunca", label: "Hasta que empiece", onClick: () => elegir(null) },
          ...HABITUALES.map((h) => ({ id: String(h), label: h === 24 ? "1 día antes" : `${h} h antes`, onClick: () => elegir(h) })),
          { id: "otra", label: "Otro", onClick: () => setManual(true) },
        ]}
      />
      {otra && (
        <label className="flex items-center gap-2 text-sm">
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={168}
            value={value ?? ""}
            onChange={(e) => onChange(Math.min(168, parseInt(e.target.value, 10) || 0) || null)}
            className="w-20"
          />
          horas antes de cada partido
        </label>
      )}
    </>
  );
}
