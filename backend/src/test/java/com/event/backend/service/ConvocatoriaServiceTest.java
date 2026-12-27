package com.event.backend.service;

import com.event.backend.dto.convocatoria.ConvocatoriaRequest;
import com.event.backend.dto.convocatoria.ConvocatoriaResponse;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.Usuario;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ConvocatoriaServiceTest {

    @Mock private ConvocatoriaRepository convocatoriaRepository;
    @Mock private AsistenciaRepository asistenciaRepository;
    @Mock private SecurityService securityService;
    @Mock private ConvocatoriaAccessService convocatoriaAccessService;
    @Mock private ConvocatoriaGrupoEquipoService convocatoriaGrupoEquipoService;
    @Mock private ReglaService reglaService;
    @Mock private AvisoService avisoService;
    @Mock private CajaService cajaService;
    @Mock private RetoService retoService;
    @Mock private CupoService cupoService;
    @Mock private AsistenciaService asistenciaService;

    @InjectMocks private ConvocatoriaService convocatoriaService;

    private static Convocatoria convocatoria(Long id) {
        return Convocatoria.builder()
                .id(id)
                .titulo("Partido " + id)
                .estado(EstadoConvocatoria.ABIERTA)
                .creadoPor(Usuario.builder().id(1L).nombre("Lucía").build())
                .build();
    }

    @Test
    void laListaIncluyeCuantosVanYLaRespuestaDeQuienConsulta() {
        when(securityService.getCurrentUserId()).thenReturn(7L);
        when(convocatoriaRepository.findByCreadoPorId(1L)).thenReturn(List.of(convocatoria(10L), convocatoria(11L)));
        when(asistenciaRepository.countByConvocatoriaIdsAndEstado(List.of(10L, 11L), EstadoAsistencia.ASISTIRE))
                .thenReturn(List.<Object[]>of(new Object[]{10L, 9L}));
        when(asistenciaRepository.findRespuestasDeUsuario(List.of(10L, 11L), 7L))
                .thenReturn(List.<Object[]>of(new Object[]{11L, 55L, EstadoAsistencia.NO_ASISTIRE}));

        List<ConvocatoriaResponse> lista = convocatoriaService.findByCreador(1L);

        assertThat(lista.get(0).getConfirmados()).isEqualTo(9L);
        assertThat(lista.get(0).getMiEstado()).isNull();
        assertThat(lista.get(1).getConfirmados()).isZero();
        assertThat(lista.get(1).getMiEstado()).isEqualTo(EstadoAsistencia.NO_ASISTIRE);
        assertThat(lista.get(1).getMiAsistenciaId()).isEqualTo(55L);
    }

    @Test
    void cambiarHoraOLugarDeUnPartidoPublicadoGeneraUnAviso() {
        LocalDateTime antes = LocalDateTime.now().plusDays(3).withHour(20).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime nueva = antes.plusMinutes(30);
        Convocatoria c = convocatoria(10L);
        c.setFechaHora(antes);
        c.setLugar("Cancha norte");
        when(convocatoriaRepository.findById(10L)).thenReturn(Optional.of(c));
        when(convocatoriaRepository.save(c)).thenReturn(c);
        when(securityService.getCurrentUserId()).thenReturn(1L);
        when(convocatoriaAccessService.canEdit(c, 1L)).thenReturn(true);

        // Guardar sin tocar hora ni lugar no avisa.
        convocatoriaService.update(10L, ConvocatoriaRequest.builder().titulo("Otro").fechaHora(antes).lugar("Cancha norte ").build());
        verify(avisoService, never()).avisarCambio(any(), any());

        convocatoriaService.update(10L, ConvocatoriaRequest.builder().fechaHora(nueva).lugar("Cancha sur").build());
        ArgumentCaptor<String> texto = ArgumentCaptor.forClass(String.class);
        verify(avisoService).avisarCambio(eq(c), texto.capture());
        assertThat(texto.getValue()).contains("a las 20:30").contains("Cancha sur");
    }

    @Test
    void laHoraDeFinSeMueveConElPartido() {
        LocalDateTime antes = LocalDateTime.now().plusDays(3).withHour(20).withMinute(0).withSecond(0).withNano(0);
        Convocatoria c = convocatoria(10L);
        c.setFechaHora(antes);
        c.setDuracionEstimadaMinutos(90);
        c.setFechaHoraFin(antes.plusMinutes(90));
        c.setFechaLimiteInscripcion(antes.minusHours(3));
        when(convocatoriaRepository.findById(10L)).thenReturn(Optional.of(c));
        when(convocatoriaRepository.save(c)).thenReturn(c);
        when(securityService.getCurrentUserId()).thenReturn(1L);
        when(convocatoriaAccessService.canEdit(c, 1L)).thenReturn(true);

        convocatoriaService.update(10L, ConvocatoriaRequest.builder().fechaHora(antes.plusHours(1)).build());
        assertThat(c.getFechaHoraFin()).isEqualTo(antes.plusHours(1).plusMinutes(90));
        assertThat(c.getFechaLimiteInscripcion()).isEqualTo(antes.minusHours(3));

        convocatoriaService.update(10L, ConvocatoriaRequest.builder().duracionEstimadaMinutos(120).sinFechaLimite(true).build());
        assertThat(c.getFechaHoraFin()).isEqualTo(antes.plusHours(3));
        assertThat(c.getFechaLimiteInscripcion()).isNull();

        LocalDateTime fin = antes.plusHours(5);
        convocatoriaService.update(10L, ConvocatoriaRequest.builder().fechaHora(antes).fechaHoraFin(fin).build());
        assertThat(c.getFechaHoraFin()).isEqualTo(fin);
    }

    @Test
    void sinConvocatoriasNoConsultaAsistencias() {
        when(convocatoriaRepository.findByCreadoPorId(1L)).thenReturn(List.of());

        assertThat(convocatoriaService.findByCreador(1L)).isEmpty();
        verify(asistenciaRepository, never()).countByConvocatoriaIdsAndEstado(any(), any());
    }
}
