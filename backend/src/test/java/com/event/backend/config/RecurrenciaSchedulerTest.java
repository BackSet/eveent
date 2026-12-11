package com.event.backend.config;

import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.service.AutoAceptacionService;
import com.event.backend.service.ConvocatoriaGrupoEquipoService;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class RecurrenciaSchedulerTest {

    @Mock ConfiguracionRecurrenteRepository configuracionRepository;
    @Mock ConvocatoriaRepository convocatoriaRepository;
    @Mock AsistenciaRepository asistenciaRepository;
    @Mock AutoAceptacionService autoAceptacionService;
    @Mock ConvocatoriaGrupoEquipoService convocatoriaGrupoEquipoService;
    @Mock GrupoRepository grupoRepository;

    @InjectMocks RecurrenciaScheduler scheduler;

    private long nextId = 1;

    private Convocatoria borrador(ConfiguracionRecurrente regla, LocalDateTime apertura) {
        return Convocatoria.builder()
                .id(nextId++)
                .estado(EstadoConvocatoria.BORRADOR)
                .fechaHora(LocalDateTime.now().plusDays(3))
                .fechaAperturaInscripcion(apertura)
                .configuracionRecurrente(regla)
                .build();
    }

    @Test
    void publicaLosBorradoresDeReglasAutomaticasCuandoLlegaSuApertura() {
        ConfiguracionRecurrente auto = ConfiguracionRecurrente.builder().id(1L).publicarAutomaticamente(true).build();
        ConfiguracionRecurrente manual = ConfiguracionRecurrente.builder().id(2L).publicarAutomaticamente(false).build();
        Convocatoria lista = borrador(auto, LocalDateTime.now().minusMinutes(5));
        Convocatoria sinApertura = borrador(auto, null);
        Convocatoria futura = borrador(auto, LocalDateTime.now().plusHours(4));
        Convocatoria deReglaManual = borrador(manual, LocalDateTime.now().minusMinutes(5));
        Convocatoria suelta = borrador(null, null);
        when(convocatoriaRepository.findByEstado(EstadoConvocatoria.BORRADOR))
                .thenReturn(List.of(lista, sinApertura, futura, deReglaManual, suelta));

        scheduler.abrirBorradoresProgramados();

        assertThat(lista.getEstado()).isEqualTo(EstadoConvocatoria.ABIERTA);
        assertThat(sinApertura.getEstado()).isEqualTo(EstadoConvocatoria.ABIERTA);
        assertThat(sinApertura.getFechaAperturaInscripcion()).isNotNull();
        assertThat(futura.getEstado()).isEqualTo(EstadoConvocatoria.BORRADOR);
        assertThat(deReglaManual.getEstado()).isEqualTo(EstadoConvocatoria.BORRADOR);
        assertThat(suelta.getEstado()).isEqualTo(EstadoConvocatoria.BORRADOR);
        verify(convocatoriaRepository, times(2)).save(any(Convocatoria.class));
    }

    private ConfiguracionRecurrente regla(String rrule) {
        return ConfiguracionRecurrente.builder().rruleExpression(rrule).build();
    }

    @Test
    void reglaSemanalSoloGeneraEnSusDias() {
        LocalDate viernes = LocalDate.of(2026, 12, 11);
        LocalDate sabado = LocalDate.of(2026, 12, 12);
        // "FREQ" contiene "FR": antes los viernes generaban partido en cualquier regla semanal.
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=WEEKLY;BYDAY=SA"), viernes)).isFalse();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=WEEKLY;BYDAY=SA"), sabado)).isTrue();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=WEEKLY;BYDAY=TU,FR"), viernes)).isTrue();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=DAILY"), viernes)).isTrue();
    }

    @Test
    void reglaMensualRespetaDiaDelMesYPosicion() {
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=MONTHLY;BYMONTHDAY=11"), LocalDate.of(2026, 12, 11))).isTrue();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=MONTHLY;BYMONTHDAY=11"), LocalDate.of(2026, 12, 12))).isFalse();
        // Segundo viernes de diciembre 2026 = día 11; último jueves = día 31.
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=MONTHLY;BYDAY=FR;BYSETPOS=2"), LocalDate.of(2026, 12, 11))).isTrue();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=MONTHLY;BYDAY=FR;BYSETPOS=2"), LocalDate.of(2026, 12, 4))).isFalse();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=MONTHLY;BYDAY=TH;BYSETPOS=-1"), LocalDate.of(2026, 12, 31))).isTrue();
        assertThat(scheduler.shouldGenerateToday(regla("FREQ=MONTHLY;BYDAY=TH;BYSETPOS=-1"), LocalDate.of(2026, 12, 24))).isFalse();
    }

    @Test
    void laFechaLimiteSeConsideraCerradaAlLlegarLaHora() {
        LocalDateTime now = LocalDateTime.now();
        Convocatoria c = Convocatoria.builder().fechaLimiteInscripcion(now).build();
        assertThat(ConvocatoriaScheduleHelper.isInscripcionCerrada(c, now)).isTrue();
        assertThat(ConvocatoriaScheduleHelper.isInscripcionCerrada(c, now.minusSeconds(1))).isFalse();
        assertThat(ConvocatoriaScheduleHelper.isInscripcionCerrada(Convocatoria.builder().build(), now)).isFalse();
    }
}
