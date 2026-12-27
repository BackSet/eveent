package com.event.backend.repository;

import com.event.backend.model.AvisoLectura;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AvisoLecturaRepository extends JpaRepository<AvisoLectura, Long> {

    Optional<AvisoLectura> findByConvocatoriaIdAndUsuarioId(Long convocatoriaId, Long usuarioId);

    List<AvisoLectura> findByConvocatoriaId(Long convocatoriaId);

    /** Guarda la lectura sin retroceder nunca y sin chocar si llegan dos a la vez. */
    @Modifying(flushAutomatically = true)
    @Query(nativeQuery = true, value = "INSERT INTO avisos_lecturas (convocatoria_id, usuario_id, leido_en) "
            + "VALUES (:convocatoriaId, :usuarioId, :leidoEn) "
            + "ON CONFLICT (convocatoria_id, usuario_id) "
            + "DO UPDATE SET leido_en = GREATEST(avisos_lecturas.leido_en, EXCLUDED.leido_en)")
    void marcar(@Param("convocatoriaId") Long convocatoriaId,
                @Param("usuarioId") Long usuarioId,
                @Param("leidoEn") LocalDateTime leidoEn);
}
