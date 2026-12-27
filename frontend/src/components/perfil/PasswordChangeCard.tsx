import { useState } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import { validatePassword, validatePasswordMatch } from "@/lib/formValidation";
import { useToast } from "@/components/ui/toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { PasswordInput } from "@/components/ui/password-input";
import { useAuth } from "@/hooks/useAuth";
import { ProfileSectionCard } from "@/components/perfil/ProfileSectionCard";

/**
 * Tarjeta de cambio de contraseña. Gestiona su propio estado (formulario, errores,
 * guardado) ya que es independiente del resto del perfil: sólo llama a
 * POST /api/usuarios/me/password.
 */
export function PasswordChangeCard({ className }: { className?: string }) {
  const toast = useToast();
  const { user, updateUser } = useAuth();
  // Cuentas creadas con Google no tienen contraseña: pueden crear una sin la actual.
  const hasPassword = user?.tienePassword !== false;
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const passErr = validatePassword(passwordForm.newPassword);
    const matchErr = validatePasswordMatch(passwordForm.newPassword, passwordForm.confirmPassword);
    if (hasPassword && !passwordForm.currentPassword) {
      setPasswordError("Escribe tu contraseña actual.");
      return;
    }
    if (passErr || matchErr) {
      setPasswordError(passErr || matchErr || "");
      return;
    }
    setSavingPassword(true);
    setPasswordError("");
    try {
      await api.post("/api/usuarios/me/password", {
        currentPassword: hasPassword ? passwordForm.currentPassword : undefined,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setAbierto(false);
      if (!hasPassword) updateUser({ tienePassword: true });
      toast.success(hasPassword ? "Contraseña cambiada" : "Contraseña creada");
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al cambiar la contraseña";
      setPasswordError(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  if (!abierto) {
    return (
      <ProfileSectionCard title="Contraseña" className={className} description={hasPassword ? undefined : "Entras con Google."}>
        <Button variant="outline" onClick={() => setAbierto(true)}>
          {hasPassword ? "Cambiar contraseña" : "Crear contraseña"}
        </Button>
      </ProfileSectionCard>
    );
  }

  return (
    <ProfileSectionCard
      title="Contraseña"
      className={className}
      description={hasPassword ? undefined : "Entras con Google. Crea una contraseña si también quieres entrar con tu correo."}
    >
      {passwordError && (
        <Alert variant="destructive">
          <AlertDescription>{passwordError}</AlertDescription>
        </Alert>
      )}
      <form onSubmit={handleSubmitPassword} className="space-y-4">
        {hasPassword && (
          <div className="space-y-1.5">
          <Label htmlFor="currentPassword">
            Contraseña actual
          </Label>
          <PasswordInput
            id="currentPassword"
            autoFocus
            value={passwordForm.currentPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
            autoComplete="current-password"
            required
          />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="newPassword">
            Nueva contraseña
          </Label>
          <PasswordInput
            id="newPassword"
            value={passwordForm.newPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
            autoComplete="new-password"
            minLength={6}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">
            Repite la nueva
          </Label>
          <PasswordInput
            id="confirmPassword"
            value={passwordForm.confirmPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
            autoComplete="new-password"
            required
          />
        </div>
        <Button type="submit" variant="outline" disabled={savingPassword}>
          {savingPassword && <Spinner size="sm" />} {hasPassword ? "Cambiar contraseña" : "Crear contraseña"}
        </Button>
      </form>
    </ProfileSectionCard>
  );
}
