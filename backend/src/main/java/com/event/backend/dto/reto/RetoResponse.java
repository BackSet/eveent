package com.event.backend.dto.reto;

import java.time.LocalDateTime;
import java.util.List;

/** Cómo está el rival de un partido entre grupos y qué puede hacer quien consulta. */
public record RetoResponse(
        /** Todavía no hay dos grupos. */
        boolean faltaRival,
        /** Quien consulta elige o cambia el rival. */
        boolean puedeElegirRival,
        /** A quiénes se les pidió jugar y no han contestado. Solo para quien elige el rival. */
        List<Opcion> esperando,
        /** Quiénes dijeron que no. Solo para quien elige el rival. */
        List<Opcion> rechazaron,
        /** Grupos con los que quien consulta puede aceptar ahora mismo. */
        List<Opcion> puedoAceptarCon,
        /** True si a alguno de esos grupos lo eligieron a propósito y puede decir que no. */
        boolean invitado,
        /** Grupos rivales que quien consulta puede sacar del partido. */
        List<Opcion> puedoRetirar) {

    public record Opcion(Long id, String nombre) {}

    /** Un reto que espera respuesta, para el inicio. */
    public record Pendiente(Long convocatoriaId, String titulo, LocalDateTime fechaHora, String lugar, Integer porEquipo,
                            Opcion retador, Opcion grupo) {}

    /** Un grupo que se puede elegir como rival: lo justo para reconocerlo. */
    public record Rival(Long id, String nombre, String organiza, long personas) {}
}
