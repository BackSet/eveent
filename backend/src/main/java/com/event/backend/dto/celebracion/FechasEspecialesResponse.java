package com.event.backend.dto.celebracion;

import com.event.backend.model.MotivoCelebracion;
import lombok.*;

import java.time.LocalDate;
import java.util.List;

/** Fechas especiales de los grupos de quien consulta. Nunca su cumpleaños ni las sorpresas que le preparan. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class FechasEspecialesResponse {
    private List<Fecha> fechas;
    /** Grupos en los que quien consulta puede añadir una. */
    private List<Opcion> grupos;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Fecha {
        private MotivoCelebracion motivo;
        private String nombre;
        private Long homenajeadoId;
        private String homenajeadoNombre;
        /** El día especial, que puede no ser el día en que se celebra. */
        private LocalDate fecha;
        /** Null si todavía nadie organiza nada. */
        private Celebracion celebracion;
        /** Si no hay celebración, grupos en los que quien consulta puede organizarla. */
        private List<Opcion> grupos;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Celebracion {
        private Long id;
        private Long grupoId;
        private LocalDate fecha;
        private Boolean sorpresa;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Opcion {
        private Long id;
        private String nombre;
    }
}
