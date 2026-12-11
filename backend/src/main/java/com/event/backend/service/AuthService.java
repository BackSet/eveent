package com.event.backend.service;

import com.event.backend.dto.JwtResponse;
import com.event.backend.dto.LoginRequest;
import com.event.backend.dto.RegisterRequest;
import com.event.backend.dto.auth.CompleteProfileRequest;
import com.event.backend.exception.ConflictException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.*;
import com.event.backend.repository.PosicionesDeporteRepository;
import com.event.backend.repository.RolPermisoRepository;
import com.event.backend.repository.RolesSistemaRepository;
import com.event.backend.repository.UsuarioPosicionRepository;
import com.event.backend.repository.UsuarioRepository;
import com.event.backend.repository.UsuarioRolRepository;
import com.event.backend.security.GoogleTokenVerifier;
import com.event.backend.security.JwtUtil;
import com.event.backend.security.SecurityService;
import com.event.backend.security.UserDetailsImpl;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    static final String ROL_JUGADOR = "Jugador";
    static final String ROL_ORGANIZADOR = "Organizador";

    private final UsuarioRepository usuarioRepository;
    private final RolesSistemaRepository rolesSistemaRepository;
    private final UsuarioRolRepository usuarioRolRepository;
    private final RolPermisoRepository rolPermisoRepository;
    private final UsuarioPosicionRepository usuarioPosicionRepository;
    private final PosicionesDeporteRepository posicionesDeporteRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtUtil jwtUtil;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final SecurityService securityService;

    @Transactional
    public JwtResponse register(RegisterRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        String username = request.getUsername().trim();
        if (usuarioRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("El correo ya está registrado. Inicia sesión o usa otro correo.");
        }
        if (usuarioRepository.existsByUsername(username)) {
            throw new ConflictException("El nombre de usuario ya está en uso. Prueba con otro.");
        }

        Usuario usuario = usuarioRepository.save(Usuario.builder()
                .nombre(request.getNombre().trim())
                .email(email)
                .username(username)
                .numeroCamiseta(request.getNumeroCamiseta())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .activo(true)
                .perfilCompleto(true)
                .build());

        if (!request.isRegisterAsOrganizador()) {
            savePositions(usuario, request.getPosicionIds());
        }
        RolesSistema rol = assignRole(usuario, request.isRegisterAsOrganizador() ? ROL_ORGANIZADOR : ROL_JUGADOR);
        return buildJwtResponse(usuario, List.of(rol));
    }

    public JwtResponse login(LoginRequest request) {
        Authentication auth = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail().trim(), request.getPassword()));

        var userDetails = (UserDetailsImpl) auth.getPrincipal();
        Usuario usuario = usuarioRepository.findById(userDetails.getId())
                .orElseThrow(() -> new NotFoundException("Usuario no encontrado"));

        return JwtResponse.builder()
                .token(jwtUtil.generateToken(userDetails.getEmail()))
                .id(userDetails.getId())
                .email(userDetails.getEmail())
                .nombre(userDetails.getNombre())
                .username(usuario.getUsername())
                .roles(userDetails.getRoles())
                .permissions(userDetails.getPermissions())
                .perfilCompleto(!Boolean.FALSE.equals(usuario.getPerfilCompleto()))
                .build();
    }

    /**
     * Inicia sesión con un ID token de Google. Si la cuenta no existe se crea como Jugador
     * con el perfil incompleto (falta usuario y dorsal); si existe por correo, se vincula.
     */
    @Transactional
    @CacheEvict(value = "userDetails", allEntries = true)
    public JwtResponse loginWithGoogle(String idToken) {
        GoogleTokenVerifier.GoogleUser google = googleTokenVerifier.verify(idToken);

        Usuario usuario = usuarioRepository.findByGoogleSub(google.sub())
                .or(() -> usuarioRepository.findByEmailIgnoreCase(google.email()))
                .orElse(null);

        if (usuario == null) {
            String nombre = (google.nombre() != null && !google.nombre().isBlank())
                    ? google.nombre().trim()
                    : google.email().substring(0, google.email().indexOf('@'));
            usuario = usuarioRepository.save(Usuario.builder()
                    .nombre(truncate(nombre, 100))
                    .email(google.email())
                    .googleSub(google.sub())
                    .activo(true)
                    .perfilCompleto(false)
                    .build());
            RolesSistema rol = assignRole(usuario, ROL_JUGADOR);
            log.info("Cuenta creada con Google para usuario id={}", usuario.getId());
            return buildJwtResponse(usuario, List.of(rol));
        }

        if (!Boolean.TRUE.equals(usuario.getActivo())) {
            throw new DisabledException("Cuenta desactivada");
        }
        if (usuario.getGoogleSub() == null) {
            usuario.setGoogleSub(google.sub());
            usuario.setFechaActualizacion(LocalDateTime.now());
            usuario = usuarioRepository.save(usuario);
        } else if (!usuario.getGoogleSub().equals(google.sub())) {
            // El correo coincide pero la cuenta ya está vinculada a otra identidad de Google.
            throw new ConflictException("Este correo ya está vinculado a otra cuenta de Google.");
        }

        List<RolesSistema> roles = usuarioRolRepository.findByIdUsuarioId(usuario.getId()).stream()
                .map(UsuarioRol::getRol)
                .toList();
        return buildJwtResponse(usuario, roles);
    }

    /** Completa usuario, dorsal y posiciones de una cuenta creada con Google. */
    @Transactional
    @CacheEvict(value = "userDetails", allEntries = true)
    public JwtResponse completeProfile(CompleteProfileRequest request) {
        Usuario usuario = securityService.getCurrentUser();
        String username = request.getUsername().trim();

        usuarioRepository.findByUsername(username)
                .filter(other -> !other.getId().equals(usuario.getId()))
                .ifPresent(other -> {
                    throw new ConflictException("El nombre de usuario ya está en uso. Prueba con otro.");
                });

        usuario.setUsername(username);
        usuario.setNumeroCamiseta(request.getNumeroCamiseta());
        usuario.setPerfilCompleto(true);
        usuario.setFechaActualizacion(LocalDateTime.now());
        Usuario saved = usuarioRepository.save(usuario);

        if (request.getPosicionIds() != null && !request.getPosicionIds().isEmpty()) {
            usuarioPosicionRepository.deleteAll(usuarioPosicionRepository.findByUsuarioId(saved.getId()));
            usuarioPosicionRepository.flush();
            savePositions(saved, request.getPosicionIds());
        }

        List<RolesSistema> roles = usuarioRolRepository.findByIdUsuarioId(saved.getId()).stream()
                .map(UsuarioRol::getRol)
                .toList();
        return buildJwtResponse(saved, roles);
    }

    /** La prioridad sigue el orden de selección, contada por deporte (1 = principal). */
    private void savePositions(Usuario usuario, List<Long> posicionIds) {
        if (posicionIds == null || posicionIds.isEmpty()) {
            return;
        }
        Map<Long, Integer> nextPriorityBySport = new HashMap<>();
        List<UsuarioPosicion> userPositions = new LinkedHashSet<>(posicionIds).stream()
                .map(posId -> {
                    PosicionesDeporte posicion = posicionesDeporteRepository.findById(posId)
                            .orElseThrow(() -> new NotFoundException("Posición no encontrada con id: " + posId));
                    Long sportId = posicion.getDeporte().getId();
                    int priority = nextPriorityBySport.merge(sportId, 1, Integer::sum);
                    return UsuarioPosicion.builder()
                            .id(new UsuarioPosicionId(usuario.getId(), posicion.getId()))
                            .usuario(usuario)
                            .posicion(posicion)
                            .prioridad(priority)
                            .build();
                })
                .toList();
        usuarioPosicionRepository.saveAll(userPositions);
    }

    private RolesSistema assignRole(Usuario usuario, String rolNombre) {
        RolesSistema rol = rolesSistemaRepository.findByNombre(rolNombre)
                .orElseGet(() -> rolesSistemaRepository.save(RolesSistema.builder().nombre(rolNombre).build()));
        usuarioRolRepository.save(UsuarioRol.builder()
                .id(new UsuarioRolId(usuario.getId(), rol.getId()))
                .usuario(usuario)
                .rol(rol)
                .build());
        return rol;
    }

    private JwtResponse buildJwtResponse(Usuario usuario, List<RolesSistema> roles) {
        List<Long> rolIds = roles.stream().map(RolesSistema::getId).toList();
        List<String> permissions = rolIds.isEmpty() ? List.of() : rolPermisoRepository.findByIdRolIdIn(rolIds).stream()
                .map(rp -> rp.getPermiso().getClave())
                .distinct()
                .toList();

        return JwtResponse.builder()
                .token(jwtUtil.generateToken(usuario.getEmail()))
                .id(usuario.getId())
                .email(usuario.getEmail())
                .nombre(usuario.getNombre())
                .username(usuario.getUsername())
                .roles(roles.stream().map(RolesSistema::getNombre).toList())
                .permissions(permissions)
                .perfilCompleto(!Boolean.FALSE.equals(usuario.getPerfilCompleto()))
                .build();
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
