package com.event.backend.config;

import com.event.backend.service.VotacionHorarioService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** Cierra cada minuto las votaciones de horario cuyo plazo terminó (y crea la convocatoria si toca). */
@Component
@RequiredArgsConstructor
@Slf4j
public class VotacionScheduler {

    private final VotacionHorarioService votacionHorarioService;

    @Scheduled(fixedRate = 60000)
    public void cerrarVotacionesVencidas() {
        for (Long id : votacionHorarioService.idsPorCerrar(LocalDateTime.now())) {
            try {
                votacionHorarioService.cerrarVencida(id);
            } catch (RuntimeException e) {
                log.error("No se pudo cerrar la votación {}", id, e);
            }
        }
    }
}
