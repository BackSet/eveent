package com.event.backend.service;

import com.event.backend.dto.convocatoria.ConvocatoriaGrupoEquipoResponse;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.BandoConvocatoria;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.ConvocatoriaGrupoEquipo;
import com.event.backend.model.Grupo;
import com.event.backend.repository.BandoConvocatoriaRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class ConvocatoriaGrupoEquipoService {

    private final ConvocatoriaGrupoEquipoRepository repository;
    private final BandoConvocatoriaRepository bandoRepository;

    /**
     * Da su equipo a un grupo. El cupo de cada equipo es convocatorias.cupo_maximo (fuente única) y la espera es
     * indefinida, por eso la tabla puente no guarda cupos.
     */
    public void agregar(Convocatoria convocatoria, Grupo grupo) {
        int orden = repository.findByConvocatoriaIdOrderByOrdenAsc(convocatoria.getId()).stream()
                .mapToInt(ConvocatoriaGrupoEquipo::getOrden).max().orElse(-1) + 1;
        BandoConvocatoria equipo = bandoRepository.save(BandoConvocatoria.builder()
                .convocatoria(convocatoria)
                .nombre(grupo.getNombre())
                .build());
        repository.saveAndFlush(ConvocatoriaGrupoEquipo.builder()
                .convocatoria(convocatoria)
                .grupo(grupo)
                .equipo(equipo)
                .nombreEquipo(grupo.getNombre())
                .orden(orden)
                .build());
    }

    /** Saca al grupo del partido. Su equipo sigue ahí hasta que se quite a la gente y se llame a borrarEquipo. */
    public Long quitar(Long convocatoriaId, Long grupoId) {
        ConvocatoriaGrupoEquipo relacion = repository.findByConvocatoriaIdOrderByOrdenAsc(convocatoriaId).stream()
                .filter(r -> r.getGrupo().getId().equals(grupoId))
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Ese grupo no está en este partido."));
        Long equipoId = relacion.getEquipo().getId();
        repository.delete(relacion);
        repository.flush();
        return equipoId;
    }

    public void borrarEquipo(Long equipoId) {
        bandoRepository.deleteById(equipoId);
    }

    /** Quita todos los equipos del partido, también los del balanceo. Antes hay que sacar a la gente de ellos. */
    public void quitarTodos(Long convocatoriaId) {
        repository.deleteAll(repository.findByConvocatoriaIdOrderByOrdenAsc(convocatoriaId));
        repository.flush();
        bandoRepository.deleteAll(bandoRepository.findByConvocatoriaId(convocatoriaId));
    }

    @Transactional(readOnly = true)
    public List<ConvocatoriaGrupoEquipoResponse> findResponsesByConvocatoriaId(Long convocatoriaId) {
        return repository.findByConvocatoriaIdOrderByOrdenAsc(convocatoriaId).stream()
                .map(this::toResponse)
                .toList();
    }

    private ConvocatoriaGrupoEquipoResponse toResponse(ConvocatoriaGrupoEquipo relacion) {
        return ConvocatoriaGrupoEquipoResponse.builder()
                .id(relacion.getId())
                .convocatoriaId(relacion.getConvocatoria().getId())
                .grupoId(relacion.getGrupo().getId())
                .grupoNombre(relacion.getGrupo().getNombre())
                .equipoId(relacion.getEquipo().getId())
                .nombreEquipo(relacion.getNombreEquipo())
                .orden(relacion.getOrden())
                .build();
    }
}
