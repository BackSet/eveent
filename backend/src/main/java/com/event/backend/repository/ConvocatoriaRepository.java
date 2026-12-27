package com.event.backend.repository;

import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoConvocatoria;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ConvocatoriaRepository extends JpaRepository<Convocatoria, Long> {
    @EntityGraph(value = "Convocatoria.withDeporteAndCreador")
    List<Convocatoria> findAll();

    @EntityGraph(value = "Convocatoria.withDeporteAndCreador")
    List<Convocatoria> findByEstado(EstadoConvocatoria estado);

    @EntityGraph(value = "Convocatoria.withDeporteAndCreador")
    List<Convocatoria> findByEstadoNot(EstadoConvocatoria estado);

    @EntityGraph(value = "Convocatoria.withDeporteAndCreador")
    List<Convocatoria> findByCreadoPorId(Long creadoPorId);

    @EntityGraph(value = "Convocatoria.withDeporteAndCreador")
    Optional<Convocatoria> findById(Long id);

    @EntityGraph(value = "Convocatoria.withDeporteAndCreador")
    List<Convocatoria> findByEstadoAndFechaHoraBefore(EstadoConvocatoria estado, LocalDateTime fechaHora);

    /** Bloquea el partido mientras se decide quién es el rival, para que no lo acepten dos grupos a la vez. */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Convocatoria c WHERE c.id = :id")
    Optional<Convocatoria> bloquear(@Param("id") Long id);

    Optional<Convocatoria> findFirstByConfiguracionRecurrenteIdAndIdNotOrderByFechaHoraDesc(Long configuracionId, Long id);

    /** Partidos que una regla ya creó para un día, o que se abren a la hora en que se abriría el de ese día. */
    @Query("SELECT c.fechaHora FROM Convocatoria c WHERE c.configuracionRecurrente.id = :configuracionId "
            + "AND (c.fechaHora BETWEEN :desde AND :hasta OR c.fechaAperturaInscripcion = :apertura)")
    List<LocalDateTime> findFechasCreadas(@Param("configuracionId") Long configuracionId, @Param("desde") LocalDateTime desde,
                                          @Param("hasta") LocalDateTime hasta, @Param("apertura") LocalDateTime apertura);

    /** Partidos de un grupo, solos o por equipos, entre dos fechas. */
    @Query("SELECT c FROM Convocatoria c WHERE c.estado IN :estados AND c.fechaHora BETWEEN :desde AND :hasta AND (c.grupo.id = :grupoId "
            + "OR EXISTS (SELECT 1 FROM ConvocatoriaGrupoEquipo e WHERE e.convocatoria = c AND e.grupo.id = :grupoId)) ORDER BY c.fechaHora")
    List<Convocatoria> findDeGrupoEntre(@Param("grupoId") Long grupoId, @Param("estados") List<EstadoConvocatoria> estados,
                                        @Param("desde") LocalDateTime desde, @Param("hasta") LocalDateTime hasta);

    @Query("SELECT c FROM Convocatoria c WHERE c.configuracionRecurrente.id = :configuracionId")
    List<Convocatoria> findByConfiguracionRecurrenteId(@Param("configuracionId") Long configuracionId);

    @org.springframework.data.jpa.repository.Modifying
    @Query("UPDATE Convocatoria c SET c.deporte = null WHERE c.deporte.id = :deporteId")
    void nullifyDeporte(@Param("deporteId") Long deporteId);

    @org.springframework.data.jpa.repository.Modifying
    @Query("UPDATE Convocatoria c SET c.grupo = null WHERE c.grupo.id = :grupoId")
    void nullifyGrupo(@Param("grupoId") Long grupoId);
}