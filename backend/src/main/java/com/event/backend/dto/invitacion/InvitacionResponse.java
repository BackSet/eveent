package com.event.backend.dto.invitacion;

import lombok.*;

import java.time.LocalDateTime;

/** Enlace generado, para quien invita. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class InvitacionResponse {
    private String token;
    /** Ruta relativa de la página pública (el frontend le antepone su dominio). */
    private String path;
    private Long convocatoriaId;
    private Long grupoId;
    private String grupoNombre;
    private Boolean unionDirecta;
    private Integer usos;
    private LocalDateTime expiraEn;
    private Boolean permiteSinRegistro;
}
