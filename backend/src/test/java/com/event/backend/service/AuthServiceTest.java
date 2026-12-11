package com.event.backend.service;

import com.event.backend.dto.JwtResponse;
import com.event.backend.dto.RegisterRequest;
import com.event.backend.exception.ConflictException;
import com.event.backend.model.RolesSistema;
import com.event.backend.model.Usuario;
import com.event.backend.model.UsuarioRol;
import com.event.backend.model.UsuarioRolId;
import com.event.backend.repository.*;
import com.event.backend.security.GoogleTokenVerifier;
import com.event.backend.security.GoogleTokenVerifier.GoogleUser;
import com.event.backend.security.JwtUtil;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthServiceTest {

    @Mock UsuarioRepository usuarioRepository;
    @Mock RolesSistemaRepository rolesSistemaRepository;
    @Mock UsuarioRolRepository usuarioRolRepository;
    @Mock RolPermisoRepository rolPermisoRepository;
    @Mock UsuarioPosicionRepository usuarioPosicionRepository;
    @Mock PosicionesDeporteRepository posicionesDeporteRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock AuthenticationManager authenticationManager;
    @Mock JwtUtil jwtUtil;
    @Mock GoogleTokenVerifier googleTokenVerifier;
    @Mock SecurityService securityService;

    @InjectMocks AuthService authService;

    private final RolesSistema jugador = RolesSistema.builder().id(3L).nombre("Jugador").build();
    private final GoogleUser google = new GoogleUser("google-sub-1", "ana@example.com", "Ana Pérez");

    @BeforeEach
    void setUp() {
        when(jwtUtil.generateToken(anyString())).thenReturn("jwt");
        when(googleTokenVerifier.verify("id-token")).thenReturn(google);
        when(rolesSistemaRepository.findByNombre("Jugador")).thenReturn(Optional.of(jugador));
        when(rolPermisoRepository.findByIdRolIdIn(any())).thenReturn(List.of());
        when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> {
            Usuario u = inv.getArgument(0);
            if (u.getId() == null) u.setId(42L);
            return u;
        });
    }

    @Test
    void googleLoginCreatesIncompletePlayerWhenEmailIsNew() {
        when(usuarioRepository.findByGoogleSub(google.sub())).thenReturn(Optional.empty());
        when(usuarioRepository.findByEmailIgnoreCase(google.email())).thenReturn(Optional.empty());

        JwtResponse res = authService.loginWithGoogle("id-token");

        ArgumentCaptor<Usuario> saved = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarioRepository).save(saved.capture());
        assertThat(saved.getValue().getGoogleSub()).isEqualTo("google-sub-1");
        assertThat(saved.getValue().getPasswordHash()).isNull();
        assertThat(saved.getValue().getNombre()).isEqualTo("Ana Pérez");
        assertThat(res.getPerfilCompleto()).isFalse();
        assertThat(res.getRoles()).containsExactly("Jugador");
        verify(usuarioRolRepository).save(any(UsuarioRol.class));
    }

    @Test
    void googleLoginLinksExistingAccountByEmail() {
        Usuario existing = Usuario.builder().id(7L).nombre("Ana").email("ana@example.com")
                .passwordHash("hash").activo(true).perfilCompleto(true).build();
        when(usuarioRepository.findByGoogleSub(google.sub())).thenReturn(Optional.empty());
        when(usuarioRepository.findByEmailIgnoreCase(google.email())).thenReturn(Optional.of(existing));
        when(usuarioRolRepository.findByIdUsuarioId(7L)).thenReturn(List.of(
                UsuarioRol.builder().id(new UsuarioRolId(7L, 3L)).usuario(existing).rol(jugador).build()));

        JwtResponse res = authService.loginWithGoogle("id-token");

        assertThat(existing.getGoogleSub()).isEqualTo("google-sub-1");
        assertThat(res.getId()).isEqualTo(7L);
        assertThat(res.getPerfilCompleto()).isTrue();
        verify(usuarioRolRepository, never()).save(any());
    }

    @Test
    void googleLoginFindsAccountBySub() {
        Usuario existing = Usuario.builder().id(8L).nombre("Ana").email("old@example.com")
                .googleSub("google-sub-1").activo(true).perfilCompleto(true).build();
        when(usuarioRepository.findByGoogleSub(google.sub())).thenReturn(Optional.of(existing));
        when(usuarioRolRepository.findByIdUsuarioId(8L)).thenReturn(List.of());

        JwtResponse res = authService.loginWithGoogle("id-token");

        assertThat(res.getId()).isEqualTo(8L);
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void googleLoginRejectsDisabledAccount() {
        Usuario disabled = Usuario.builder().id(9L).nombre("Ana").email("ana@example.com")
                .activo(false).build();
        when(usuarioRepository.findByGoogleSub(google.sub())).thenReturn(Optional.of(disabled));

        assertThatThrownBy(() -> authService.loginWithGoogle("id-token"))
                .isInstanceOf(DisabledException.class);
    }

    @Test
    void googleLoginRejectsEmailLinkedToAnotherGoogleIdentity() {
        Usuario other = Usuario.builder().id(10L).nombre("Ana").email("ana@example.com")
                .googleSub("different-sub").activo(true).build();
        when(usuarioRepository.findByGoogleSub(google.sub())).thenReturn(Optional.empty());
        when(usuarioRepository.findByEmailIgnoreCase(google.email())).thenReturn(Optional.of(other));

        assertThatThrownBy(() -> authService.loginWithGoogle("id-token"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void registerRejectsDuplicateEmailWithConflict() {
        RegisterRequest req = new RegisterRequest("Ana", "Ana@Example.com", "secret1", "ana", 10, List.of(), false);
        when(usuarioRepository.existsByEmailIgnoreCase("ana@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(req))
                .isInstanceOf(ConflictException.class);
        verify(usuarioRepository, never()).save(any());
    }
}
