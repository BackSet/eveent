package com.event.backend.model;

public enum TipoCobro {
    /** La cancha de un partido: paga quien va. */
    PARTIDO,
    /** Una cena, un paseo: tiene un costo y puede usar dinero de la caja. */
    EVENTO,
    /** Recaudación sin costo: todo lo que entra es de la caja. */
    FONDO
}
