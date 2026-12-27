package com.event.backend.repository;

import com.event.backend.model.Regla;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ReglaRepository extends JpaRepository<Regla, Long> {

    List<Regla> findByConvocatoriaIdOrderByOrdenAscIdAsc(Long convocatoriaId);

    List<Regla> findByConfiguracionRecurrenteIdOrderByOrdenAscIdAsc(Long configuracionId);

    List<Regla> findByGrupoIdOrderByOrdenAscIdAsc(Long grupoId);

    /** Reglas propias y heredadas de uno o varios partidos, en una sola consulta. */
    @EntityGraph(attributePaths = "grupo")
    @Query("SELECT r FROM Regla r WHERE r.convocatoria.id IN :convocatoriaIds "
            + "OR r.configuracionRecurrente.id IN :configuracionIds OR r.grupo.id IN :grupoIds "
            + "ORDER BY r.orden, r.id")
    List<Regla> findAplicables(
            @Param("convocatoriaIds") Collection<Long> convocatoriaIds,
            @Param("configuracionIds") Collection<Long> configuracionIds,
            @Param("grupoIds") Collection<Long> grupoIds);

    @Query("SELECT r FROM Regla r WHERE r.autor.id = :usuarioId ORDER BY r.fechaActualizacion DESC")
    List<Regla> findRecientesDe(@Param("usuarioId") Long usuarioId, Limit limit);
}
