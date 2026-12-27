package com.event.backend.service;

import com.event.backend.dto.convocatoria.ConvocatoriaGrupoEquipoResponse;
import com.event.backend.dto.convocatoria.ConvocatoriaResponse;
import com.event.backend.dto.regla.ReglaRequest;
import com.event.backend.dto.regla.ReglaResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.model.ConfiguracionRecurrente;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.Grupo;
import com.event.backend.model.Regla;
import com.event.backend.model.TipoRegla;
import com.event.backend.model.Usuario;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.repository.ReglaRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Reglas de partidos, partidos fijos y grupos. Los permisos los comprueba quien llama, que ya ha
 * cargado el partido, la regla recurrente o el grupo.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ReglaService {

    static final int MAX_REGLAS = 20;
    private static final int MAX_SUGERENCIAS = 8;

    private final ReglaRepository reglaRepository;
    private final ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;
    private final SecurityService securityService;

    // ── Consultar ───────────────────────────────────────────────────────

    /**
     * Reglas que se aplican a un partido: primero las suyas, luego las del partido fijo y las del grupo.
     * Si varias piden llegar antes, solo cuenta la más concreta.
     */
    @Transactional(readOnly = true)
    public List<Regla> aplicables(Convocatoria c) {
        List<Regla> todas = reglaRepository.findAplicables(
                List.of(c.getId()),
                c.getConfiguracionRecurrente() != null ? List.of(c.getConfiguracionRecurrente().getId()) : List.of(),
                grupoIds(c));
        Optional<Regla> llegada = llegadaMasConcreta(todas);
        return todas.stream()
                .filter(r -> r.getTipo() != TipoRegla.LLEGADA || r == llegada.orElse(null))
                .sorted(Comparator.comparing((Regla r) -> r.getTipo() != TipoRegla.LLEGADA).thenComparing(ReglaService::origen))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ReglaResponse> deConfiguracion(Long configuracionId) {
        return toResponses(reglaRepository.findByConfiguracionRecurrenteIdOrderByOrdenAscIdAsc(configuracionId));
    }

    @Transactional(readOnly = true)
    public List<ReglaResponse> deGrupo(Long grupoId) {
        return toResponses(reglaRepository.findByGrupoIdOrderByOrdenAscIdAsc(grupoId));
    }

    /** Últimas reglas distintas que ha escrito quien consulta, para volver a usarlas con un toque. */
    @Transactional(readOnly = true)
    public List<ReglaResponse> usadas() {
        Map<String, Regla> distintas = new LinkedHashMap<>();
        for (Regla r : reglaRepository.findRecientesDe(securityService.getCurrentUserId(), Limit.of(100))) {
            if (r.getTipo() != TipoRegla.LLEGADA) {
                distintas.putIfAbsent(r.getTipo() + ":" + r.getTexto().toLowerCase(), r);
            }
        }
        return toResponses(distintas.values().stream().limit(MAX_SUGERENCIAS).toList());
    }

    /** Añade a cada partido de una lista con cuánta antelación hay que llegar, con una sola consulta. */
    @Transactional(readOnly = true)
    public void conMinutosAntes(List<ConvocatoriaResponse> partidos) {
        if (partidos.isEmpty()) return;
        Set<Long> configuraciones = new HashSet<>();
        Set<Long> grupos = new HashSet<>();
        Map<Long, Set<Long>> gruposPorPartido = new HashMap<>();
        for (ConvocatoriaResponse p : partidos) {
            if (p.getConfiguracionRecurrenteId() != null) configuraciones.add(p.getConfiguracionRecurrenteId());
            Set<Long> suyos = new HashSet<>();
            if (p.getGrupoId() != null) suyos.add(p.getGrupoId());
            if (p.getGruposEquipo() != null) {
                p.getGruposEquipo().stream().map(ConvocatoriaGrupoEquipoResponse::getGrupoId).forEach(suyos::add);
            }
            gruposPorPartido.put(p.getId(), suyos);
            grupos.addAll(suyos);
        }
        List<Regla> llegadas = reglaRepository.findAplicables(
                        partidos.stream().map(ConvocatoriaResponse::getId).toList(), configuraciones, grupos).stream()
                .filter(r -> r.getTipo() == TipoRegla.LLEGADA)
                .toList();
        for (ConvocatoriaResponse p : partidos) {
            llegadaMasConcreta(llegadas.stream().filter(r -> switch (origen(r)) {
                case PARTIDO -> r.getConvocatoria().getId().equals(p.getId());
                case FIJO -> r.getConfiguracionRecurrente().getId().equals(p.getConfiguracionRecurrenteId());
                case GRUPO -> gruposPorPartido.get(p.getId()).contains(r.getGrupo().getId());
            }).toList()).ifPresent(r -> p.setMinutosAntes(r.getMinutosAntes()));
        }
    }

    // ── Guardar ─────────────────────────────────────────────────────────

    public void guardarDeConvocatoria(Convocatoria c, List<ReglaRequest> reglas) {
        sincronizar(reglaRepository.findByConvocatoriaIdOrderByOrdenAscIdAsc(c.getId()), reglas, r -> r.setConvocatoria(c));
    }

    public void guardarDeConfiguracion(ConfiguracionRecurrente config, List<ReglaRequest> reglas) {
        sincronizar(reglaRepository.findByConfiguracionRecurrenteIdOrderByOrdenAscIdAsc(config.getId()), reglas,
                r -> r.setConfiguracionRecurrente(config));
    }

    public List<ReglaResponse> guardarDeGrupo(Grupo grupo, List<ReglaRequest> reglas) {
        sincronizar(reglaRepository.findByGrupoIdOrderByOrdenAscIdAsc(grupo.getId()), reglas, r -> r.setGrupo(grupo));
        return deGrupo(grupo.getId());
    }

    /**
     * Deja las reglas como la lista recibida. Las que no cambian conservan su fecha, para no volver a
     * pedir que las lean cada vez que se guarda el partido.
     */
    private void sincronizar(List<Regla> actuales, List<ReglaRequest> pedidas, Consumer<Regla> asignarAmbito) {
        validar(pedidas);
        Map<Long, Regla> porId = actuales.stream().collect(Collectors.toMap(Regla::getId, Function.identity()));
        Usuario autor = securityService.getCurrentUser();
        LocalDateTime ahora = LocalDateTime.now().truncatedTo(ChronoUnit.MILLIS);

        List<Regla> guardar = new ArrayList<>();
        for (int i = 0; i < pedidas.size(); i++) {
            ReglaRequest p = pedidas.get(i);
            Regla regla = p.getId() != null ? porId.remove(p.getId()) : null;
            if (regla == null) {
                regla = Regla.builder().build();
                asignarAmbito.accept(regla);
            }
            boolean llegada = p.getTipo() == TipoRegla.LLEGADA;
            String texto = llegada ? null : limpiar(p.getTexto());
            String motivo = limpiar(p.getMotivo());
            Integer minutos = llegada ? p.getMinutosAntes() : null;
            boolean obligatoria = Boolean.TRUE.equals(p.getObligatoria());
            boolean cambia = regla.getId() == null
                    || regla.getTipo() != p.getTipo()
                    || !Objects.equals(regla.getTexto(), texto)
                    || !Objects.equals(regla.getMotivo(), motivo)
                    || !Objects.equals(regla.getMinutosAntes(), minutos)
                    || !Objects.equals(regla.getObligatoria(), obligatoria);
            regla.setTipo(p.getTipo());
            regla.setTexto(texto);
            regla.setMotivo(motivo);
            regla.setMinutosAntes(minutos);
            regla.setObligatoria(obligatoria);
            regla.setOrden(i);
            if (cambia) {
                regla.setAutor(autor);
                regla.setFechaActualizacion(ahora);
            }
            guardar.add(regla);
        }
        reglaRepository.deleteAll(porId.values());
        reglaRepository.saveAll(guardar);
    }

    private static void validar(List<ReglaRequest> reglas) {
        if (reglas.size() > MAX_REGLAS) {
            throw new BusinessException("Puedes poner como máximo " + MAX_REGLAS + " reglas.");
        }
        if (reglas.stream().filter(r -> r.getTipo() == TipoRegla.LLEGADA).count() > 1) {
            throw new BusinessException("Solo puede haber una regla de hora de llegada.");
        }
        for (ReglaRequest r : reglas) {
            if (r.getTipo() == TipoRegla.LLEGADA) {
                if (r.getMinutosAntes() == null) throw new BusinessException("Indica cuántos minutos antes hay que llegar.");
            } else if (limpiar(r.getTexto()) == null) {
                throw new BusinessException("Hay una regla sin texto.");
            }
        }
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    private List<Long> grupoIds(Convocatoria c) {
        List<Long> ids = new ArrayList<>(convocatoriaGrupoEquipoRepository.findGrupoIdsByConvocatoriaId(c.getId()));
        if (c.getGrupo() != null) ids.add(c.getGrupo().getId());
        return ids;
    }

    /** Manda el partido sobre el fijo y el fijo sobre el grupo; entre grupos, quien pide llegar antes. */
    private static Optional<Regla> llegadaMasConcreta(List<Regla> reglas) {
        return reglas.stream()
                .filter(r -> r.getTipo() == TipoRegla.LLEGADA)
                .min(Comparator.comparing(ReglaService::origen)
                        .thenComparing(Regla::getMinutosAntes, Comparator.reverseOrder()));
    }

    private static ReglaResponse.Origen origen(Regla r) {
        if (r.getConvocatoria() != null) return ReglaResponse.Origen.PARTIDO;
        return r.getConfiguracionRecurrente() != null ? ReglaResponse.Origen.FIJO : ReglaResponse.Origen.GRUPO;
    }

    private static String limpiar(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }

    static List<ReglaResponse> toResponses(List<Regla> reglas) {
        return reglas.stream()
                .map(r -> ReglaResponse.builder()
                        .id(r.getId())
                        .tipo(r.getTipo())
                        .texto(r.getTexto())
                        .motivo(r.getMotivo())
                        .minutosAntes(r.getMinutosAntes())
                        .obligatoria(r.getObligatoria())
                        .origen(origen(r))
                        .grupoNombre(r.getGrupo() != null ? r.getGrupo().getNombre() : null)
                        .build())
                .toList();
    }
}
