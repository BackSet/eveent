-- Cada grupo decide cómo recauda, y en un partido entre grupos cada uno junta su parte de la cancha.

-- Con caja chica, cada persona pone un aporte y lo que sobra se guarda. Sin ella, el costo se reparte entre quienes juegan.
ALTER TABLE grupos ADD COLUMN IF NOT EXISTS caja_chica BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE grupos ADD COLUMN IF NOT EXISTS cuota_partido NUMERIC(10, 2);

ALTER TABLE cobros ADD COLUMN IF NOT EXISTS caja_chica BOOLEAN NOT NULL DEFAULT TRUE;
-- Lo que cuesta la cancha entera cuando el grupo solo paga una parte.
ALTER TABLE cobros ADD COLUMN IF NOT EXISTS costo_total NUMERIC(10, 2);

DROP INDEX IF EXISTS ux_cobros_partido;
CREATE UNIQUE INDEX IF NOT EXISTS ux_cobros_partido_grupo ON cobros (convocatoria_id, grupo_id) WHERE tipo = 'PARTIDO';

-- Los partidos entre grupos sin cerrar tenían la cancha entera en un solo grupo: le queda su mitad.
UPDATE cobros c SET costo_total = c.costo, costo = ROUND(c.costo / 2, 2)
FROM convocatoria_grupo_equipos e, convocatorias p
WHERE c.tipo = 'PARTIDO' AND c.cerrado_en IS NULL AND c.costo_total IS NULL
  AND p.id = c.convocatoria_id AND p.modo_formacion = 'EQUIPOS_POR_GRUPO'
  AND e.convocatoria_id = c.convocatoria_id AND e.grupo_id = c.grupo_id;
