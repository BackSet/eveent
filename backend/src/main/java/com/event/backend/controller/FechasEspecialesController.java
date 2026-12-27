package com.event.backend.controller;

import com.event.backend.dto.celebracion.FechasEspecialesResponse;
import com.event.backend.dto.celebracion.PartidoCercanoResponse;
import com.event.backend.service.FechasEspecialesService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/** Fechas especiales de mis grupos. Celebrarlas se guarda como cualquier otra cuenta, en CuentaController. */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ver_grupos') or hasAuthority('ver_convocatorias')")
public class FechasEspecialesController {

    private final FechasEspecialesService fechasEspecialesService;

    @GetMapping("/fechas-especiales")
    public ResponseEntity<FechasEspecialesResponse> proximas(@RequestParam(required = false) Long grupoId) {
        return ResponseEntity.ok(fechasEspecialesService.proximas(grupoId));
    }

    @GetMapping("/convocatorias/{id}/fechas-especiales")
    public ResponseEntity<List<FechasEspecialesResponse.Fecha>> sinCelebrarEn(@PathVariable Long id) {
        return ResponseEntity.ok(fechasEspecialesService.sinCelebrarEn(id));
    }

    /** El partido en el que se puede celebrar un día; sin cuerpo si no hay ninguno cerca. */
    @GetMapping("/grupos/{grupoId}/partido-cercano")
    public ResponseEntity<PartidoCercanoResponse> partidoCercano(@PathVariable Long grupoId, @RequestParam LocalDate fecha,
                                                                 @RequestParam(required = false) Long homenajeadoId,
                                                                 @RequestParam(required = false) Long convocatoriaId) {
        return fechasEspecialesService.partidoCercano(grupoId, fecha, homenajeadoId, convocatoriaId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }
}
