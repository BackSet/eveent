package com.event.backend.repository;

import com.event.backend.model.VotacionVotante;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VotacionVotanteRepository extends JpaRepository<VotacionVotante, Long> {

    @EntityGraph(attributePaths = {"usuario", "opciones"})
    List<VotacionVotante> findByVotacionIdOrderByFechaVotoAsc(Long votacionId);

    Optional<VotacionVotante> findByVotacionIdAndUsuarioId(Long votacionId, Long usuarioId);

    Optional<VotacionVotante> findByVotacionIdAndTokenHash(Long votacionId, String tokenHash);

    boolean existsByVotacionIdAndUsuarioId(Long votacionId, Long usuarioId);
}
