-- Columnas heredadas de V3 que la entidad ConfiguracionRecurrente ya no usa (los horarios viven en
-- horarios_por_dia). Seguían como NOT NULL y hacían fallar la creación de reglas recurrentes.
ALTER TABLE configuraciones_recurrentes ALTER COLUMN rsvp_apertura_hora DROP NOT NULL;
ALTER TABLE configuraciones_recurrentes ALTER COLUMN rsvp_cierre_hora DROP NOT NULL;
