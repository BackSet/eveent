package com.event.backend.controller;

import com.event.backend.dto.JwtResponse;
import com.event.backend.dto.auth.CompleteProfileRequest;
import com.event.backend.service.AuthService;

import com.event.backend.dto.usuario.AutoAceptacionRequest;
import com.event.backend.dto.usuario.AutoAceptacionResponse;
import com.event.backend.dto.usuario.ContrasenaTemporalResponse;
import com.event.backend.dto.usuario.PasswordChangeRequest;
import com.event.backend.dto.usuario.SuspensionRequest;
import com.event.backend.dto.usuario.UsuarioProfileRequest;
import com.event.backend.dto.usuario.UsuarioResponse;
import com.event.backend.dto.usuario.UsuarioRoleRequest;
import com.event.backend.dto.usuario.UsuarioPosicionDto;
import com.event.backend.model.RolesSistema;
import com.event.backend.repository.RolesSistemaRepository;
import com.event.backend.service.UsuarioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/usuarios")
@RequiredArgsConstructor
public class UsuarioController {

    private final UsuarioService usuarioService;
    private final RolesSistemaRepository rolesSistemaRepository;
    private final AuthService authService;

    @GetMapping
    @PreAuthorize("hasAnyAuthority('ver_usuarios', 'crear_usuarios', 'editar_usuarios', 'dar_baja_usuarios')")
    public ResponseEntity<List<UsuarioResponse>> findAll() {
        return ResponseEntity.ok(usuarioService.findAll());
    }

    /** Buscador ligero para organizadores: armar grupos e invitar a eventos sin exponer el listado completo. */
    @GetMapping("/buscar")
    @PreAuthorize("hasAnyAuthority('crear_grupos', 'crear_convocatorias', 'editar_grupos', 'ver_usuarios')")
    public ResponseEntity<List<com.event.backend.dto.usuario.UsuarioBusquedaResponse>> buscar(@RequestParam(name = "q", required = false) String q) {
        return ResponseEntity.ok(usuarioService.buscar(q));
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAnyAuthority('ver_roles', 'gestionar_roles')")
    public ResponseEntity<List<RolesSistema>> findAllRoles() {
        return ResponseEntity.ok(rolesSistemaRepository.findAll());
    }

    @GetMapping("/me")
    public ResponseEntity<UsuarioResponse> getCurrentProfile() {
        return ResponseEntity.ok(usuarioService.getCurrentProfile());
    }

    @PutMapping("/me")
    public ResponseEntity<UsuarioResponse> updateProfile(@Valid @RequestBody UsuarioProfileRequest request) {
        return ResponseEntity.ok(usuarioService.updateProfile(request));
    }

    /** Paso final de las cuentas creadas con Google: usuario, dorsal y posiciones. */
    @PostMapping("/me/completar-perfil")
    public ResponseEntity<JwtResponse> completeProfile(@Valid @RequestBody CompleteProfileRequest request) {
        return ResponseEntity.ok(authService.completeProfile(request));
    }

    @PostMapping("/me/password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody PasswordChangeRequest request) {
        usuarioService.changePassword(request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me/posiciones")
    public ResponseEntity<List<UsuarioPosicionDto>> getCurrentUserPosiciones() {
        return ResponseEntity.ok(usuarioService.getCurrentUserPosiciones());
    }

    @PutMapping("/me/posiciones")
    public ResponseEntity<List<UsuarioPosicionDto>> updateCurrentUserPosiciones(@RequestBody List<UsuarioPosicionDto> positionsDto) {
        return ResponseEntity.ok(usuarioService.updateCurrentUserPosiciones(positionsDto));
    }

    @GetMapping("/me/auto-aceptacion")
    public ResponseEntity<AutoAceptacionResponse> getAutoAceptacion() {
        return ResponseEntity.ok(usuarioService.getAutoAceptacionConfig());
    }

    @PutMapping("/me/auto-aceptacion")
    public ResponseEntity<AutoAceptacionResponse> updateAutoAceptacion(@Valid @RequestBody AutoAceptacionRequest request) {
        return ResponseEntity.ok(usuarioService.updateAutoAceptacionConfig(request));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('ver_usuarios', 'crear_usuarios', 'editar_usuarios', 'dar_baja_usuarios', 'ver_grupos')")
    public ResponseEntity<UsuarioResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(usuarioService.findById(id));
    }

    @PutMapping("/roles")
    @PreAuthorize("hasAuthority('gestionar_roles')")
    public ResponseEntity<UsuarioResponse> updateUserRoles(@Valid @RequestBody UsuarioRoleRequest request) {
        return ResponseEntity.ok(usuarioService.updateUserRoles(request));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('crear_usuarios')")
    public ResponseEntity<ContrasenaTemporalResponse> create(@Valid @RequestBody UsuarioResponse request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(usuarioService.create(request));
    }

    /** Quien puede repartir roles ya manda sobre cualquier cuenta; con menos permisos se podría tomar la de un administrador. */
    @PostMapping("/{id}/contrasena-temporal")
    @PreAuthorize("hasAuthority('gestionar_roles')")
    public ResponseEntity<ContrasenaTemporalResponse> generarContrasenaTemporal(@PathVariable Long id) {
        return ResponseEntity.ok(usuarioService.generarContrasenaTemporal(id));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('editar_usuarios')")
    public ResponseEntity<UsuarioResponse> update(@PathVariable Long id, @Valid @RequestBody UsuarioResponse request) {
        return ResponseEntity.ok(usuarioService.update(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('dar_baja_usuarios')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        usuarioService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/toggle-activo")
    @PreAuthorize("hasAuthority('dar_baja_usuarios')")
    public ResponseEntity<UsuarioResponse> toggleActivo(@PathVariable Long id) {
        return ResponseEntity.ok(usuarioService.toggleActivo(id));
    }

    @PostMapping("/{id}/suspender")
    @PreAuthorize("hasAuthority('suspender_jugadores')")
    public ResponseEntity<UsuarioResponse> suspender(@PathVariable Long id, @Valid @RequestBody SuspensionRequest request) {
        return ResponseEntity.ok(usuarioService.suspender(id, request));
    }

    @PostMapping("/{id}/levantar-suspension")
    @PreAuthorize("hasAuthority('suspender_jugadores')")
    public ResponseEntity<UsuarioResponse> levantarSuspension(@PathVariable Long id) {
        return ResponseEntity.ok(usuarioService.levantarSuspension(id));
    }
}