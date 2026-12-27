package com.event.backend.service;

import com.event.backend.dto.aviso.AvisoRequest;
import com.event.backend.dto.aviso.InformacionPartidoResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.*;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.AvisoLecturaRepository;
import com.event.backend.repository.AvisoRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AvisoServiceTest {

    private static final LocalDateTime AVISO = LocalDateTime.now().minusHours(1);

    @Mock AvisoRepository avisoRepository;
    @Mock AvisoLecturaRepository lecturaRepository;
    @Mock ConvocatoriaRepository convocatoriaRepository;
    @Mock AsistenciaRepository asistenciaRepository;
    @Mock ReglaService reglaService;
    @Mock ConvocatoriaAccessService convocatoriaAccessService;
    @Mock SecurityService securityService;

    @InjectMocks AvisoService service;

    private final Usuario organizadora = Usuario.builder().id(1L).nombre("Lucía").build();
    private final Usuario leyo = Usuario.builder().id(2L).nombre("Marco").build();
    private final Usuario noLeyo = Usuario.builder().id(3L).nombre("Iván").build();
    private final Convocatoria partido = Convocatoria.builder().id(10L).estado(EstadoConvocatoria.ABIERTA).creadoPor(organizadora).build();

    @BeforeEach
    void setUp() {
        when(convocatoriaRepository.findById(10L)).thenReturn(Optional.of(partido));
        when(avisoRepository.findByConvocatoriaIdOrderByFechaDescIdDesc(10L)).thenReturn(List.of(
                Aviso.builder().id(1L).convocatoria(partido).autor(organizadora).texto("El dueño no puede esperar").fecha(AVISO).build()));
        when(securityService.getCurrentUserId()).thenReturn(1L);
        when(securityService.getCurrentUser()).thenReturn(organizadora);
    }

    private static Asistencia va(Usuario u, String externo, EstadoAsistencia estado) {
        return Asistencia.builder().usuario(u).nombreExterno(externo).estado(estado).build();
    }

    @Test
    void quienOrganizaVeQuienFaltaPorLeer() {
        when(convocatoriaAccessService.canEdit(partido, 1L)).thenReturn(true);
        when(lecturaRepository.findByConvocatoriaId(10L)).thenReturn(List.of(
                AvisoLectura.builder().usuario(leyo).leidoEn(AVISO).build(),
                AvisoLectura.builder().usuario(noLeyo).leidoEn(AVISO.minusMinutes(1)).build()));
        when(asistenciaRepository.findByConvocatoriaId(10L)).thenReturn(List.of(
                va(organizadora, null, EstadoAsistencia.ASISTIRE),
                va(leyo, null, EstadoAsistencia.ASISTIRE),
                va(noLeyo, null, EstadoAsistencia.LISTA_ESPERA),
                va(null, "Primo de Iván", EstadoAsistencia.ASISTIRE),
                va(Usuario.builder().id(4L).nombre("No va").build(), null, EstadoAsistencia.NO_ASISTIRE)));

        InformacionPartidoResponse info = service.informacion(10L);

        // La autora cuenta como enterada sin tener que marcarlo.
        assertThat(info.getPendiente()).isFalse();
        assertThat(info.getEnterados()).isEqualTo(2);
        assertThat(info.getFaltan()).containsExactly("Iván");
        assertThat(info.getSinCuenta()).containsExactly("Primo de Iván");
    }

    @Test
    void unJugadorNoVeQuienFaltaNiPuedeAvisar() {
        when(securityService.getCurrentUserId()).thenReturn(3L);

        InformacionPartidoResponse info = service.informacion(10L);

        assertThat(info.getPendiente()).isTrue();
        assertThat(info.getFaltan()).isNull();
        assertThatThrownBy(() -> service.publicar(10L, new AvisoRequest("Hola", false))).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.guardarReglas(10L, List.of())).isInstanceOf(ForbiddenException.class);
        verify(avisoRepository, never()).save(any());
    }

    @Test
    void noSeAvisaEnPartidosTerminados() {
        when(convocatoriaAccessService.canEdit(partido, 1L)).thenReturn(true);
        partido.setEstado(EstadoConvocatoria.FINALIZADA);

        assertThatThrownBy(() -> service.publicar(10L, new AvisoRequest("Hola", false))).isInstanceOf(BusinessException.class);
    }

    @Test
    void noSeBorraUnAvisoDeOtroPartido() {
        when(convocatoriaAccessService.canEdit(partido, 1L)).thenReturn(true);
        Aviso ajeno = Aviso.builder().id(9L).convocatoria(Convocatoria.builder().id(99L).build()).build();
        when(avisoRepository.findById(9L)).thenReturn(Optional.of(ajeno));

        assertThatThrownBy(() -> service.eliminar(10L, 9L)).isInstanceOf(NotFoundException.class);
        verify(avisoRepository, never()).delete(any());
    }

    @Test
    void marcarLeidoSoloLlegaHastaLoQueSeTeniaEnPantalla() {
        service.marcarLeido(10L, AVISO.minusMinutes(5));

        verify(lecturaRepository).marcar(10L, 1L, AVISO.minusMinutes(5));
    }
}
