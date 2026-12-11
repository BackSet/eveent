package com.event.backend.controller;

import com.event.backend.dto.JwtResponse;
import com.event.backend.dto.LoginRequest;
import com.event.backend.dto.RegisterRequest;
import com.event.backend.dto.auth.GoogleLoginRequest;
import com.event.backend.security.GoogleTokenVerifier;
import com.event.backend.service.AuthService;
import java.util.Map;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final GoogleTokenVerifier googleTokenVerifier;

    @PostMapping("/register")
    public ResponseEntity<JwtResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.ok(authService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<JwtResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/google")
    public ResponseEntity<JwtResponse> loginWithGoogle(@Valid @RequestBody GoogleLoginRequest request) {
        return ResponseEntity.ok(authService.loginWithGoogle(request.getCredential()));
    }

    /** Configuración pública que necesita el cliente (p. ej. si Google está habilitado). */
    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> config() {
        return ResponseEntity.ok(Map.of("googleEnabled", googleTokenVerifier.isEnabled()));
    }
}
