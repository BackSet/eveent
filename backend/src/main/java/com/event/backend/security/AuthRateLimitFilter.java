package com.event.backend.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Límite simple en memoria de intentos de autenticación por IP (ventana fija de 1 minuto).
 * Suficiente para una instancia; frena ataques de fuerza bruta sin dependencias externas.
 */
@Component
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private static final Set<String> LIMITED_PATHS = Set.of("/api/auth/login", "/api/auth/google", "/api/auth/register");
    private static final long WINDOW_MS = 60_000;
    private static final int MAX_TRACKED_CLIENTS = 10_000;
    private static final String TOO_MANY_JSON =
            "{\"status\":429,\"error\":\"Too Many Requests\",\"message\":\"Demasiados intentos. Espera un minuto e inténtalo de nuevo.\"}";

    private final int maxAttempts;
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public AuthRateLimitFilter(@Value("${app.auth.rate-limit.max-attempts:10}") int maxAttempts) {
        this.maxAttempts = maxAttempts;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) return true;
        String path = request.getServletPath();
        return !LIMITED_PATHS.contains(path) && !isInvitadoPath(path) && !isVotoPublicoPath(path);
    }

    /** Votos públicos por enlace: /api/votaciones/publica/{token}/voto. */
    private static boolean isVotoPublicoPath(String path) {
        return path.startsWith("/api/votaciones/publica/") && path.endsWith("/voto");
    }

    /** Altas y cancelaciones públicas de invitados: /api/invitaciones/{token}/invitado[/{id}/cancelar]. */
    private static boolean isInvitadoPath(String path) {
        return path.startsWith("/api/invitaciones/") && path.contains("/invitado");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long now = System.currentTimeMillis();
        if (windows.size() > MAX_TRACKED_CLIENTS) {
            windows.entrySet().removeIf(e -> now - e.getValue().start > WINDOW_MS);
        }
        // Por IP y ruta: en invitaciones la ruta incluye el token, así un equipo en la misma red
        // puede apuntarse a la vez, pero no se puede martillear un mismo enlace.
        String key = request.getRemoteAddr() + "|" + request.getServletPath();
        Window window = windows.compute(key, (k, w) ->
                (w == null || now - w.start > WINDOW_MS) ? new Window(now, 1) : new Window(w.start, w.count + 1));

        if (window.count > maxAttempts) {
            long retryAfter = Math.max(1, (WINDOW_MS - (now - window.start)) / 1000);
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.getWriter().write(TOO_MANY_JSON);
            return;
        }
        chain.doFilter(request, response);
    }

    private record Window(long start, int count) {}
}
