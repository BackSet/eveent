package com.event.backend.dto;

import lombok.*;
import java.util.List;

@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class JwtResponse {

    private String token;
    private Long id;
    private String email;
    private String nombre;
    private String username;
    private List<String> roles;
    private List<String> permissions;
    /** False si la cuenta (creada con Google) aún debe elegir usuario y dorsal. */
    private Boolean perfilCompleto;
}
