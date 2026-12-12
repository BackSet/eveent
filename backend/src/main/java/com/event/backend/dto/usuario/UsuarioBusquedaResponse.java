package com.event.backend.dto.usuario;

import lombok.*;

/** Datos mínimos y públicos de un usuario, para buscadores (sin email ni roles). */
@Data
@Builder
@NoArgsConstructor @AllArgsConstructor
public class UsuarioBusquedaResponse {
    private Long id;
    private String nombre;
    private String username;
    private Integer numeroCamiseta;
}
