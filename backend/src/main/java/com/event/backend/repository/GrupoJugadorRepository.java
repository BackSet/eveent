package com.event.backend.repository;

import com.event.backend.model.GrupoJugador;
import com.event.backend.model.GrupoJugadorId;
import com.event.backend.model.RolGrupo;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface GrupoJugadorRepository extends JpaRepository<GrupoJugador, GrupoJugadorId> {
    @EntityGraph(attributePaths = {"grupo", "usuario", "asignadoPor"})
    List<GrupoJugador> findByIdGrupoIdOrderByUsuarioNombreAsc(Long grupoId);

    Optional<GrupoJugador> findByIdGrupoIdAndIdUsuarioId(Long grupoId, Long usuarioId);

    boolean existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(Long grupoId, Long usuarioId, Collection<RolGrupo> roles);

    boolean existsByIdUsuarioIdAndRolGrupoIn(Long usuarioId, Collection<RolGrupo> roles);

    /**
     * Quita una membresía con un DELETE directo. Evita modificar la colección
     * {@code Grupo.miembros}: es un bag sobre la misma tabla y Hibernate la reescribiría
     * entera (perdiendo los roles) o intentaría borrar dos veces la misma fila.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM GrupoJugador gj WHERE gj.id.grupoId = :grupoId AND gj.id.usuarioId = :usuarioId")
    int deleteMembresia(@Param("grupoId") Long grupoId, @Param("usuarioId") Long usuarioId);
}
