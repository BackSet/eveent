package com.event.backend.repository;

import com.event.backend.model.EstadoReto;
import com.event.backend.model.RetoGrupo;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface RetoGrupoRepository extends JpaRepository<RetoGrupo, Long> {

    @EntityGraph(attributePaths = "grupo")
    List<RetoGrupo> findByConvocatoriaIdOrderById(Long convocatoriaId);

    Optional<RetoGrupo> findByConvocatoriaIdAndGrupoId(Long convocatoriaId, Long grupoId);

    /** ¿Tiene esta persona que contestar, por un grupo que organiza, si juegan este partido? */
    @Query("SELECT COUNT(r) > 0 FROM RetoGrupo r, GrupoJugador j WHERE r.convocatoria.id = :convocatoriaId "
            + "AND r.estado = com.event.backend.model.EstadoReto.PENDIENTE AND j.id.grupoId = r.grupo.id "
            + "AND j.id.usuarioId = :usuarioId AND j.rolGrupo <> com.event.backend.model.RolGrupo.JUGADOR")
    boolean leTocaContestar(@Param("convocatoriaId") Long convocatoriaId, @Param("usuarioId") Long usuarioId);

    /** Retos sin contestar de partidos publicados, para los grupos que organiza esta persona. */
    @Query("SELECT r FROM RetoGrupo r JOIN FETCH r.convocatoria c JOIN FETCH r.grupo g, GrupoJugador j "
            + "WHERE r.estado = com.event.backend.model.EstadoReto.PENDIENTE AND j.id.grupoId = g.id "
            + "AND j.id.usuarioId = :usuarioId AND j.rolGrupo <> com.event.backend.model.RolGrupo.JUGADOR "
            + "AND c.estado = com.event.backend.model.EstadoConvocatoria.ABIERTA AND c.fechaHora > :ahora ORDER BY c.fechaHora")
    List<RetoGrupo> findPorContestar(@Param("usuarioId") Long usuarioId, @Param("ahora") LocalDateTime ahora);

    /** Lo que contestó un grupo en los partidos de una regla, empezando por lo último. */
    @Query("SELECT r.estado FROM RetoGrupo r WHERE r.convocatoria.configuracionRecurrente.id = :configuracionId "
            + "AND r.grupo.id = :grupoId AND r.estado <> com.event.backend.model.EstadoReto.PENDIENTE "
            + "ORDER BY r.fechaRespuesta DESC NULLS LAST, r.id DESC")
    List<EstadoReto> findRespuestasEnRegla(@Param("configuracionId") Long configuracionId, @Param("grupoId") Long grupoId, Limit limite);
}
