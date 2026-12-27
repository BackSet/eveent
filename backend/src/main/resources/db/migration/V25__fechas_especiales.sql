-- Cumpleaños de los jugadores y celebraciones de fechas especiales, que pueden ser sorpresa.

-- Mes y día ("MM-dd"), sin año.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cumpleanos VARCHAR(5);

-- Solo en los cobros de tipo CELEBRACION. A quién se celebra es opcional: puede ser el aniversario del grupo.
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS homenajeado_id BIGINT REFERENCES usuarios (id) ON DELETE SET NULL;
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS motivo VARCHAR(20);
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS fecha_especial DATE;
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS concepto VARCHAR(150);
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS sorpresa BOOLEAN NOT NULL DEFAULT FALSE;

-- Un partido tiene un solo cobro de la cancha, pero además se pueden celebrar cosas en él.
ALTER TABLE cobros DROP CONSTRAINT IF EXISTS ux_cobros_convocatoria;
CREATE UNIQUE INDEX IF NOT EXISTS ux_cobros_partido ON cobros (convocatoria_id) WHERE tipo = 'PARTIDO';
CREATE INDEX IF NOT EXISTS ix_cobros_convocatoria ON cobros (convocatoria_id);
