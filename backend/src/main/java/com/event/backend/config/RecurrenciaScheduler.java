package com.event.backend.config;

import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.service.AutoAceptacionService;
import com.event.backend.service.ConvocatoriaGrupoEquipoService;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
@Transactional
public class RecurrenciaScheduler {

    private final ConfiguracionRecurrenteRepository configuracionRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final AutoAceptacionService autoAceptacionService;
    private final ConvocatoriaGrupoEquipoService convocatoriaGrupoEquipoService;
    private final GrupoRepository grupoRepository;

    @Scheduled(fixedRate = 60000)
    public void runScheduler() {
        runLifecycleTriggers();
        cancelExpiredDrafts();
        generarInstanciasProximas();
        abrirBorradoresProgramados();
    }

    public void runLifecycleTriggers() {
        LocalDateTime now = LocalDateTime.now();

        List<Convocatoria> abiertas = convocatoriaRepository.findByEstado(EstadoConvocatoria.ABIERTA);
        for (Convocatoria c : abiertas) {
            if (c.getFechaHora() != null && !c.getFechaHora().isAfter(now)) {
                c.setEstado(EstadoConvocatoria.EN_PROGRESO);
                convocatoriaRepository.save(c);
                log.info("Convocatoria {} → EN_PROGRESO (evento inicio)", c.getId());
            }
        }

        List<Convocatoria> inProgress = convocatoriaRepository.findByEstado(EstadoConvocatoria.EN_PROGRESO);
        for (Convocatoria c : inProgress) {
            LocalDateTime endTime = c.getFechaHoraFin();
            if (endTime == null && c.getDuracionEstimadaMinutos() != null && c.getFechaHora() != null) {
                endTime = c.getFechaHora().plusMinutes(c.getDuracionEstimadaMinutos());
            }
            if (endTime != null && !endTime.isAfter(now)) {
                c.setEstado(EstadoConvocatoria.FINALIZADA);
                convocatoriaRepository.save(c);
                log.info("Convocatoria {} → FINALIZADA", c.getId());
            }
        }
    }

    public void cancelExpiredDrafts() {
        LocalDateTime now = LocalDateTime.now();
        List<Convocatoria> borradores = convocatoriaRepository.findByEstado(EstadoConvocatoria.BORRADOR);
        for (Convocatoria c : borradores) {
            if (c.getFechaHora() != null
                    && ConvocatoriaScheduleHelper.shouldAutoCancelExpiredDraft(c.getFechaHora(), now)) {
                c.setEstado(EstadoConvocatoria.CANCELADA);
                convocatoriaRepository.save(c);
                log.info(
                        "Convocatoria {} → CANCELADA (borrador vencido, evento {})",
                        c.getId(),
                        c.getFechaHora());
            }
        }
    }

