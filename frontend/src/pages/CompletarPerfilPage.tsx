import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { LogOut, ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getApiErrorMessage } from "@/lib/constants";
import { validateDorsal } from "@/lib/formValidation";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { SeoHead } from "@/components/SeoHead";
import { AuthShell } from "@/components/auth/AuthShell";
import { PlayerProfileFields, type SelectedPosition } from "@/components/auth/PlayerProfileFields";
import { takePendingInvite } from "@/lib/invite";

/** Último paso de las cuentas creadas con Google: usuario, dorsal y posiciones. */
export default function CompletarPerfilPage() {
  const { user, isAuthenticated, completeProfile, logout, isLoading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [username, setUsername] = useState(() => suggestUsername(user?.email));
  const [numeroCamiseta, setNumeroCamiseta] = useState("");
  const [selectedPositions, setSelectedPositions] = useState<SelectedPosition[]>([]);
  const [errors, setErrors] = useState<{ username?: string | null; numeroCamiseta?: string | null }>({});
  const [formError, setFormError] = useState("");

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.perfilCompleto !== false) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const next = {
      username: username.trim().length >= 2 ? null : "Elige un nombre de usuario (mínimo 2 caracteres).",
      numeroCamiseta: numeroCamiseta.trim() ? validateDorsal(numeroCamiseta) : "Elige un dorsal entre 1 y 99.",
    };
    setErrors(next);
    if (next.username) return document.getElementById("profile-username")?.focus();
    if (next.numeroCamiseta) return document.getElementById("profile-dorsal")?.focus();

    try {
      await completeProfile({
        username: username.trim(),
        numeroCamiseta: parseInt(numeroCamiseta, 10),
        posicionIds: selectedPositions.map((p) => p.id),
      });
      toast.success("¡Perfil listo!", "Ya puedes confirmar asistencia a convocatorias.");
      navigate(takePendingInvite() ?? "/dashboard", { replace: true });
    } catch (err) {
      setFormError(getApiErrorMessage(err) || "No pudimos guardar tu perfil.");
    }
  }

  return (
    <AuthShell>
      <SeoHead title="Completa tu perfil" noindex canonicalPath="/completar-perfil" />
      <div className="space-y-6">
        <header className="space-y-1.5 text-center lg:text-left">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Hola, {user?.nombre?.split(" ")[0] ?? "jugador"} 👋
          </h1>
          <p className="text-sm text-muted-foreground">
            Un último paso: elige cómo te verán tus compañeros en las convocatorias.
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <PlayerProfileFields
            username={username}
            onUsernameChange={setUsername}
            numeroCamiseta={numeroCamiseta}
            onNumeroCamisetaChange={setNumeroCamiseta}
            selectedPositions={selectedPositions}
            onSelectedPositionsChange={setSelectedPositions}
            errors={errors}
          />

          {formError && (
            <div role="alert" className="flex gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
              <span>{formError}</span>
            </div>
          )}

          <Button type="submit" disabled={isLoading} className="h-11 w-full gap-2 text-sm font-semibold">
            {isLoading && <Spinner size="sm" />}
            Guardar y entrar
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          ¿No eres tú?{" "}
          <button
            type="button"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
            className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-4 hover:underline"
          >
            <LogOut size={14} aria-hidden /> Usar otra cuenta
          </button>
        </p>
      </div>
    </AuthShell>
  );
}

function suggestUsername(email?: string) {
  if (!email) return "";
  return email.split("@")[0].replace(/[^A-Za-z0-9._-]/g, "").slice(0, 50);
}
