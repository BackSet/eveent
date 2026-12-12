package com.event.backend.model;

/** Qué pasa cuando se cierra una votación de horarios. */
public enum ModoCierreVotacion {
    /** Se crea la convocatoria con el horario más votado (si hay un único ganador). */
    AUTOMATICO,
    /** El organizador elige el horario una vez cerrada. */
    MANUAL
}
