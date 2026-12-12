-- Votaciones de horario: el organizador propone varios horarios para un partido, el grupo (o quien
-- reciba el enlace) marca los que le sirven y al cerrar se crea la convocatoria con el elegido.

CREATE TABLE IF NOT EXISTS votaciones_horario (
    id                 BIGSERIAL    PRIMARY KEY,
    token              VARCHAR(64)  NOT NULL,
    titulo             VARCHAR(150) NOT NULL,
    deporte_id         BIGINT       NOT NULL REFERENCES deportes (id),
    lugar              VARCHAR(200),
    cupo_maximo        INTEGER      NOT NULL DEFAULT 0,
    duracion_minutos   INTEGER      NOT NULL DEFAULT 90,
    horas_limite_antes INTEGER,
    grupo_id           BIGINT       NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
    creado_por_id      BIGINT       NOT NULL REFERENCES usuarios (id),
    estado             VARCHAR(30)  NOT NULL DEFAULT 'ABIERTA',
    modo_cierre        VARCHAR(20)  NOT NULL DEFAULT 'AUTOMATICO',
    cierra_en          TIMESTAMP,
    opcion_ganadora_id BIGINT,
    convocatoria_id    BIGINT       REFERENCES convocatorias (id) ON DELETE SET NULL,
    fecha_creacion     TIMESTAMP    NOT NULL DEFAULT NOW(),
    fecha_cierre       TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_votaciones_horario_token ON votaciones_horario (token);
CREATE INDEX IF NOT EXISTS ix_votaciones_horario_estado_cierre ON votaciones_horario (estado, cierra_en);
CREATE INDEX IF NOT EXISTS ix_votaciones_horario_grupo ON votaciones_horario (grupo_id);

CREATE TABLE IF NOT EXISTS votacion_opciones (
    id          BIGSERIAL PRIMARY KEY,
    votacion_id BIGINT    NOT NULL REFERENCES votaciones_horario (id) ON DELETE CASCADE,
    fecha_hora  TIMESTAMP NOT NULL,
    CONSTRAINT ux_votacion_opciones_fecha UNIQUE (votacion_id, fecha_hora)
);

ALTER TABLE votaciones_horario
    ADD CONSTRAINT fk_votaciones_horario_ganadora
    FOREIGN KEY (opcion_ganadora_id) REFERENCES votacion_opciones (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS votacion_votantes (
    id             BIGSERIAL    PRIMARY KEY,
    votacion_id    BIGINT       NOT NULL REFERENCES votaciones_horario (id) ON DELETE CASCADE,
    usuario_id     BIGINT       REFERENCES usuarios (id) ON DELETE CASCADE,
    nombre_externo VARCHAR(100),
    token_hash     VARCHAR(64),
    fecha_voto     TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_votacion_votantes_usuario UNIQUE (votacion_id, usuario_id),
    CONSTRAINT ux_votacion_votantes_token UNIQUE (votacion_id, token_hash)
);

CREATE TABLE IF NOT EXISTS votacion_votos (
    votante_id BIGINT NOT NULL REFERENCES votacion_votantes (id) ON DELETE CASCADE,
    opcion_id  BIGINT NOT NULL REFERENCES votacion_opciones (id) ON DELETE CASCADE,
    PRIMARY KEY (votante_id, opcion_id)
);
