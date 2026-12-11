-- Inicio de sesión con Google: identificador estable (sub) del proveedor,
-- contraseña opcional para cuentas creadas solo con Google y marca de perfil completo.

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255),
    ADD COLUMN IF NOT EXISTS perfil_completo BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE usuarios ALTER COLUMN password_hash DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_google_sub ON usuarios (google_sub);
