package com.event.backend.security;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;

/** Contraseñas temporales al azar, fáciles de leer y dictar: "k7mp-x3wq-9hrt". */
@Component
public class GeneradorContrasenas {

    /** Sin 0/o ni 1/i/l, que se confunden. */
    private static final String ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";
    private static final int GRUPOS = 3;
    private static final int LETRAS_POR_GRUPO = 4;

    private final SecureRandom random = new SecureRandom();

    public String generar() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < GRUPOS * LETRAS_POR_GRUPO; i++) {
            if (i > 0 && i % LETRAS_POR_GRUPO == 0) sb.append('-');
            sb.append(ALFABETO.charAt(random.nextInt(ALFABETO.length())));
        }
        return sb.toString();
    }
}
