import { useState, useEffect } from "react";

export type Theme = "light" | "dark" | "system";

/** Aplica la clase de tema y ajusta la barra del sistema (theme-color) en móviles y apps instaladas. */
function applyResolvedTheme(resolved: "light" | "dark") {
  const root = window.document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) return;
  const bg = getComputedStyle(root).getPropertyValue("--background").trim();
  meta.content = bg ? `hsl(${bg})` : resolved === "dark" ? "#09090b" : "#fafaf9";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme") as Theme;
      return stored || "system";
    }
    return "system";
  });

  useEffect(() => {
    if (theme === "system") {
      applyResolvedTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    } else {
      applyResolvedTheme(theme);
    }

    localStorage.setItem("theme", theme);
  }, [theme]);

  // Listen to system theme changes in real time if theme is set to 'system'
  useEffect(() => {
    if (theme !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => applyResolvedTheme(mediaQuery.matches ? "dark" : "light");

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  return { theme, setTheme };
}