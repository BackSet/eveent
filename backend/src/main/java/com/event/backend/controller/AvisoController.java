package com.event.backend.controller;

import com.event.backend.dto.aviso.AvisoRequest;
import com.event.backend.dto.aviso.EnteradoRequest;
import com.event.backend.dto.aviso.InformacionPartidoResponse;
import com.event.backend.dto.aviso.PartidoPendienteResponse;
import com.event.backend.dto.regla.ReglaResponse;
import com.event.backend.dto.regla.ReglasRequest;
import com.event.backend.service.AvisoService;
import com.event.backend.service.ReglaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Reglas y avisos de los partidos. Quién puede cambiarlos se decide por partido en el servicio. */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ver_convocatorias')")
public class AvisoController {

    private final AvisoService avisoService;
    private final ReglaService reglaService;

    @GetMapping("/convocatorias/{id}/informacion")
    public ResponseEntity<InformacionPartidoResponse> informacion(@PathVariable Long id) {
        return ResponseEntity.ok(avisoService.informacion(id));
    }

    @PutMapping("/convocatorias/{id}/reglas")
    public ResponseEntity<InformacionPartidoResponse> guardarReglas(@PathVariable Long id, @Valid @RequestBody ReglasRequest request) {
        return ResponseEntity.ok(avisoService.guardarReglas(id, request.getReglas()));
    }

    @PostMapping("/convocatorias/{id}/avisos")
    public ResponseEntity<InformacionPartidoResponse> publicar(@PathVariable Long id, @Valid @RequestBody AvisoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(avisoService.publicar(id, request));
    }

    @DeleteMapping("/convocatorias/{id}/avisos/{avisoId}")
    public ResponseEntity<InformacionPartidoResponse> eliminar(@PathVariable Long id, @PathVariable Long avisoId) {
        return ResponseEntity.ok(avisoService.eliminar(id, avisoId));
    }

    @PostMapping("/convocatorias/{id}/enterado")
    public ResponseEntity<InformacionPartidoResponse> enterado(@PathVariable Long id, @RequestBody(required = false) EnteradoRequest request) {
        return ResponseEntity.ok(avisoService.marcarLeido(id, request != null ? request.getHasta() : null));
    }

    @GetMapping("/avisos/pendientes")
    public ResponseEntity<List<PartidoPendienteResponse>> pendientes() {
        return ResponseEntity.ok(avisoService.pendientes());
    }

    @GetMapping("/reglas/usadas")
    public ResponseEntity<List<ReglaResponse>> usadas() {
        return ResponseEntity.ok(reglaService.usadas());
    }
}
