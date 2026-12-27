import { useState } from "react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import { getApiErrorMessage } from "@/lib/constants";
import { validateDorsal, validateEmail, validateRequiredTrim } from "@/lib/formValidation";
import { CampoCumpleanos } from "@/components/celebraciones/CampoCumpleanos";
import { AutoAceptacionCard } from "@/components/perfil/AutoAceptacionCard";
import { PasswordChangeCard } from "@/components/perfil/PasswordChangeCard";
import { PosicionesCard } from "@/components/perfil/PosicionesCard";
import { ProfileSectionCard } from "@/components/perfil/ProfileSectionCard";
import { CampoTexto } from "@/components/crear/campos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

/** Tu cuenta: cómo te ven, de qué juegas y cómo entras. */
export default function PerfilPage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [datos, setDatos] = useState({
    nombre: user?.nombre || "",
    email: user?.email || "",
    username: user?.username || "",
    numeroCamiseta: user?.numeroCamiseta?.toString() ?? "",
    /** Sin definir hasta que se cambia, para no borrar uno que aún no ha cargado. */
    cumpleanos: undefined as string | undefined,
  });
  const [errores, setErrores] = useState<{ nombre?: string | null; email?: string | null; dorsal?: string | null }>({});
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const cambiar = (cambio: Partial<typeof datos>) => setDatos((prev) => ({ ...prev, ...cambio }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const nuevos = {
      nombre: validateRequiredTrim(datos.nombre, "El nombre"),
      email: validateEmail(datos.email),
      dorsal: datos.numeroCamiseta ? validateDorsal(datos.numeroCamiseta) : null,
    };
    setErrores(nuevos);
    setError("");
    if (nuevos.nombre || nuevos.email || nuevos.dorsal) return;
    if (datos.cumpleanos && !/^\d{2}-\d{2}$/.test(datos.cumpleanos)) {
      setError("Elige el día y el mes de tu cumpleaños.");
      return;
    }
    setGuardando(true);
    try {
      const { data } = await api.put("/api/usuarios/me", {
        nombre: datos.nombre,
        email: datos.email,
        username: datos.username || null,
        numeroCamiseta: datos.numeroCamiseta ? parseInt(datos.numeroCamiseta, 10) : null,
        cumpleanos: datos.cumpleanos,
      });
      updateUser(data);
      toast.success("Datos guardados");
    } catch (err) {
      setError(getApiErrorMessage(err) || "No se guardaron tus datos. Inténtalo otra vez.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="page-shell space-y-6">
      <PageHeader title="Mi perfil" />

      {/* En el teléfono, de qué juegas va antes que la contraseña. */}
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="grid min-w-0 gap-10 max-lg:contents">
          <ProfileSectionCard title="Tus datos">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <form onSubmit={guardar} noValidate className="space-y-4">
              <CampoTexto id="nombre" label="Nombre">
                <Input
                  id="nombre"
                  autoComplete="name"
                  value={datos.nombre}
                  onChange={(e) => cambiar({ nombre: e.target.value })}
                  aria-invalid={!!errores.nombre}
                />
                <FieldError message={errores.nombre} />
              </CampoTexto>
              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
                <CampoTexto id="username" label="Usuario">
                  <Input
                    id="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={datos.username}
                    onChange={(e) => cambiar({ username: e.target.value })}
                    placeholder="ana.perez"
                  />
                </CampoTexto>
                <CampoTexto id="numeroCamiseta" label="Dorsal">
                  <Input
                    id="numeroCamiseta"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="99"
                    value={datos.numeroCamiseta}
                    onChange={(e) => cambiar({ numeroCamiseta: e.target.value })}
                    placeholder="10"
                    aria-invalid={!!errores.dorsal}
                  />
                </CampoTexto>
              </div>
              <FieldError message={errores.dorsal} />
              <CampoCumpleanos valor={datos.cumpleanos ?? user?.cumpleanos ?? ""} onChange={(cumpleanos) => cambiar({ cumpleanos })} />
              <CampoTexto id="email" label="Correo">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={datos.email}
                  onChange={(e) => cambiar({ email: e.target.value })}
                  aria-invalid={!!errores.email}
                />
                <FieldError message={errores.email} />
              </CampoTexto>
              <Button type="submit" disabled={guardando}>
                {guardando && <Spinner size="sm" />} Guardar datos
              </Button>
            </form>
          </ProfileSectionCard>
          <PasswordChangeCard className="max-lg:order-last" />
        </div>
        <div className="grid min-w-0 gap-10 max-lg:contents">
          <PosicionesCard />
          <AutoAceptacionCard />
        </div>
      </div>
    </div>
  );
}
