package com.event.backend.dto.cumpleanos;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** El cumpleaños de alguien con quien se comparte un grupo. Nunca el de quien consulta. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CumpleanosResponse {
    private Long usuarioId;
    private String nombre;
    private LocalDate fecha;
    /** Lo que ya se está organizando. */
    private List<Festejo> festejos;
    /** Grupos en los que quien consulta puede organizarlo. Vacío si ya se está organizando. */
    private List<Opcion> grupos;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Festejo {
        private Long id;
        private Long grupoId;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Opcion {
        private Long id;
        private String nombre;
        /** El partido del grupo más cercano al día, para celebrarlo ahí. Null si no hay. */
        private Partido partido;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Partido {
        private Long id;
        private LocalDateTime fechaHora;
        /** Entre cuánta gente se reparte el pastel, sin contar a quien cumple años. */
        private Integer personas;
        /** Lo que ya paga cada persona por la cancha. */
        private BigDecimal cuota;
    }
}
