package com.event.backend.dto.invitacion;

import lombok.*;

/** Opcional: grupo que se ofrece al invitado (solo si quien invita lo gestiona). */
@Data @NoArgsConstructor @AllArgsConstructor
public class CrearInvitacionRequest {
    private Long grupoId;
}
