import { useEffect, useRef, useState } from "react";
import { logError } from "@/lib/utils";

/** Tipado mínimo de Google Identity Services (https://accounts.google.com/gsi/client). */
interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: "popup" | "redirect";
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_button?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      logo_alignment?: "left" | "center";
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();

const GSI_SRC = "https://accounts.google.com/gsi/client";
let gsiLoader: Promise<void> | null = null;

function loadGoogleIdentityServices(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiLoader) return gsiLoader;
  gsiLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoader = null;
      reject(new Error("No se pudo cargar Google Identity Services"));
    };
    document.head.appendChild(script);
  });
  return gsiLoader;
}

function isDarkMode() {
  return document.documentElement.classList.contains("dark");
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with";
  disabled?: boolean;
}

/**
 * Botón oficial "Continuar con Google". Se adapta al ancho del contenedor y al tema.
 * No renderiza nada si VITE_GOOGLE_CLIENT_ID no está configurado.
 */
export function GoogleSignInButton({ onCredential, text = "continue_with", disabled }: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  callbackRef.current = onCredential;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    let observer: MutationObserver | null = null;

    const render = () => {
      const el = containerRef.current;
      const gsi = window.google?.accounts?.id;
      if (!el || !gsi) return;
      el.innerHTML = "";
      gsi.renderButton(el, {
        type: "standard",
        theme: isDarkMode() ? "filled_black" : "outline",
        size: "large",
        text,
        shape: "rectangular",
        logo_alignment: "left",
        // GIS acepta 200–400px.
        width: Math.max(200, Math.min(400, Math.floor(el.getBoundingClientRect().width))),
        locale: "es",
      });
    };

    loadGoogleIdentityServices()
      .then(() => {
        if (cancelled) return;
        window.google!.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (res) => callbackRef.current(res.credential),
          ux_mode: "popup",
          cancel_on_tap_outside: true,
          use_fedcm_for_button: true,
        });
        render();
        setStatus("ready");
        // Volver a pintar al cambiar entre tema claro y oscuro.
        observer = new MutationObserver(render);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      })
      .catch((err) => {
        if (cancelled) return;
        logError("Google Sign-In", err);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [text]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div className="w-full">
      <div
        ref={containerRef}
        className={`flex min-h-11 w-full justify-center ${disabled ? "pointer-events-none opacity-60" : ""}`}
        aria-busy={status === "loading"}
      />
      {status === "loading" && (
        <div className="-mt-11 h-11 w-full animate-pulse rounded-md border border-border bg-muted/40" aria-hidden />
      )}
      {status === "error" && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          No se pudo cargar el acceso con Google. Revisa tu conexión o usa tu correo.
        </p>
      )}
    </div>
  );
}