    public void generarInstanciasProximas() {
        List<ConfiguracionRecurrente> activas = configuracionRepository.findByActivoTrue();
        if (activas.isEmpty()) return;

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        for (ConfiguracionRecurrente rule : activas) {
            try {
                if (!shouldGenerateToday(rule, today)) continue;

                String dayKey = getDayKey(today);
                Map<String, HorarioDia> horarios = rule.getHorariosPorDia();
                HorarioDia horario = horarios != null ? horarios.get(dayKey) : null;

                if (horario == null && horarios != null) {
                    horario = horarios.get("DEFAULT");
                }

                LocalTime horaEvento = horario != null && horario.getHoraEvento() != null
                        ? LocalTime.parse(horario.getHoraEvento())
                        : LocalTime.of(20, 0);
                int duracion = horario != null && horario.getDuracionMinutos() != null
                        ? horario.getDuracionMinutos() : 60;

                LocalDateTime eventTime = LocalDateTime.of(today, horaEvento);

                if (ConvocatoriaScheduleHelper.isEventScheduleInPast(eventTime, now)) {
                    log.debug(
                            "Omitiendo instancia recurrente '{}' — hora del evento {} ya pasó",
                            rule.getTitulo(),
                            eventTime);
                    continue;
                }

                if (convocatoriaRepository.existsByConfiguracionRecurrenteIdAndFechaHora(rule.getId(), eventTime)) continue;

                log.info("Generando convocatoria: '{}' para fecha: {}", rule.getTitulo(), eventTime);

                boolean esEquiposPorGrupo = rule.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO;
                // En equipos por grupo el acceso lo definen los grupos participantes (no grupoDestino).
                boolean hasGrupoDestino = !esEquiposPorGrupo && rule.getGrupoDestino() != null;
                Convocatoria newConv = Convocatoria.builder()
                        .titulo(rule.getTitulo())
                        .descripcion(rule.getDescripcion())
                        .deporte(rule.getDeporte())
                        .fechaHora(eventTime)
                        .fechaHoraFin(eventTime.plusMinutes(duracion))
                        .duracionEstimadaMinutos(duracion)
                        .lugar(rule.getLugar())
                        .creadoPor(rule.getCreadoPor())
                        .estado(EstadoConvocatoria.BORRADOR)
                        .cupoMaximo(rule.getCupoMaximo())
                        .categoria(rule.getCategoria())
                        .configuracionRecurrente(rule)
                        .manejoExcedente("LISTA_ESPERA")
                        .modoFormacion(esEquiposPorGrupo ? ModoFormacion.EQUIPOS_POR_GRUPO : ModoFormacion.BALANCEADO)
                        .tipoInvitacion(hasGrupoDestino ? com.event.backend.model.TipoInvitacion.GRUPO : com.event.backend.model.TipoInvitacion.ABIERTA)
                        .grupo(hasGrupoDestino ? rule.getGrupoDestino() : null)
                        .build();

                if (horario != null && horario.getHoraApertura() != null) {
                    LocalTime horaApertura = LocalTime.parse(horario.getHoraApertura());
                    newConv.setFechaAperturaInscripcion(LocalDateTime.of(today, horaApertura));
                }

                if (rule.getHorasLimiteAntes() != null && rule.getHorasLimiteAntes() > 0) {
                    newConv.setFechaLimiteInscripcion(eventTime.minusHours(rule.getHorasLimiteAntes()));
                }

                if (newConv.getFechaAperturaInscripcion() == null && newConv.getEstado() == EstadoConvocatoria.ABIERTA) {
                    newConv.setFechaAperturaInscripcion(LocalDateTime.now());
                }

                newConv = convocatoriaRepository.save(newConv);

                if (esEquiposPorGrupo) {
                    // Crea los equipos (uno por grupo) y propaga los cupos por grupo.
                    convocatoriaGrupoEquipoService.syncForConvocatoria(
                            newConv,
                            rule.getGrupoEquipoIds());
                    // Pre-invita (pendiente) a los miembros de todos los grupos participantes.
                    java.util.Set<Usuario> miembros = new java.util.LinkedHashSet<>();
                    if (rule.getGrupoEquipoIds() != null) {
                        for (Long grupoId : rule.getGrupoEquipoIds()) {
                            grupoRepository.findById(grupoId).ifPresent(g -> {
                                if (g.getMiembros() != null) miembros.addAll(g.getMiembros());
                            });
                        }
                    }
                    bulkInvitar(newConv, miembros);
                } else if (rule.getGrupoDestino() != null) {
                    Grupo grupo = rule.getGrupoDestino();
                    if (grupo.getMiembros() != null) {
                        bulkInvitar(newConv, grupo.getMiembros());
                    }
                }
            } catch (Exception e) {
                log.error("Error procesando configuracion ID {}: {}", rule.getId(), e.getMessage(), e);
            }
        }
    }

