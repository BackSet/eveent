package com.event.backend.model;

public enum TipoCobro {
    /** La cancha de un partido: paga quien va. */
    PARTIDO,
    /** Una cena, un paseo: tiene un costo y puede usar dinero de la caja. */
    EVENTO,
    /** Recaudación sin costo: todo lo que entra es de la caja. */
    FONDO,
    /**
     * El pastel de alguien del grupo. Quien cumple años nunca lo ve, así que tampoco toca la caja:
     * su saldo tiene que ser el mismo para todo el mundo.
     */
    CUMPLEANOS
}
