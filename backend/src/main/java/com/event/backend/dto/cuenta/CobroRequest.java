package com.event.backend.dto.cuenta;

import com.event.backend.model.MotivoCelebracion;
import com.event.backend.model.TipoCobro;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CobroRequest {
    /** No cambia después de crearlo. */
    private TipoCobro tipo;
    /** Solo al crear el cobro de un partido o una celebración que se hace en uno. */
    private Long convocatoriaId;

    /** Solo al crear una celebración. */
    private MotivoCelebracion motivo;

    /** A quién se celebra, si es del grupo; solo al crear una celebración. */
    private Long homenajeadoId;

    /** El día especial de una celebración; {@code fecha} es cuándo la celebran. */
    private LocalDate fechaEspecial;

    /** En qué se gasta el dinero de una celebración. */
    @Size(max = 150, message = "En qué se gasta puede tener como máximo 150 caracteres")
    private String concepto;

    /** Esconder la celebración a quien se celebra. Los cumpleaños siempre se esconden. */
    private Boolean sorpresa;
    @Size(max = 150, message = "El nombre puede tener como máximo 150 caracteres")
    private String nombre;
    private LocalDate fecha;
    @PositiveOrZero(message = "El costo no puede ser negativo")
    @Digits(integer = 6, fraction = 2, message = "El costo no es válido")
    private BigDecimal costo;
    @PositiveOrZero(message = "La cuota no puede ser negativa")
    @Digits(integer = 6, fraction = 2, message = "La cuota no es válida")
    private BigDecimal cuota;
    @PositiveOrZero(message = "Lo que sale de la caja no puede ser negativo")
    @Digits(integer = 6, fraction = 2, message = "Lo que sale de la caja no es válido")
    private BigDecimal aporteCaja;
    /** Lista completa en eventos y recaudaciones; null la deja como está. En partidos paga quien va. */
    @Size(max = 500, message = "Hay demasiadas personas")
    private List<Long> usuarioIds;
    /** Gente sin cuenta, también como lista completa. */
    @Valid
    @Size(max = 100, message = "Hay demasiados invitados")
    private List<Invitado> invitados;

    @Data @NoArgsConstructor @AllArgsConstructor
    public static class Invitado {
        /** Null si es nuevo. */
        private Long aporteId;
        @NotBlank(message = "Falta el nombre de un invitado")
        @Size(max = 120, message = "El nombre puede tener como máximo 120 caracteres")
        private String nombre;
    }
}
