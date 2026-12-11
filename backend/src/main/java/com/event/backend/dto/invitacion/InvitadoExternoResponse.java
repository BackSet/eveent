package com.event.backend.dto.invitacion;

import com.event.backend.model.EstadoAsistencia;
import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class InvitadoExternoResponse {
    private Long asistenciaId;
    /** Código que el navegador del invitado guarda para poder cancelar. Solo se devuelve una vez. */
    private String codigoCancelacion;
    private EstadoAsistencia estado;
}
