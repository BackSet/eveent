package com.event.backend.controller;

import com.event.backend.dto.votacion.*;
import com.event.backend.service.VotacionHorarioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/votaciones")
@RequiredArgsConstructor
public class VotacionHorarioController {

    private final VotacionHorarioService votacionHorarioService;

    @PostMapping
    @PreAuthorize("hasAuthority('crear_convocatorias')")
    public ResponseEntity<VotacionResponse> crear(@Valid @RequestBody VotacionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(votacionHorarioService.crear(request));
    }

    @GetMapping
    public ResponseEntity<List<VotacionResponse>> listar() {
        return ResponseEntity.ok(votacionHorarioService.listar());
    }

    @GetMapping("/{id}")
    public ResponseEntity<VotacionResponse> obtener(@PathVariable Long id) {
        return ResponseEntity.ok(votacionHorarioService.obtener(id));
    }

    @PutMapping("/{id}/voto")
    public ResponseEntity<VotacionResponse> votar(@PathVariable Long id, @Valid @RequestBody VotoRequest request) {
        return ResponseEntity.ok(votacionHorarioService.votar(id, request.getOpcionIds()));
    }

    @PostMapping("/{id}/cerrar")
    public ResponseEntity<VotacionResponse> cerrar(@PathVariable Long id) {
        return ResponseEntity.ok(votacionHorarioService.cerrar(id));
    }

    @PostMapping("/{id}/resolver")
    public ResponseEntity<VotacionResponse> resolver(@PathVariable Long id, @Valid @RequestBody ResolverVotacionRequest request) {
        return ResponseEntity.ok(votacionHorarioService.resolver(id, request.getOpcionId()));
    }

    @PostMapping("/{id}/cancelar")
    public ResponseEntity<VotacionResponse> cancelar(@PathVariable Long id) {
        return ResponseEntity.ok(votacionHorarioService.cancelar(id));
    }

    // ── Enlace público (sin cuenta) ──────────────────────────────────────

    @GetMapping("/publica/{token}")
    public ResponseEntity<VotacionResponse> obtenerPublica(@PathVariable String token) {
        return ResponseEntity.ok(votacionHorarioService.obtenerPublica(token));
    }

    @PostMapping("/publica/{token}/voto")
    public ResponseEntity<VotacionResponse> votarPublico(@PathVariable String token, @Valid @RequestBody VotoPublicoRequest request) {
        return ResponseEntity.ok(votacionHorarioService.votarPublico(token, request));
    }
}
