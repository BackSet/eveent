import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme, type Theme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Automático", icon: Laptop },
];

export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <div role="group" aria-label="Tema" className={cn("grid grid-cols-3 gap-1 rounded-md bg-muted p-1", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          onClick={() => setTheme(value)}
          aria-pressed={theme === value}
          aria-label={`Tema ${label.toLowerCase()}`}
          title={label}
          className={cn(
            "grid min-h-8 place-items-center rounded-sm pointer-coarse:min-h-11",
            theme === value ? "bg-card text-primary-text" : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Icon size={18} aria-hidden />
        </button>
      ))}
    </div>
  );
}
