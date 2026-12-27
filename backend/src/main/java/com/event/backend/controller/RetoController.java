package com.event.backend.controller;

import com.event.backend.dto.reto.RetoResponse;
import com.event.backend.service.RetoService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** El rival de los partidos entre grupos. */
@RestController
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ver_convocatorias')")
public class RetoController {

    private final RetoService retoService;

    @GetMapping("/api/convocatorias/{id}/reto")
    public ResponseEntity<RetoResponse> ver(@PathVariable Long id) {
        return ResponseEntity.ok(retoService.ver(id));
    }

    /** Quien organiza el partido le pide a un grupo que sea el rival. */
    @PostMapping("/api/convocatorias/{id}/reto/{grupoId}")
    public ResponseEntity<RetoResponse> retar(@PathVariable Long id, @PathVariable Long grupoId) {
        return ResponseEntity.ok(retoService.retar(id, grupoId));
    }

    @PostMapping("/api/convocatorias/{id}/reto/{grupoId}/aceptar")
    public ResponseEntity<RetoResponse> aceptar(@PathVariable Long id, @PathVariable Long grupoId) {
        return ResponseEntity.ok(retoService.aceptar(id, grupoId));
    }

    /** El rival dice que no o se baja, o quien organiza lo retira. */
    @DeleteMapping("/api/convocatorias/{id}/reto/{grupoId}")
    public ResponseEntity<Void> retirar(@PathVariable Long id, @PathVariable Long grupoId) {
        retoService.retirar(id, grupoId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/retos/pendientes")
    public ResponseEntity<List<RetoResponse.Pendiente>> pendientes() {
        return ResponseEntity.ok(retoService.pendientes());
    }

    @GetMapping("/api/retos/rivales")
    public ResponseEntity<List<RetoResponse.Rival>> rivales(@RequestParam(defaultValue = "") String q) {
        return ResponseEntity.ok(retoService.buscarRivales(q));
    }
}
