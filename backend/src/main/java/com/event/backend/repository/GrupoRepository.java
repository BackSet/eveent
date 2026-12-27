package com.event.backend.repository;

import com.event.backend.model.Grupo;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface GrupoRepository extends JpaRepository<Grupo, Long> {
    @EntityGraph(attributePaths = {"miembros"})
    List<Grupo> findAll();

    @EntityGraph(attributePaths = {"miembros"})
    Optional<Grupo> findById(Long id);

    List<Grupo> findByCreadoPorId(Long creadoPorId);

    @EntityGraph(attributePaths = {"miembros"})
    @org.springframework.data.jpa.repository.Query("SELECT DISTINCT g FROM Grupo g LEFT JOIN g.miembros m WHERE g.creadoPor.id = :usuarioId OR m.id = :usuarioId")
    List<Grupo> findByCreadoPorIdOrMiembroId(Long usuarioId);

    /** Grupos por nombre, para elegir rival. Solo datos que no son privados. */
    @org.springframework.data.jpa.repository.Query("SELECT new com.event.backend.dto.reto.RetoResponse$Rival(g.id, g.nombre, g.creadoPor.nombre, "
            + "(SELECT COUNT(j) FROM GrupoJugador j WHERE j.id.grupoId = g.id)) FROM Grupo g "
            + "WHERE LOWER(g.nombre) LIKE LOWER(CONCAT('%', :texto, '%')) ESCAPE '!' ORDER BY g.nombre")
    List<com.event.backend.dto.reto.RetoResponse.Rival> buscarRivales(
            @org.springframework.data.repository.query.Param("texto") String texto, org.springframework.data.domain.Limit limite);
}
