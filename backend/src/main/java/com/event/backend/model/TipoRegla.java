package com.event.backend.model;

public enum TipoRegla {
    /** Llegar X minutos antes de la hora del partido. */
    LLEGADA,
    /** Qué hay que traer: «Pupillos», «Peto claro». */
    TRAER,
    /** Qué no se puede traer: «Pupos». */
    NO_TRAER,
    /** Cualquier otra norma, escrita como frase. */
    OTRA
}
