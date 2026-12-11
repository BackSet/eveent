package com.event.backend.dto.invitacion;

import com.event.backend.model.EstadoAsistencia;
import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class AceptarInvitacionResponse {
    public enum ResultadoGrupo { UNIDO, SOLICITUD_ENVIADA, YA_MIEMBRO, SIN_GRUPO }

    private Long convocatoriaId;
    private Long asistenciaId;
    private EstadoAsistencia estado;
    private ResultadoGrupo grupo;
    private String grupoNombre;
}
