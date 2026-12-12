package com.event.backend.service;

import com.event.backend.model.*;
import com.event.backend.repository.AsistenciaRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.Mockito.verify;

/** Inscripción al resolver una votación: votantes del horario ganador confirmados, el resto del grupo pendiente. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AsistenciaVotacionTest {

    @Mock AsistenciaRepository asistenciaRepository;
    @Mock AutoAceptacionService autoAceptacionService;

    @InjectMocks AsistenciaService service;

    @Test
    @SuppressWarnings("unchecked")
    void confirmaVotantesHastaElCupoYDejaPendientesALosDemas() {
        Usuario ana = Usuario.builder().id(1L).nombre("Ana").build();
        Usuario beto = Usuario.builder().id(2L).nombre("Beto").build();
        Usuario caro = Usuario.builder().id(3L).nombre("Caro").build();
        Usuario dani = Usuario.builder().id(4L).nombre("Dani")
                .fechaFinSuspension(LocalDateTime.now().plusDays(1)).build();
        Usuario eva = Usuario.builder().id(5L).nombre("Eva").build();
        Convocatoria conv = Convocatoria.builder().id(9L).cupoMaximo(2).build();

        service.registrarDesdeVotacion(conv,
                List.of(new AsistenciaService.VotanteGanador(beto, null),
                        new AsistenciaService.VotanteGanador(dani, null),
                        new AsistenciaService.VotanteGanador(null, "Invitado"),
                        new AsistenciaService.VotanteGanador(caro, null)),
                List.of(ana, beto, caro, dani, eva),
                ana);

        ArgumentCaptor<List<Asistencia>> captor = ArgumentCaptor.forClass(List.class);
        verify(asistenciaRepository).saveAll(captor.capture());
        assertThat(captor.getValue())
                .extracting(a -> a.getUsuario() != null ? a.getUsuario().getNombre() : a.getNombreExterno(),
                        Asistencia::getEstado)
                .containsExactly(
                        tuple("Beto", EstadoAsistencia.ASISTIRE),
                        tuple("Dani", EstadoAsistencia.PENDIENTE),
                        tuple("Invitado", EstadoAsistencia.ASISTIRE),
                        tuple("Caro", EstadoAsistencia.LISTA_ESPERA),
                        tuple("Ana", EstadoAsistencia.PENDIENTE),
                        tuple("Eva", EstadoAsistencia.PENDIENTE));
        Asistencia invitado = captor.getValue().get(2);
        assertThat(invitado.getInvitadoPor()).isEqualTo(ana);
    }
}
