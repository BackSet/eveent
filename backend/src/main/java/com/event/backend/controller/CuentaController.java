package com.event.backend.controller;

import com.event.backend.dto.cuenta.*;
import com.event.backend.service.CuentaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Cuentas y caja chica de los grupos. Quién puede cambiarlas se decide por grupo en el servicio. */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ver_grupos') or hasAuthority('ver_convocatorias')")
public class CuentaController {

    private final CuentaService cuentaService;

    @GetMapping("/grupos/{grupoId}/cuentas")
    public ResponseEntity<CuentasResponse> ver(@PathVariable Long grupoId) {
        return ResponseEntity.ok(cuentaService.ver(grupoId));
    }

    @PutMapping("/grupos/{grupoId}/cuentas")
    public ResponseEntity<CuentasResponse> activar(@PathVariable Long grupoId, @Valid @RequestBody ActivarCuentasRequest request) {
        return ResponseEntity.ok(cuentaService.activar(grupoId, request.getActivas()));
    }

    @PostMapping("/grupos/{grupoId}/cuentas/movimientos")
    public ResponseEntity<CuentasResponse> anotarMovimiento(@PathVariable Long grupoId, @Valid @RequestBody MovimientoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(cuentaService.anotarMovimiento(grupoId, request));
    }

    @DeleteMapping("/cuentas/movimientos/{id}")
    public ResponseEntity<CuentasResponse> eliminarMovimiento(@PathVariable Long id) {
        return ResponseEntity.ok(cuentaService.eliminarMovimiento(id));
    }

    @PostMapping("/grupos/{grupoId}/cuentas/cobros")
    public ResponseEntity<CobroResponse> crear(@PathVariable Long grupoId, @Valid @RequestBody CobroRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(cuentaService.crear(grupoId, request));
    }

    @GetMapping("/cuentas/cobros/{id}")
    public ResponseEntity<CobroResponse> verCobro(@PathVariable Long id) {
        return ResponseEntity.ok(cuentaService.verCobro(id));
    }

    @PutMapping("/cuentas/cobros/{id}")
    public ResponseEntity<CobroResponse> actualizar(@PathVariable Long id, @Valid @RequestBody CobroRequest request) {
        return ResponseEntity.ok(cuentaService.actualizar(id, request));
    }

    @DeleteMapping("/cuentas/cobros/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        cuentaService.eliminar(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/cuentas/cobros/{id}/pagos")
    public ResponseEntity<CobroResponse> anotarPagos(@PathVariable Long id, @Valid @RequestBody PagosRequest request) {
        return ResponseEntity.ok(cuentaService.anotarPagos(id, request.getPagos()));
    }

    @PostMapping("/cuentas/cobros/{id}/cerrar")
    public ResponseEntity<CobroResponse> cerrar(@PathVariable Long id, @Valid @RequestBody(required = false) CerrarCobroRequest request) {
        return ResponseEntity.ok(cuentaService.cerrar(id, request != null ? request.getCosto() : null));
    }

    @PostMapping("/cuentas/cobros/{id}/reabrir")
    public ResponseEntity<CobroResponse> reabrir(@PathVariable Long id) {
        return ResponseEntity.ok(cuentaService.reabrir(id));
    }

    @GetMapping("/convocatorias/{id}/cuenta")
    public ResponseEntity<CuentaPartidoResponse> dePartido(@PathVariable Long id) {
        return ResponseEntity.ok(cuentaService.dePartido(id));
    }

    @GetMapping("/cuentas/pendientes")
    public ResponseEntity<List<CobroResponse>> pendientes() {
        return ResponseEntity.ok(cuentaService.pendientes());
    }
}
