package com.event.backend.dto.grupo;

import com.event.backend.model.EstadoSolicitudGrupo;
import lombok.*;

import java.time.LocalDateTime;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class SolicitudGrupoResponse {
    private Long id;
    private Long grupoId;
    private String grupoNombre;
    private Long usuarioId;
    private String usuarioNombre;
    private String usuarioUsername;
    private String invitadoPorNombre;
    private EstadoSolicitudGrupo estado;
    private LocalDateTime fechaCreacion;
}
