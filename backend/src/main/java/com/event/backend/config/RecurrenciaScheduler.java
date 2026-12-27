package com.event.backend.config;

import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.service.AsistenciaService;
import com.event.backend.service.ConfiguracionRecurrenteService;
import com.event.backend.service.RetoService;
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
    private final AsistenciaService asistenciaService;
    private final RetoService retoService;
    private final UsuarioRepository usuarioRepository;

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
            for (int faltanDias = 0; faltanDias <= ConfiguracionRecurrenteService.MAX_DIAS_ANTES; faltanDias++) {
                try {
                    generarInstancia(rule, today.plusDays(faltanDias), faltanDias, now);
                } catch (Exception e) {
                    log.error("Error procesando configuracion ID {}: {}", rule.getId(), e.getMessage(), e);
                }
            }
        }
    }

    /** Crea el partido de ese día si la regla lo pide y ya toca, según con cuántos días de antelación se abre. */
    private void generarInstancia(ConfiguracionRecurrente rule, LocalDate dia, int faltanDias, LocalDateTime now) {
        if (!shouldGenerateOn(rule, dia)) return;

        HorarioDia horario = horarioDe(rule, dia);
        int diasAntes = horario != null ? horario.getDiasDeAntelacion() : 0;
        if (faltanDias > diasAntes) return;

        LocalTime horaEvento = horario != null && horario.getHoraEvento() != null
                ? LocalTime.parse(horario.getHoraEvento())
                : LocalTime.of(20, 0);
        int duracion = horario != null && horario.getDuracionMinutos() != null
                ? horario.getDuracionMinutos() : 60;

        LocalDateTime eventTime = LocalDateTime.of(dia, horaEvento);

        if (ConvocatoriaScheduleHelper.isEventScheduleInPast(eventTime, now)) {
            log.debug(
                    "Omitiendo instancia recurrente '{}' — hora del evento {} ya pasó",
                    rule.getTitulo(),
                    eventTime);
            return;
        }

        LocalDateTime apertura = aperturaDe(horario, dia);
        if (yaCreada(rule, dia, apertura)) return;

        log.info("Generando convocatoria: '{}' para fecha: {}", rule.getTitulo(), eventTime);

        boolean esEquiposPorGrupo = rule.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO;
        TipoInvitacion tipo = rule.getTipoInvitacion() != null ? rule.getTipoInvitacion() : TipoInvitacion.ABIERTA;
        // En equipos por grupo el acceso lo definen los grupos participantes (no grupoDestino).
        Grupo grupo = esEquiposPorGrupo || tipo == TipoInvitacion.MANUAL ? null : rule.getGrupoDestino();
        // Si borran el grupo de una regla privada, el partido no pasa a ser público.
        if (!esEquiposPorGrupo && tipo == TipoInvitacion.GRUPO && grupo == null) tipo = TipoInvitacion.MANUAL;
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
                .fechaAperturaInscripcion(apertura)
                .cupoMaximo(rule.getCupoMaximo())
                .categoria(rule.getCategoria())
                .configuracionRecurrente(rule)
                .manejoExcedente("LISTA_ESPERA")
                .modoFormacion(esEquiposPorGrupo ? ModoFormacion.EQUIPOS_POR_GRUPO : ModoFormacion.BALANCEADO)
                .tipoInvitacion(tipo)
                .grupo(grupo)
                .build();

        if (rule.getHorasLimiteAntes() != null && rule.getHorasLimiteAntes() > 0) {
            newConv.setFechaLimiteInscripcion(eventTime.minusHours(rule.getHorasLimiteAntes()));
        }

        newConv = convocatoriaRepository.save(newConv);

        if (esEquiposPorGrupo) {
            retoService.elegirGruposDeRegla(newConv, rule);
        } else if (grupo != null) {
            asistenciaService.invitar(newConv, grupo.getMiembros());
        } else if (tipo == TipoInvitacion.MANUAL) {
            asistenciaService.invitar(newConv, genteDeLaRegla(rule, newConv));
        }
    }

    /** Un partido privado sin grupo: la gente elegida en la regla y quien se sumó por enlace al último. */
    private java.util.Set<Usuario> genteDeLaRegla(ConfiguracionRecurrente rule, Convocatoria nueva) {
        java.util.Set<Usuario> gente = new java.util.LinkedHashSet<>();
        gente.add(rule.getCreadoPor());
        if (rule.getInvitadoIds() != null) gente.addAll(usuarioRepository.findAllById(rule.getInvitadoIds()));
        convocatoriaRepository.findFirstByConfiguracionRecurrenteIdAndIdNotOrderByFechaHoraDesc(rule.getId(), nueva.getId())
                .ifPresent(anterior -> asistenciaRepository.findByConvocatoriaId(anterior.getId()).stream()
                        .map(Asistencia::getUsuario)
                        .filter(java.util.Objects::nonNull)
                        .forEach(gente::add));
        return gente;
    }

    /** Si quien organiza movió el partido de hora o de día, sigue siendo el de ese día y no hay que crear otro. */
    private boolean yaCreada(ConfiguracionRecurrente rule, LocalDate dia, LocalDateTime apertura) {
        return convocatoriaRepository
                .findFechasCreadas(rule.getId(), dia.atStartOfDay(), dia.atTime(LocalTime.MAX), apertura).stream()
                .map(LocalDateTime::toLocalDate)
                // El de otro día puede abrirse a la misma hora: ese no cuenta si está en su sitio.
                .anyMatch(d -> d.equals(dia) || !shouldGenerateOn(rule, d) || !apertura.equals(aperturaDe(horarioDe(rule, d), d)));
    }

    private HorarioDia horarioDe(ConfiguracionRecurrente rule, LocalDate dia) {
        Map<String, HorarioDia> horarios = rule.getHorariosPorDia();
        if (horarios == null) return null;
        HorarioDia propio = horarios.get(getDayKey(dia));
        return propio != null ? propio : horarios.get("DEFAULT");
    }

    private LocalDateTime aperturaDe(HorarioDia horario, LocalDate dia) {
        if (horario == null || horario.getHoraApertura() == null) return null;
        return dia.minusDays(horario.getDiasDeAntelacion()).atTime(LocalTime.parse(horario.getHoraApertura()));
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
            // Una regla puede abrir justo una hora antes, así que aquí no se exige ese margen: basta con que no haya empezado.
            if (c.getFechaHora() == null || !c.getFechaHora().isAfter(now)) continue;
            c.setEstado(EstadoConvocatoria.ABIERTA);
            if (c.getFechaAperturaInscripcion() == null) {
                c.setFechaAperturaInscripcion(now);
            }
            convocatoriaRepository.save(c);
            log.info("Convocatoria {} → ABIERTA (publicación automática de la regla {})", c.getId(), rule.getId());
        }
    }

    boolean shouldGenerateOn(ConfiguracionRecurrente rule, LocalDate dia) {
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
        String dayKey = getDayKey(dia);

        switch (freq) {
            case "DAILY":
                return true;
            case "WEEKLY":
                return byDay.contains(dayKey);
            case "MONTHLY": {
                Integer setPos = parseIntOrNull(parts.get("BYSETPOS"));
                if (setPos != null && !byDay.isEmpty()) {
                    if (!byDay.contains(dayKey)) return false;
                    int nth = (dia.getDayOfMonth() - 1) / 7 + 1;
                    boolean isLast = dia.plusDays(7).getMonthValue() != dia.getMonthValue();
                    return setPos > 0 ? nth == setPos : (setPos == -1 && isLast);
                }
                Integer monthDay = parseIntOrNull(parts.get("BYMONTHDAY"));
                return dia.getDayOfMonth() == (monthDay != null ? monthDay : 1);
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