    /**
     * Publica los borradores generados por reglas con publicación automática cuando llega su hora de
     * apertura (o de inmediato si la regla no define una). Los borradores manuales no se tocan.
     */
    public void abrirBorradoresProgramados() {
        LocalDateTime now = LocalDateTime.now();
        for (Convocatoria c : convocatoriaRepository.findByEstado(EstadoConvocatoria.BORRADOR)) {
            ConfiguracionRecurrente rule = c.getConfiguracionRecurrente();
            if (rule == null || !Boolean.TRUE.equals(rule.getPublicarAutomaticamente())) continue;
            if (c.getFechaAperturaInscripcion() != null && c.getFechaAperturaInscripcion().isAfter(now)) continue;
            if (!ConvocatoriaScheduleHelper.canPublishDraft(c, now)) continue;
            c.setEstado(EstadoConvocatoria.ABIERTA);
            if (c.getFechaAperturaInscripcion() == null) {
                c.setFechaAperturaInscripcion(now);
            }
            convocatoriaRepository.save(c);
            log.info("Convocatoria {} → ABIERTA (publicación automática de la regla {})", c.getId(), rule.getId());
        }
    }

    /** Crea asistencias PENDIENTE (con auto-aceptación aplicada) para un conjunto de jugadores. */
    private void bulkInvitar(Convocatoria convocatoria, java.util.Collection<Usuario> miembros) {
        if (miembros == null || miembros.isEmpty()) return;
        List<Asistencia> bulkAsistencias = miembros.stream()
                .map(member -> {
                    Asistencia asistencia = Asistencia.builder()
                            .convocatoria(convocatoria)
                            .usuario(member)
                            .estado(EstadoAsistencia.PENDIENTE)
                            .fechaRespuesta(LocalDateTime.now())
                            .build();
                    autoAceptacionService.enrichAsistenciaForAutoAccept(asistencia, member);
                    return asistencia;
                })
                .toList();
        asistenciaRepository.saveAll(bulkAsistencias);
    }

    boolean shouldGenerateToday(ConfiguracionRecurrente rule, LocalDate today) {
        String rrule = rule.getRruleExpression();
        if (rrule == null || rrule.isBlank()) return false;

        // Se leen las partes de la regla (antes se buscaba "FR" en el texto y "FREQ" siempre lo contiene).
        Map<String, String> parts = new java.util.HashMap<>();
        for (String part : rrule.toUpperCase().split(";")) {
            String[] kv = part.split("=", 2);
            if (kv.length == 2) parts.put(kv[0].trim(), kv[1].trim());
        }
        String freq = parts.getOrDefault("FREQ", "");
        List<String> byDay = parts.containsKey("BYDAY")
                ? java.util.Arrays.stream(parts.get("BYDAY").split(",")).map(String::trim).toList()
                : List.of();
        String dayKey = getDayKey(today);

        switch (freq) {
            case "DAILY":
                return true;
            case "WEEKLY":
                return byDay.contains(dayKey);
            case "MONTHLY": {
                Integer setPos = parseIntOrNull(parts.get("BYSETPOS"));
                if (setPos != null && !byDay.isEmpty()) {
                    if (!byDay.contains(dayKey)) return false;
                    int nth = (today.getDayOfMonth() - 1) / 7 + 1;
                    boolean isLast = today.plusDays(7).getMonthValue() != today.getMonthValue();
                    return setPos > 0 ? nth == setPos : (setPos == -1 && isLast);
                }
                Integer monthDay = parseIntOrNull(parts.get("BYMONTHDAY"));
                return today.getDayOfMonth() == (monthDay != null ? monthDay : 1);
            }
            default:
                return false;
        }
    }

    private static Integer parseIntOrNull(String value) {
        try {
            return value != null ? Integer.parseInt(value) : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String getDayKey(LocalDate date) {
        return switch (date.getDayOfWeek()) {
            case DayOfWeek.MONDAY -> "MO";
            case DayOfWeek.TUESDAY -> "TU";
            case DayOfWeek.WEDNESDAY -> "WE";
            case DayOfWeek.THURSDAY -> "TH";
            case DayOfWeek.FRIDAY -> "FR";
            case DayOfWeek.SATURDAY -> "SA";
            case DayOfWeek.SUNDAY -> "SU";
        };
    }
}