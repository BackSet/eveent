package com.event.backend.controller;

import com.event.backend.dto.cumpleanos.CumpleanosResponse;
import com.event.backend.service.CumpleanosService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Cumpleaños de la gente de mis grupos. El festejo se cobra como cualquier otra cuenta, en CuentaController. */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ver_grupos') or hasAuthority('ver_convocatorias')")
public class CumpleanosController {

    private final CumpleanosService cumpleanosService;

    @GetMapping("/cumpleanos")
    public ResponseEntity<List<CumpleanosResponse>> proximos() {
        return ResponseEntity.ok(cumpleanosService.proximos());
    }

    @GetMapping("/convocatorias/{id}/cumpleanos")
    public ResponseEntity<List<CumpleanosResponse>> dePartido(@PathVariable Long id) {
        return ResponseEntity.ok(cumpleanosService.dePartido(id));
    }
}
