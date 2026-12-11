-- Reglas recurrentes: cierre de confirmaciones N horas antes del evento y
-- publicación automática de cada instancia a su hora de apertura.

ALTER TABLE configuraciones_recurrentes
    ADD COLUMN IF NOT EXISTS horas_limite_antes INTEGER,
    ADD COLUMN IF NOT EXISTS publicar_automaticamente BOOLEAN NOT NULL DEFAULT TRUE;

-- Las reglas que ya existían siguen publicándose a mano (comportamiento anterior); el organizador
-- puede activar la publicación automática al editarlas. Las nuevas la tienen activada por defecto.
UPDATE configuraciones_recurrentes SET publicar_automaticamente = FALSE;
