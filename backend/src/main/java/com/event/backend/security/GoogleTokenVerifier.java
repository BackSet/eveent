package com.event.backend.security;

import com.event.backend.exception.BusinessException;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import com.event.backend.exception.GoogleAuthenticationException;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * Verifica ID tokens emitidos por Google Identity Services (firma, emisor, audiencia y expiración).
 * Las claves públicas de Google se descargan y cachean automáticamente.
 */
@Slf4j
@Component
public class GoogleTokenVerifier {

    private final String clientId;
    private final GoogleIdTokenVerifier verifier;

    public GoogleTokenVerifier(@Value("${app.google.client-id:}") String clientId) {
        this.clientId = clientId;
        this.verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(List.of(clientId))
                .build();
    }

    public boolean isEnabled() {
        return StringUtils.hasText(clientId);
    }

    public GoogleUser verify(String idToken) {
        if (!isEnabled()) {
            throw new BusinessException("El inicio de sesión con Google no está configurado en el servidor");
        }
        GoogleIdToken token;
        try {
            token = verifier.verify(idToken);
        } catch (Exception ex) {
            log.warn("No se pudo verificar el token de Google: {}", ex.getMessage());
            throw new GoogleAuthenticationException("No pudimos validar tu cuenta de Google. Inténtalo de nuevo.");
        }
        if (token == null) {
            throw new GoogleAuthenticationException("La sesión de Google expiró o no es válida. Inténtalo de nuevo.");
        }
        GoogleIdToken.Payload payload = token.getPayload();
        if (!Boolean.TRUE.equals(payload.getEmailVerified())) {
            throw new GoogleAuthenticationException("Tu correo de Google no está verificado.");
        }
        String nombre = (String) payload.get("name");
        return new GoogleUser(payload.getSubject(), payload.getEmail().toLowerCase(), nombre);
    }

    public record GoogleUser(String sub, String email, String nombre) {}
}
