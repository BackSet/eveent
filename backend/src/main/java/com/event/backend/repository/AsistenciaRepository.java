package com.event.backend.repository;

import com.event.backend.model.Asistencia;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.TipoConfirmacion;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AsistenciaRepository extends JpaRepository<Asistencia, Long> {
    @EntityGraph(value = "Asistencia.withRelations")
    List<Asistencia> findByConvocatoriaId(Long convocatoriaId);

    @EntityGraph(value = "Asistencia.withRelations")
    Optional<Asistencia> findByConvocatoriaIdAndUsuarioId(Long convocatoriaId, Long usuarioId);

    @EntityGraph(value = "Asistencia.withRelations")
    List<Asistencia> findByUsuarioId(Long usuarioId);

    @EntityGraph(value = "Asistencia.withRelations")
    List<Asistencia> findByUsuarioIdAndEstado(Long usuarioId, EstadoAsistencia estado);

    @EntityGraph(value = "Asistencia.withRelations")
    List<Asistencia> findByConvocatoriaIdAndEstado(Long convocatoriaId, EstadoAsistencia estado);

    @EntityGraph(value = "Asistencia.withRelations")
    List<Asistencia> findByConvocatoriaIdInAndEstado(java.util.Collection<Long> convocatoriaIds, EstadoAsistencia estado);

    long countByConvocatoriaIdAndEstado(Long convocatoriaId, EstadoAsistencia estado);

    /** Pares [convocatoriaId, total] en una sola consulta, para no contar convocatoria por convocatoria. */
    @org.springframework.data.jpa.repository.Query("SELECT a.convocatoria.id, COUNT(a) FROM Asistencia a "
            + "WHERE a.convocatoria.id IN :ids AND a.estado = :estado GROUP BY a.convocatoria.id")
    List<Object[]> countByConvocatoriaIdsAndEstado(
            @org.springframework.data.repository.query.Param("ids") List<Long> ids,
            @org.springframework.data.repository.query.Param("estado") EstadoAsistencia estado);

    /** Ternas [convocatoriaId, asistenciaId, estado] de una persona. */
    @org.springframework.data.jpa.repository.Query("SELECT a.convocatoria.id, a.id, a.estado FROM Asistencia a "
            + "WHERE a.convocatoria.id IN :ids AND a.usuario.id = :usuarioId")
    List<Object[]> findRespuestasDeUsuario(
            @org.springframework.data.repository.query.Param("ids") List<Long> ids,
            @org.springframework.data.repository.query.Param("usuarioId") Long usuarioId);

    /** Convocatorias de una persona según su respuesta y el estado del partido, de la más cercana a la más lejana. */
    @org.springframework.data.jpa.repository.Query("SELECT c FROM Asistencia a JOIN a.convocatoria c "
            + "WHERE a.usuario.id = :usuarioId AND a.estado IN :respuestas AND c.estado IN :estados ORDER BY c.fechaHora")
    List<com.event.backend.model.Convocatoria> findConvocatoriasDeUsuario(
            @org.springframework.data.repository.query.Param("usuarioId") Long usuarioId,
            @org.springframework.data.repository.query.Param("respuestas") List<EstadoAsistencia> respuestas,
            @org.springframework.data.repository.query.Param("estados") List<com.event.backend.model.EstadoConvocatoria> estados);

    long countByConvocatoriaIdAndBandoIdAndTipoConfirmacion(Long convocatoriaId, Long bandoId, TipoConfirmacion tipoConfirmacion);

    @EntityGraph(value = "Asistencia.withRelations")
    List<Asistencia> findByConvocatoriaIdAndBandoIdAndTipoConfirmacionOrderByFechaRespuestaAsc(
            Long convocatoriaId,
            Long bandoId,
            TipoConfirmacion tipoConfirmacion);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("UPDATE Asistencia a SET a.posicionPreferida = null WHERE a.posicionPreferida.id IN :posIds")
    void nullifyPosicionPreferida(@org.springframework.data.repository.query.Param("posIds") List<Long> posIds);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("UPDATE Asistencia a SET a.posicionAsignada = null WHERE a.posicionAsignada.id IN :posIds")
    void nullifyPosicionAsignada(@org.springframework.data.repository.query.Param("posIds") List<Long> posIds);
}
