package com.event.backend.repository;

import com.event.backend.model.EstadoVotacion;
import com.event.backend.model.VotacionHorario;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface VotacionHorarioRepository extends JpaRepository<VotacionHorario, Long> {

    Optional<VotacionHorario> findByToken(String token);

    List<VotacionHorario> findByEstadoAndCierraEnLessThanEqual(EstadoVotacion estado, LocalDateTime limite);

    /** Votaciones que creé o de los grupos indicados, más recientes primero. */
    @Query("""
            SELECT v FROM VotacionHorario v
            WHERE v.creadoPor.id = :usuarioId OR v.grupo.id IN :grupoIds
            ORDER BY v.fechaCreacion DESC
            """)
    List<VotacionHorario> findVisibles(@Param("usuarioId") Long usuarioId, @Param("grupoIds") Collection<Long> grupoIds);

    List<VotacionHorario> findByCreadoPorIdOrderByFechaCreacionDesc(Long usuarioId);
}
