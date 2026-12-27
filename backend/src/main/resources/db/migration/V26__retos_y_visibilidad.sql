-- Un grupo reta a otro, y partidos públicos o privados con o sin grupo.

-- Los partidos por grupos se guardaban como ABIERTA aunque solo podía entrar la gente de esos grupos.
-- Ahora ABIERTA significa que entra cualquiera también en ellos.
UPDATE convocatorias SET tipo_invitacion = 'GRUPO' WHERE modo_formacion = 'EQUIPOS_POR_GRUPO';

ALTER TABLE configuraciones_recurrentes
    ADD COLUMN IF NOT EXISTS tipo_invitacion VARCHAR(20) NOT NULL DEFAULT 'ABIERTA';
UPDATE configuraciones_recurrentes SET tipo_invitacion = 'GRUPO'
WHERE grupo_destino_id IS NOT NULL OR modo_formacion = 'EQUIPOS_POR_GRUPO';

-- Personas a las que se invita en cada partido de una regla privada sin grupo (JSON de ids).
ALTER TABLE configuraciones_recurrentes ADD COLUMN IF NOT EXISTS invitado_ids TEXT;

CREATE TABLE IF NOT EXISTS retos_grupo (
    id                BIGSERIAL   PRIMARY KEY,
    convocatoria_id   BIGINT      NOT NULL REFERENCES convocatorias (id) ON DELETE CASCADE,
    grupo_id          BIGINT      NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
    estado            VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    fecha_creacion    TIMESTAMP   NOT NULL DEFAULT NOW(),
    fecha_respuesta   TIMESTAMP,
    CONSTRAINT ux_retos_grupo UNIQUE (convocatoria_id, grupo_id)
);
CREATE INDEX IF NOT EXISTS ix_retos_grupo_grupo_estado ON retos_grupo (grupo_id, estado);

-- Los grupos que ya jugaban partidos fijos siguen sin tener que aceptar cada uno.
INSERT INTO retos_grupo (convocatoria_id, grupo_id, estado, fecha_respuesta)
SELECT convocatoria_id, grupo_id, 'ACEPTADO', fecha_creacion FROM convocatoria_grupo_equipos
ON CONFLICT DO NOTHING;
