package com.event.backend.controller;

import com.event.backend.dto.grupo.GrupoRequest;
import com.event.backend.dto.grupo.GrupoResponse;
import com.event.backend.dto.grupo.GrupoMiembroResponse;
import com.event.backend.dto.grupo.SolicitudGrupoResponse;
import com.event.backend.dto.regla.ReglaResponse;
import com.event.backend.dto.regla.ReglasRequest;
import com.event.backend.service.GrupoService;
import com.event.backend.service.ReglaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/grupos")
@RequiredArgsConstructor
public class GrupoController {

    private final GrupoService grupoService;
    private final ReglaService reglaService;

    @GetMapping
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<List<GrupoResponse>> findAll() {
        return ResponseEntity.ok(grupoService.findAll());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<GrupoResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(grupoService.findById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('crear_grupos')")
    public ResponseEntity<GrupoResponse> create(@Valid @RequestBody GrupoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(grupoService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('editar_grupos', 'crear_grupos')")
    public ResponseEntity<GrupoResponse> update(@PathVariable Long id, @Valid @RequestBody GrupoRequest request) {
        return ResponseEntity.ok(grupoService.update(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('eliminar_grupos', 'crear_grupos')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        grupoService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/reglas")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<List<ReglaResponse>> findReglas(@PathVariable Long id) {
        grupoService.assertPuedeVer(id);
        return ResponseEntity.ok(reglaService.deGrupo(id));
    }

    @PutMapping("/{id}/reglas")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<List<ReglaResponse>> guardarReglas(@PathVariable Long id, @Valid @RequestBody ReglasRequest request) {
        return ResponseEntity.ok(reglaService.guardarDeGrupo(grupoService.cargarGestionable(id), request.getReglas()));
    }

    @GetMapping("/solicitudes/pendientes")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<List<SolicitudGrupoResponse>> findSolicitudesPendientes() {
        return ResponseEntity.ok(grupoService.findSolicitudesPendientesGestionadas());
    }

    @GetMapping("/{grupoId}/solicitudes")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<List<SolicitudGrupoResponse>> findSolicitudes(@PathVariable Long grupoId) {
        return ResponseEntity.ok(grupoService.findSolicitudes(grupoId));
    }

    @PutMapping("/solicitudes/{solicitudId}")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<SolicitudGrupoResponse> resolverSolicitud(@PathVariable Long solicitudId,
                                                                    @RequestParam boolean aprobar) {
        return ResponseEntity.ok(grupoService.resolverSolicitud(solicitudId, aprobar));
    }

    @GetMapping("/{grupoId}/jugadores")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<List<GrupoMiembroResponse>> findJugadores(@PathVariable Long grupoId) {
        return ResponseEntity.ok(grupoService.findJugadores(grupoId));
    }

    @PostMapping("/{grupoId}/jugadores/{usuarioId}")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<GrupoResponse> addJugador(@PathVariable Long grupoId, @PathVariable Long usuarioId) {
        return ResponseEntity.ok(grupoService.addJugador(grupoId, usuarioId));
    }

    @DeleteMapping("/{grupoId}/jugadores/{usuarioId}")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<GrupoResponse> removeJugador(@PathVariable Long grupoId, @PathVariable Long usuarioId) {
        return ResponseEntity.ok(grupoService.removeJugador(grupoId, usuarioId));
    }

    @PostMapping("/{grupoId}/organizadores/{usuarioId}")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<GrupoResponse> assignOrganizador(@PathVariable Long grupoId, @PathVariable Long usuarioId) {
        return ResponseEntity.ok(grupoService.assignOrganizador(grupoId, usuarioId));
    }

    @DeleteMapping("/{grupoId}/organizadores/{usuarioId}")
    @PreAuthorize("hasAuthority('ver_grupos')")
    public ResponseEntity<GrupoResponse> removeOrganizador(@PathVariable Long grupoId, @PathVariable Long usuarioId) {
        return ResponseEntity.ok(grupoService.removeOrganizador(grupoId, usuarioId));
    }
}
