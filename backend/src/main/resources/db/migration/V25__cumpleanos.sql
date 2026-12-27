-- Cumpleaños de los jugadores y cobros para celebrarlos sin que la persona se entere.

-- Mes y día ("MM-dd"), sin año.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cumpleanos VARCHAR(5);

-- A quién se le esconde el cobro (tipo CUMPLEANOS).
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS homenajeado_id BIGINT REFERENCES usuarios (id) ON DELETE SET NULL;

-- Un partido tiene un solo cobro de la cancha, pero además puede tener pasteles, uno por persona.
ALTER TABLE cobros DROP CONSTRAINT IF EXISTS ux_cobros_convocatoria;
CREATE UNIQUE INDEX IF NOT EXISTS ux_cobros_partido ON cobros (convocatoria_id) WHERE tipo = 'PARTIDO';
CREATE UNIQUE INDEX IF NOT EXISTS ux_cobros_festejo ON cobros (convocatoria_id, homenajeado_id) WHERE tipo = 'CUMPLEANOS';
CREATE INDEX IF NOT EXISTS ix_cobros_convocatoria ON cobros (convocatoria_id);
