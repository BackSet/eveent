package com.event.backend.model;

/** Ciclo de vida de una votación de horarios. */
public enum EstadoVotacion {
    /** Se puede votar. */
    ABIERTA,
    /** Cerrada sin ganador automático (modo manual, empate o sin votos): elige el organizador. */
    PENDIENTE_DECISION,
    /** Ya se creó la convocatoria con el horario elegido. */
    RESUELTA,
    CANCELADA
}
