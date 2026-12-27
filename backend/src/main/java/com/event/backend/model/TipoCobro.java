package com.event.backend.model;

public enum TipoCobro {
    /** La cancha de un partido: paga quien va. */
    PARTIDO,
    /** Una cena, un paseo: tiene un costo y puede usar dinero de la caja. */
    EVENTO,
    /** Recaudación sin costo: todo lo que entra es de la caja. */
    FONDO,
    /**
     * Una fecha especial: cumpleaños, casamiento… Puede no costar nada. No toca la caja, porque si es
     * sorpresa el saldo la delataría.
     */
    CELEBRACION
}
