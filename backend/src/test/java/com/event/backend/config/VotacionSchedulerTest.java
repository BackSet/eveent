package com.event.backend.config;

import com.event.backend.service.VotacionHorarioService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VotacionSchedulerTest {

    @Mock VotacionHorarioService votacionHorarioService;
    @InjectMocks VotacionScheduler scheduler;

    @Test
    void cierraLasVencidasAunqueUnaFalle() {
        when(votacionHorarioService.idsPorCerrar(any())).thenReturn(List.of(1L, 2L));
        doThrow(new RuntimeException("boom")).when(votacionHorarioService).cerrarVencida(1L);

        scheduler.cerrarVotacionesVencidas();

        verify(votacionHorarioService).cerrarVencida(1L);
        verify(votacionHorarioService).cerrarVencida(2L);
    }
}
