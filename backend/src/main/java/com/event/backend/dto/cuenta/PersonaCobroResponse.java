package com.event.backend.dto.cuenta;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Una persona en un cobro: si participa, cuánto ha puesto y cuánto le falta. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class PersonaCobroResponse {
    /** Null si todavía no hay nada anotado de esta persona. */
    private Long aporteId;
    private Long usuarioId;
    private Long asistenciaId;
    private String nombre;
    private String username;
    /** False si pagó y después se bajó del partido. */
    private Boolean participa;
    private Boolean exento;
    private BigDecimal pagado;
    private BigDecimal debe;
    private LocalDateTime fechaPago;
}
