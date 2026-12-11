import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Lock, Mail, Megaphone, ShieldAlert, User, Volleyball } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { getApiErrorMessage } from "@/lib/constants";
import { validateDorsal, validateEmail, validatePassword } from "@/lib/formValidation";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { SeoHead } from "@/components/SeoHead";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleSignInButton, GOOGLE_CLIENT_ID } from "@/components/auth/GoogleSignInButton";
import { PlayerProfileFields, type SelectedPosition } from "@/components/auth/PlayerProfileFields";
import { cn } from "@/lib/utils";
import { takePendingInvite } from "@/lib/invite";

type Mode = "login" | "register";
type FieldErrors = Partial<Record<"nombre" | "email" | "password" | "username" | "numeroCamiseta", string | null>>;

const labelClass = "text-sm font-medium text-foreground";
const iconClass = "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground";

export default function Login() {
  const location = useLocation();
  const navState = location.state as {
    from?: string;
    sessionExpired?: boolean;
    mode?: Mode;
    invite?: { titulo: string; grupoNombre?: string | null; unionDirecta?: boolean };
  } | null;
  const [mode, setMode] = useState<Mode>(navState?.mode === "register" ? "register" : "login");
  const [step, setStep] = useState<1 | 2>(1);
  const [registerAsOrganizador, setRegisterAsOrganizador] = useState(false);

  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [numeroCamiseta, setNumeroCamiseta] = useState("");
  const [selectedPositions, setSelectedPositions] = useState<SelectedPosition[]>([]);

  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [googleLoading, setGoogleLoading] = useState(false);

  const { login, loginWithGoogle, register, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const from = navState?.from;
  const invite = navState?.invite;
  const sessionExpired = !!navState?.sessionExpired;
  const isRegister = mode === "register";

  useEffect(() => {
    if (!isAuthenticated) return;
    const pendingInvite = takePendingInvite();
    navigate(pendingInvite ?? (from && from !== "/login" ? from : "/dashboard"), { replace: true });
  }, [isAuthenticated, navigate, from]);

  // Mueve el foco al título al cambiar de modo o de paso (lectores de pantalla y teclado).
  useEffect(() => {
    headingRef.current?.focus();
  }, [mode, step]);

  const resetMessages = () => {
    setFormError("");
    setFieldErrors({});
  };

  const switchMode = (next: Mode, asOrganizer = false) => {
    setMode(next);
    setStep(1);
    setRegisterAsOrganizador(asOrganizer);
    resetMessages();
  };

  const focusFirstError = (errors: FieldErrors) => {
    const order: [keyof FieldErrors, string][] = [
      ["nombre", "register-nombre"],
      ["email", "login-email"],
      ["password", "login-password"],
      ["username", "profile-username"],
      ["numeroCamiseta", "profile-dorsal"],
    ];
    const first = order.find(([key]) => errors[key]);
    if (first) document.getElementById(first[1])?.focus();
  };

  const showFieldErrors = (errors: FieldErrors) => {
    const hasErrors = Object.values(errors).some(Boolean);
    setFieldErrors(errors);
    if (hasErrors) focusFirstError(errors);
    return hasErrors;
  };

  async function handleGoogleCredential(credential: string) {
    resetMessages();
    setGoogleLoading(true);
    try {
      const user = await loginWithGoogle(credential);
      if (user.perfilCompleto === false) {
        toast.success("¡Cuenta creada con Google!", "Elige tu usuario y dorsal para terminar.");
      } else {
        toast.success("Sesión iniciada", `Hola de nuevo, ${user.nombre.split(" ")[0]}.`);
      }
    } catch (err) {
      const msg = getApiErrorMessage(err) || "No pudimos iniciar sesión con Google.";
      setFormError(msg);
      toast.error("No se pudo continuar con Google", msg);
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    resetMessages();

    try {
      if (!isRegister) {
        if (showFieldErrors({
          email: email.trim() ? null : "Ingresa tu correo o usuario.",
          password: password ? null : "Ingresa tu contraseña.",
        })) return;
        await login(email, password);
        toast.success("Sesión iniciada", "Bienvenido de vuelta.");
        return;
      }

      if (step === 1) {
        if (showFieldErrors({
          nombre: nombre.trim().length >= 2 ? null : "Escribe tu nombre (mínimo 2 caracteres).",
          email: validateEmail(email),
          password: validatePassword(password),
        })) return;
        setStep(2);
        return;
      }

      const dorsalErr = numeroCamiseta.trim()
        ? validateDorsal(numeroCamiseta)
        : registerAsOrganizador ? null : "Elige un dorsal entre 1 y 99.";
      if (showFieldErrors({
        username: username.trim().length >= 2 ? null : "Elige un nombre de usuario (mínimo 2 caracteres).",
        numeroCamiseta: dorsalErr,
      })) return;

      const dorsal = numeroCamiseta.trim() ? parseInt(numeroCamiseta, 10) : 1;
      await register(
        nombre,
        email,
        password,
        username,
        dorsal,
        registerAsOrganizador ? [] : selectedPositions.map((p) => p.id),
        registerAsOrganizador
      );
      toast.success(
        "¡Cuenta creada!",
        registerAsOrganizador
          ? `Bienvenido, ${nombre.split(" ")[0]}. Ya puedes crear convocatorias y grupos.`
          : `Bienvenido a Event, ${nombre.split(" ")[0]}.`
      );
    } catch (err: unknown) {
      const msg =
        getApiErrorMessage(err) ||
        (isRegister ? "No pudimos crear tu cuenta." : "Correo/usuario o contraseña incorrectos.");
      setFormError(msg);
    }
  }

  const handleBackToStep1 = async () => {
    const hasStep2Data = username.trim() || numeroCamiseta.trim() || selectedPositions.length > 0;
    if (hasStep2Data) {
      const ok = await confirm({
        title: "Volver al paso anterior",
        description: "Conservaremos lo que escribiste, pero podrás revisar tus datos de acceso. ¿Continuar?",
        confirmLabel: "Volver",
        variant: "warning",
      });
      if (!ok) return;
    }
    setStep(1);
    resetMessages();
  };

  const busy = isLoading || googleLoading;
  const title = !isRegister ? "Inicia sesión" : step === 1 ? "Crea tu cuenta" : registerAsOrganizador ? "Tu cuenta de organizador" : "Tu ficha de jugador";
  const subtitle = !isRegister
    ? "Accede para ver tus convocatorias y confirmar asistencia."
    : step === 1
      ? "Paso 1 de 2 · Datos de acceso"
      : "Paso 2 de 2 · Cómo te verán en los partidos";
  const submitLabel = !isRegister ? "Iniciar sesión" : step === 1 ? "Continuar" : "Crear cuenta";

  return (
    <AuthShell>
      <SeoHead title={isRegister ? "Crear cuenta" : "Iniciar sesión"} canonicalPath="/login" />

      <div className="space-y-6">
        <header className="space-y-1.5 text-center lg:text-left">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-foreground outline-none"
          >
            {title}
          </h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
          {isRegister && (
            <div className="flex justify-center gap-1.5 pt-2 lg:justify-start" aria-hidden>
              <span className={cn("h-1.5 w-10 rounded-full transition-colors", "bg-primary")} />
              <span className={cn("h-1.5 w-10 rounded-full transition-colors", step === 2 ? "bg-primary" : "bg-muted")} />
            </div>
          )}
        </header>

            {invite && !formError && (
              <div role="status" className="flex gap-2.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-foreground">
                <Megaphone size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                <span>
                  {isRegister ? "Crea tu cuenta" : "Inicia sesión"} y vuelves a <strong>«{invite.titulo}»</strong> para confirmar.
                  {invite.grupoNombre && (
                    <span className="block text-muted-foreground">
                      {invite.unionDirecta
                        ? `Te unirás al grupo «${invite.grupoNombre}» para sus próximas convocatorias.`
                        : `Podrás pedir unirte al grupo «${invite.grupoNombre}».`}
                    </span>
                  )}
                </span>
              </div>
            )}

        <div className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
          {step === 1 && GOOGLE_CLIENT_ID && (
            <>
              <GoogleSignInButton
                onCredential={handleGoogleCredential}
                text={isRegister ? "signup_with" : "continue_with"}
                disabled={busy}
              />
              {googleLoading && (
                <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
                  <Spinner size="sm" /> Verificando tu cuenta de Google…
                </p>
              )}
              <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                o con tu correo
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {isRegister && step === 1 && (
              <fieldset className="space-y-2">
                <legend className={labelClass}>Tipo de cuenta</legend>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: false, label: "Jugador", icon: Volleyball, text: "Confirmo asistencia" },
                    { id: true, label: "Organizador", icon: Megaphone, text: "Creo convocatorias" },
                  ].map((opt) => {
                    const active = registerAsOrganizador === opt.id;
                    const Icon = opt.icon;
                    return (
                      <label
                        key={opt.label}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                          active ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/60"
                        )}
                      >
                        <input
                          type="radio"
                          name="account-type"
                          className="sr-only"
                          checked={active}
                          onChange={() => {
                            setRegisterAsOrganizador(opt.id);
                            if (opt.id) setSelectedPositions([]);
                          }}
                        />
                        <Icon size={18} className={active ? "text-primary" : "text-muted-foreground"} aria-hidden />
                        <span>
                          <span className="block text-sm font-semibold text-foreground">{opt.label}</span>
                          <span className="block text-xs text-muted-foreground">{opt.text}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {step === 1 && (
              <>
                {isRegister && (
                  <div className="space-y-1.5">
                    <label htmlFor="register-nombre" className={labelClass}>Nombre completo</label>
                    <div className="relative">
                      <User size={16} className={iconClass} aria-hidden />
                      <Input
                        id="register-nombre"
                        name="name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        required
                        maxLength={100}
                        aria-invalid={fieldErrors.nombre ? true : undefined}
                        aria-describedby={fieldErrors.nombre ? "register-nombre-error" : undefined}
                        className="pl-9"
                        placeholder="Ana Pérez"
                      />
                    </div>
                    {fieldErrors.nombre && <FieldMessage id="register-nombre-error" message={fieldErrors.nombre} />}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="login-email" className={labelClass}>
                    {isRegister ? "Correo electrónico" : "Correo o usuario"}
                  </label>
                  <div className="relative">
                    {isRegister ? <Mail size={16} className={iconClass} aria-hidden /> : <User size={16} className={iconClass} aria-hidden />}
                    <Input
                      id="login-email"
                      name={isRegister ? "email" : "username"}
                      type={isRegister ? "email" : "text"}
                      inputMode="email"
                      autoComplete={isRegister ? "email" : "username"}
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      maxLength={150}
                      aria-invalid={fieldErrors.email ? true : undefined}
                      aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                      className="pl-9"
                      placeholder={isRegister ? "tu@correo.com" : "tu@correo.com o tu_usuario"}
                    />
                  </div>
                  {fieldErrors.email && <FieldMessage id="login-email-error" message={fieldErrors.email} />}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className={labelClass}>Contraseña</label>
                  <PasswordInput
                    id="login-password"
                    name="password"
                    leftIcon={<Lock size={16} />}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    enterKeyHint={isRegister ? "next" : "done"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={isRegister ? 6 : undefined}
                    maxLength={100}
                    aria-invalid={fieldErrors.password ? true : undefined}
                    aria-describedby={[isRegister ? "login-password-hint" : "", fieldErrors.password ? "login-password-error" : ""].filter(Boolean).join(" ") || undefined}
                    placeholder={isRegister ? "Mínimo 6 caracteres" : "Tu contraseña"}
                  />
                  {isRegister && !fieldErrors.password && (
                    <p id="login-password-hint" className="text-xs text-muted-foreground">Usa al menos 6 caracteres.</p>
                  )}
                  {fieldErrors.password && <FieldMessage id="login-password-error" message={fieldErrors.password} />}
                </div>
              </>
            )}

            {isRegister && step === 2 && (
              <div className="animate-fadeIn space-y-4">
                {registerAsOrganizador && (
                  <p className="flex gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground">
                    <Megaphone size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                    Como organizador podrás publicar convocatorias, gestionar grupos y coordinar asistencias.
                  </p>
                )}
                <PlayerProfileFields
                  username={username}
                  onUsernameChange={setUsername}
                  numeroCamiseta={numeroCamiseta}
                  onNumeroCamisetaChange={setNumeroCamiseta}
                  selectedPositions={selectedPositions}
                  onSelectedPositionsChange={setSelectedPositions}
                  organizer={registerAsOrganizador}
                  errors={{ username: fieldErrors.username, numeroCamiseta: fieldErrors.numeroCamiseta }}
                />
              </div>
            )}

            {sessionExpired && !formError && !isRegister && (
              <div role="status" className="flex gap-2.5 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
                <ShieldAlert size={18} className="mt-0.5 shrink-0 text-warning" aria-hidden />
                <span>Tu sesión expiró. Vuelve a iniciar sesión para continuar donde estabas.</span>
              </div>
            )}

            {formError && (
              <div role="alert" className="flex gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              {isRegister && step === 2 && (
                <Button type="button" variant="outline" onClick={handleBackToStep1} className="h-11 gap-1.5 px-4">
                  <ArrowLeft size={16} aria-hidden />
                  Atrás
                </Button>
              )}
              <Button type="submit" disabled={busy} className="h-11 flex-1 gap-2 text-sm font-semibold">
                {isLoading && <Spinner size="sm" />}
                {submitLabel}
                {!isLoading && step === 1 && <ArrowRight size={16} aria-hidden />}
              </Button>
            </div>
          </form>
        </div>

        <div className="space-y-2 text-center text-sm text-muted-foreground">
          <p>
            {isRegister ? "¿Ya tienes cuenta?" : "¿Aún no tienes cuenta?"}{" "}
            <button
              type="button"
              onClick={() => switchMode(isRegister ? "login" : "register")}
              className="font-semibold text-foreground underline-offset-4 hover:underline"
            >
              {isRegister ? "Inicia sesión" : "Regístrate gratis"}
            </button>
          </p>
          {!isRegister && (
            <p>
              ¿Organizas partidos?{" "}
              <button
                type="button"
                onClick={() => switchMode("register", true)}
                className="font-semibold text-foreground underline-offset-4 hover:underline"
              >
                Crea una cuenta de organizador
              </button>
            </p>
          )}
        </div>
      </div>
    </AuthShell>
  );
}

function FieldMessage({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="text-xs font-medium text-destructive">
      {message}
    </p>
  );
}
