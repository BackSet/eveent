-- Cuentas de un grupo: cobros de partidos y eventos, recaudaciones y caja chica.
-- El saldo de la caja no se guarda: se calcula con los movimientos anotados a mano, los cobros
-- cerrados (lo recaudado menos el costo) y las recaudaciones.

ALTER TABLE grupos ADD COLUMN IF NOT EXISTS cuentas_activas BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS cobros (
    id              BIGSERIAL      PRIMARY KEY,
    grupo_id        BIGINT         NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
    convocatoria_id BIGINT         REFERENCES convocatorias (id) ON DELETE SET NULL,
    tipo            VARCHAR(20)    NOT NULL,
    nombre          VARCHAR(150)   NOT NULL,
    fecha           DATE,
    costo           NUMERIC(10, 2) NOT NULL DEFAULT 0,
    cuota           NUMERIC(10, 2) NOT NULL DEFAULT 0,
    aporte_caja     NUMERIC(10, 2) NOT NULL DEFAULT 0,
    cerrado_en      TIMESTAMP,
    creado_por_id   BIGINT         REFERENCES usuarios (id) ON DELETE SET NULL,
    fecha_creacion  TIMESTAMP      NOT NULL DEFAULT NOW(),
    CONSTRAINT ux_cobros_convocatoria UNIQUE (convocatoria_id),
    CONSTRAINT ck_cobros_montos CHECK (costo >= 0 AND cuota >= 0 AND aporte_caja >= 0)
);

CREATE INDEX IF NOT EXISTS ix_cobros_grupo ON cobros (grupo_id);

-- Lo que ha puesto cada persona. En los partidos solo hay fila para quien ya pagó o no paga:
-- el resto de participantes sale de las asistencias.
CREATE TABLE IF NOT EXISTS aportes (
    id                BIGSERIAL      PRIMARY KEY,
    cobro_id          BIGINT         NOT NULL REFERENCES cobros (id) ON DELETE CASCADE,
    usuario_id        BIGINT         REFERENCES usuarios (id) ON DELETE SET NULL,
    asistencia_id     BIGINT         REFERENCES asistencias (id) ON DELETE SET NULL,
    nombre            VARCHAR(120)   NOT NULL,
    pagado            NUMERIC(10, 2) NOT NULL DEFAULT 0,
    exento            BOOLEAN        NOT NULL DEFAULT FALSE,
    fecha_pago        TIMESTAMP,
    registrado_por_id BIGINT         REFERENCES usuarios (id) ON DELETE SET NULL,
    CONSTRAINT ux_aportes_usuario UNIQUE (cobro_id, usuario_id),
    CONSTRAINT ux_aportes_asistencia UNIQUE (cobro_id, asistencia_id),
    CONSTRAINT ck_aportes_pagado CHECK (pagado >= 0)
);

CREATE INDEX IF NOT EXISTS ix_aportes_usuario ON aportes (usuario_id);
CREATE INDEX IF NOT EXISTS ix_aportes_asistencia ON aportes (asistencia_id);

-- Entradas y gastos de la caja que no vienen de un cobro.
CREATE TABLE IF NOT EXISTS caja_movimientos (
    id             BIGSERIAL      PRIMARY KEY,
    grupo_id       BIGINT         NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
    tipo           VARCHAR(20)    NOT NULL,
    monto          NUMERIC(10, 2) NOT NULL,
    concepto       VARCHAR(150)   NOT NULL,
    fecha          DATE           NOT NULL,
    autor_id       BIGINT         REFERENCES usuarios (id) ON DELETE SET NULL,
    fecha_creacion TIMESTAMP      NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_caja_movimientos_monto CHECK (monto > 0)
);

CREATE INDEX IF NOT EXISTS ix_caja_movimientos_grupo ON caja_movimientos (grupo_id, fecha);
