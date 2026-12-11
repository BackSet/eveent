-- Invitaciones por enlace/QR a una convocatoria y solicitudes para unirse a un grupo.

CREATE TABLE IF NOT EXISTS invitaciones (
    id              BIGSERIAL    PRIMARY KEY,
    token           VARCHAR(64)  NOT NULL,
    convocatoria_id BIGINT       NOT NULL REFERENCES convocatorias (id) ON DELETE CASCADE,
    creado_por_id   BIGINT       NOT NULL REFERENCES usuarios (id),
    grupo_id        BIGINT       REFERENCES grupos (id) ON DELETE SET NULL,
    union_directa   BOOLEAN      NOT NULL DEFAULT FALSE,
    max_usos        INTEGER,
    usos            INTEGER      NOT NULL DEFAULT 0,
    expira_en       TIMESTAMP,
    activo          BOOLEAN      NOT NULL DEFAULT TRUE,
    fecha_creacion  TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_invitaciones_token ON invitaciones (token);
CREATE INDEX IF NOT EXISTS ix_invitaciones_convocatoria_creador ON invitaciones (convocatoria_id, creado_por_id);

CREATE TABLE IF NOT EXISTS solicitudes_grupo (
    id               BIGSERIAL   PRIMARY KEY,
    grupo_id         BIGINT      NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
    usuario_id       BIGINT      NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    invitado_por_id  BIGINT      REFERENCES usuarios (id) ON DELETE SET NULL,
    estado           VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    fecha_creacion   TIMESTAMP   NOT NULL DEFAULT NOW(),
    fecha_resolucion TIMESTAMP,
    resuelta_por_id  BIGINT      REFERENCES usuarios (id) ON DELETE SET NULL
);

-- Una sola solicitud pendiente por jugador y grupo.
CREATE UNIQUE INDEX IF NOT EXISTS ux_solicitudes_grupo_pendiente
    ON solicitudes_grupo (grupo_id, usuario_id) WHERE estado = 'PENDIENTE';

-- Invitados externos que se apuntan desde un enlace: teléfono de contacto y código para cancelar
-- (se guarda solo su hash SHA-256).
ALTER TABLE asistencias
    ADD COLUMN IF NOT EXISTS telefono_externo VARCHAR(30),
    ADD COLUMN IF NOT EXISTS codigo_cancelacion_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS invitacion_id BIGINT REFERENCES invitaciones (id) ON DELETE SET NULL;
