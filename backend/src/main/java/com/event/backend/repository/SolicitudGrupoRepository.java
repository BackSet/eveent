package com.event.backend.repository;

import com.event.backend.model.EstadoSolicitudGrupo;
import com.event.backend.model.SolicitudGrupo;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface SolicitudGrupoRepository extends JpaRepository<SolicitudGrupo, Long> {
    List<SolicitudGrupo> findByGrupoIdAndEstadoOrderByFechaCreacionAsc(Long grupoId, EstadoSolicitudGrupo estado);

    List<SolicitudGrupo> findByGrupoIdInAndEstadoOrderByFechaCreacionAsc(Collection<Long> grupoIds, EstadoSolicitudGrupo estado);

    boolean existsByGrupoIdAndUsuarioIdAndEstado(Long grupoId, Long usuarioId, EstadoSolicitudGrupo estado);
}
