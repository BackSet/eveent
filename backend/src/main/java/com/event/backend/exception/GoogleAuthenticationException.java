package com.event.backend.exception;

import org.springframework.security.authentication.BadCredentialsException;

/** Token de Google inválido, expirado o con correo sin verificar (401 con mensaje visible). */
public class GoogleAuthenticationException extends BadCredentialsException {
    public GoogleAuthenticationException(String message) {
        super(message);
    }
}
