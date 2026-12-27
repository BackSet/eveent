package com.event.backend.dto.usuario;

/** La contraseña solo viaja aquí, una vez: después queda únicamente su hash. */
public record ContrasenaTemporalResponse(UsuarioResponse usuario, String contrasenaTemporal) {
}
