package com.event.backend.repository;

import com.event.backend.model.Invitacion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface InvitacionRepository extends JpaRepository<Invitacion, Long> {
    Optional<Invitacion> findByToken(String token);

    Optional<Invitacion> findFirstByConvocatoriaIdAndCreadoPorIdAndActivoTrueOrderByIdDesc(Long convocatoriaId, Long creadoPorId);

    /** Antes de borrar una convocatoria: suelta las asistencias de sus enlaces y borra los enlaces. */
    @Modifying
    @Query("update Asistencia a set a.invitacion = null where a.invitacion.convocatoria.id = :convocatoriaId")
    void desvincularAsistencias(@Param("convocatoriaId") Long convocatoriaId);

    @Modifying
    @Query("delete from Invitacion i where i.convocatoria.id = :convocatoriaId")
    void deleteByConvocatoriaId(@Param("convocatoriaId") Long convocatoriaId);
}
