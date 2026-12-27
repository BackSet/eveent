-- Reglas (llegar antes, qué traer, normas de la cancha) y avisos de los partidos.

-- Una regla cuelga de un solo sitio: un partido, un partido fijo o un grupo. Los partidos heredan
-- las de su partido fijo y las de su grupo.
CREATE TABLE IF NOT EXISTS reglas (
    id                          BIGSERIAL    PRIMARY KEY,
    convocatoria_id             BIGINT       REFERENCES convocatorias (id) ON DELETE CASCADE,
    configuracion_recurrente_id BIGINT       REFERENCES configuraciones_recurrentes (id) ON DELETE CASCADE,
    grupo_id                    BIGINT       REFERENCES grupos (id) ON DELETE CASCADE,
    tipo                        VARCHAR(20)  NOT NULL,
    texto                       VARCHAR(200),
    motivo                      VARCHAR(200),
    minutos_antes               INTEGER,
    obligatoria                 BOOLEAN      NOT NULL DEFAULT FALSE,
    orden                       INTEGER      NOT NULL DEFAULT 0,
    autor_id                    BIGINT       REFERENCES usuarios (id) ON DELETE SET NULL,
    fecha_actualizacion         TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_reglas_un_solo_ambito CHECK (
        num_nonnulls(convocatoria_id, configuracion_recurrente_id, grupo_id) = 1
    )
);

CREATE INDEX IF NOT EXISTS ix_reglas_convocatoria ON reglas (convocatoria_id);
CREATE INDEX IF NOT EXISTS ix_reglas_configuracion ON reglas (configuracion_recurrente_id);
CREATE INDEX IF NOT EXISTS ix_reglas_grupo ON reglas (grupo_id);
CREATE INDEX IF NOT EXISTS ix_reglas_autor ON reglas (autor_id);

CREATE TABLE IF NOT EXISTS avisos (
    id              BIGSERIAL    PRIMARY KEY,
    convocatoria_id BIGINT       NOT NULL REFERENCES convocatorias (id) ON DELETE CASCADE,
    autor_id        BIGINT       REFERENCES usuarios (id) ON DELETE SET NULL,
    texto           VARCHAR(500) NOT NULL,
    importante      BOOLEAN      NOT NULL DEFAULT FALSE,
    automatico      BOOLEAN      NOT NULL DEFAULT FALSE,
    fecha           TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_avisos_convocatoria ON avisos (convocatoria_id, fecha);

-- Hasta cuándo ha leído cada persona las reglas y avisos de un partido.
CREATE TABLE IF NOT EXISTS avisos_lecturas (
    id              BIGSERIAL PRIMARY KEY,
    convocatoria_id BIGINT    NOT NULL REFERENCES convocatorias (id) ON DELETE CASCADE,
    usuario_id      BIGINT    NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    leido_en        TIMESTAMP NOT NULL,
    CONSTRAINT ux_avisos_lecturas UNIQUE (convocatoria_id, usuario_id)
);
