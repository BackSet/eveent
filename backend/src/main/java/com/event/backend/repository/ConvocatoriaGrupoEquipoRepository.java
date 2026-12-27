package com.event.backend.repository;

import com.event.backend.model.ConvocatoriaGrupoEquipo;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface ConvocatoriaGrupoEquipoRepository extends JpaRepository<ConvocatoriaGrupoEquipo, Long> {
    @EntityGraph(attributePaths = {"convocatoria", "grupo", "equipo"})
    List<ConvocatoriaGrupoEquipo> findByConvocatoriaIdOrderByOrdenAsc(Long convocatoriaId);

    @EntityGraph(attributePaths = {"convocatoria", "grupo", "equipo"})
    List<ConvocatoriaGrupoEquipo> findByConvocatoriaIdInOrderByOrdenAsc(java.util.Collection<Long> convocatoriaIds);

    /** Partidos entre grupos que este grupo tiene por jugar. */
    @Query("SELECT cge.convocatoria FROM ConvocatoriaGrupoEquipo cge WHERE cge.grupo.id = :grupoId AND cge.convocatoria.fechaHora > :ahora "
            + "AND cge.convocatoria.estado <> com.event.backend.model.EstadoConvocatoria.CANCELADA")
    List<com.event.backend.model.Convocatoria> findPartidosPorJugar(@Param("grupoId") Long grupoId, @Param("ahora") java.time.LocalDateTime ahora);

    long countByConvocatoriaId(Long convocatoriaId);

    boolean existsByEquipoId(Long equipoId);

    @EntityGraph(attributePaths = {"convocatoria", "grupo", "equipo"})
    @Query("SELECT cge FROM ConvocatoriaGrupoEquipo cge JOIN cge.grupo.miembros m WHERE cge.convocatoria.id = :convocatoriaId AND m.id = :usuarioId ORDER BY cge.orden")
    List<ConvocatoriaGrupoEquipo> findParticipatingGroupsForUser(
            @Param("convocatoriaId") Long convocatoriaId,
            @Param("usuarioId") Long usuarioId);

    @Query("SELECT cge.grupo.id FROM ConvocatoriaGrupoEquipo cge WHERE cge.convocatoria.id = :convocatoriaId")
    List<Long> findGrupoIdsByConvocatoriaId(@Param("convocatoriaId") Long convocatoriaId);
}
