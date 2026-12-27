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
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=WEEKLY;BYDAY=SA"), viernes)).isFalse();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=WEEKLY;BYDAY=SA"), sabado)).isTrue();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=WEEKLY;BYDAY=TU,FR"), viernes)).isTrue();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=DAILY"), viernes)).isTrue();
    }

    @Test
    void reglaMensualRespetaDiaDelMesYPosicion() {
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=MONTHLY;BYMONTHDAY=11"), LocalDate.of(2026, 12, 11))).isTrue();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=MONTHLY;BYMONTHDAY=11"), LocalDate.of(2026, 12, 12))).isFalse();
        // Segundo viernes de diciembre 2026 = día 11; último jueves = día 31.
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=MONTHLY;BYDAY=FR;BYSETPOS=2"), LocalDate.of(2026, 12, 11))).isTrue();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=MONTHLY;BYDAY=FR;BYSETPOS=2"), LocalDate.of(2026, 12, 4))).isFalse();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=MONTHLY;BYDAY=TH;BYSETPOS=-1"), LocalDate.of(2026, 12, 31))).isTrue();
        assertThat(scheduler.shouldGenerateOn(regla("FREQ=MONTHLY;BYDAY=TH;BYSETPOS=-1"), LocalDate.of(2026, 12, 24))).isFalse();
    }

    @Test
    void laFechaLimiteSeConsideraCerradaAlLlegarLaHora() {
        LocalDateTime now = LocalDateTime.now();
        Convocatoria c = Convocatoria.builder().fechaLimiteInscripcion(now).build();
        assertThat(ConvocatoriaScheduleHelper.isInscripcionCerrada(c, now)).isTrue();
        assertThat(ConvocatoriaScheduleHelper.isInscripcionCerrada(c, now.minusSeconds(1))).isFalse();
        assertThat(ConvocatoriaScheduleHelper.isInscripcionCerrada(Convocatoria.builder().build(), now)).isFalse();
    }

    private Convocatoria generar(HorarioDia horario) {
        ConfiguracionRecurrente diaria = ConfiguracionRecurrente.builder().id(9L).titulo("Fijo").rruleExpression("FREQ=DAILY")
                .horariosPorDia(java.util.Map.of("DEFAULT", horario)).build();
        when(configuracionRepository.findByActivoTrue()).thenReturn(List.of(diaria));
        java.util.List<Convocatoria> creadas = new java.util.ArrayList<>();
        when(convocatoriaRepository.save(any(Convocatoria.class))).thenAnswer(i -> {
            creadas.add(i.getArgument(0));
            return i.getArgument(0);
        });
        scheduler.generarInstanciasProximas();
        // Con "todos los días" sale uno por día; interesa el más lejano.
        return creadas.isEmpty() ? null : creadas.get(creadas.size() - 1);
    }

    @Test
    void creaElPartidoConAntelacionSiSeAbreDiasAntes() {
        LocalDate hoy = LocalDate.now();
        Convocatoria c = generar(new HorarioDia("09:00", "20:00", 90, 2));
        assertThat(c.getFechaHora()).isEqualTo(hoy.plusDays(2).atTime(20, 0));
        assertThat(c.getFechaAperturaInscripcion()).isEqualTo(hoy.atTime(9, 0));
        assertThat(c.getFechaHoraFin()).isEqualTo(hoy.plusDays(2).atTime(21, 30));
    }

    @Test
    void sinAntelacionSoloCreaElDeHoy() {
        Convocatoria c = generar(new HorarioDia("09:00", "23:59", 90, null));
        if (c != null) assertThat(c.getFechaHora().toLocalDate()).isEqualTo(LocalDate.now());
    }

    @Test
    void noCreaOtroSiElDeEseDiaSeMovioDeHoraODeDia() {
        LocalDate dia = LocalDate.now().plusDays(1);
        LocalDate otro = dia.plusDays(1);
        String clave = clave(dia);
        ConfiguracionRecurrente regla = ConfiguracionRecurrente.builder().id(9L).titulo("Fijo").rruleExpression("FREQ=WEEKLY;BYDAY=" + clave)
                .horariosPorDia(java.util.Map.of(clave, new HorarioDia("09:00", "20:00", 90, 1))).build();
        when(configuracionRepository.findByActivoTrue()).thenReturn(List.of(regla));
        when(convocatoriaRepository.save(any(Convocatoria.class))).thenAnswer(i -> i.getArgument(0));
        when(convocatoriaRepository.findFechasCreadas(any(), any(), any(), any()))
                .thenReturn(List.of(dia.atTime(21, 0)), List.of(otro.atTime(20, 0)), List.of());

        scheduler.generarInstanciasProximas();
        scheduler.generarInstanciasProximas();
        verify(convocatoriaRepository, never()).save(any(Convocatoria.class));

        scheduler.generarInstanciasProximas();
        verify(convocatoriaRepository, times(1)).save(any(Convocatoria.class));
    }

    @Test
    void dosDiasQueSeAbrenALaMismaHoraTienenCadaUnoSuPartido() {
        LocalDate hoy = LocalDate.now();
        LocalDate manana = hoy.plusDays(1);
        LocalDate pasado = hoy.plusDays(2);
        ConfiguracionRecurrente regla = ConfiguracionRecurrente.builder().id(9L).titulo("Fijo")
                .rruleExpression("FREQ=WEEKLY;BYDAY=" + clave(manana) + "," + clave(pasado))
                .horariosPorDia(java.util.Map.of(
                        clave(manana), new HorarioDia("09:00", "20:00", 90, 1),
                        clave(pasado), new HorarioDia("09:00", "20:00", 90, 2)))
                .build();
        when(configuracionRepository.findByActivoTrue()).thenReturn(List.of(regla));
        when(convocatoriaRepository.save(any(Convocatoria.class))).thenAnswer(i -> i.getArgument(0));
        // Al ir a crear el de mañana no hay ninguno; al ir a crear el de pasado, el de mañana se abre a la misma hora.
        when(convocatoriaRepository.findFechasCreadas(any(), any(), any(), any()))
                .thenReturn(List.of(), List.of(manana.atTime(20, 0)));

        scheduler.generarInstanciasProximas();

        verify(convocatoriaRepository, times(2)).save(any(Convocatoria.class));
    }

    private static String clave(LocalDate dia) {
        return dia.getDayOfWeek().name().substring(0, 2);
    }

    @Test
    void sePublicaAunqueSeAbraUnaHoraAntesODespues() {
        ConfiguracionRecurrente auto = ConfiguracionRecurrente.builder().id(1L).publicarAutomaticamente(true).build();
        Convocatoria enMediaHora = borrador(auto, LocalDateTime.now().minusMinutes(30));
        enMediaHora.setFechaHora(LocalDateTime.now().plusMinutes(30));
        Convocatoria yaEmpezo = borrador(auto, LocalDateTime.now().minusHours(2));
        yaEmpezo.setFechaHora(LocalDateTime.now().minusMinutes(1));
        when(convocatoriaRepository.findByEstado(EstadoConvocatoria.BORRADOR)).thenReturn(List.of(enMediaHora, yaEmpezo));

        scheduler.abrirBorradoresProgramados();

        assertThat(enMediaHora.getEstado()).isEqualTo(EstadoConvocatoria.ABIERTA);
        assertThat(yaEmpezo.getEstado()).isEqualTo(EstadoConvocatoria.BORRADOR);
    }
}
