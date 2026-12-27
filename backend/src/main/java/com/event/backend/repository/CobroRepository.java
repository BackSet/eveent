package com.event.backend.repository;

import com.event.backend.model.Cobro;
import com.event.backend.model.TipoCobro;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CobroRepository extends JpaRepository<Cobro, Long> {

    @EntityGraph(attributePaths = {"grupo", "convocatoria"})
    List<Cobro> findByGrupoIdOrderByIdDesc(Long grupoId);

    @EntityGraph(attributePaths = {"grupo", "convocatoria"})
    List<Cobro> findByConvocatoriaIdAndTipoOrderById(Long convocatoriaId, TipoCobro tipo);

    @EntityGraph(attributePaths = {"grupo", "convocatoria"})
    List<Cobro> findByConvocatoriaIdOrderById(Long convocatoriaId);

    List<Cobro> findByGrupoIdInAndTipo(Collection<Long> grupoIds, TipoCobro tipo);

    Optional<Cobro> findFirstByGrupoIdAndTipoOrderByIdDesc(Long grupoId, TipoCobro tipo);

    /** Lo que han costado los partidos y eventos ya cerrados que se pagan con la caja. */
    @Query("SELECT COALESCE(SUM(c.costo), 0) FROM Cobro c WHERE c.grupo.id = :grupoId AND c.cerradoEn IS NOT NULL "
            + "AND c.cajaChica = true AND c.tipo <> com.event.backend.model.TipoCobro.CELEBRACION")
    BigDecimal sumCostosCerrados(@Param("grupoId") Long grupoId);

    /** Dinero de la caja comprometido en eventos sin cerrar. */
    @Query("SELECT COALESCE(SUM(c.aporteCaja), 0) FROM Cobro c WHERE c.grupo.id = :grupoId AND c.cerradoEn IS NULL")
    BigDecimal sumReservado(@Param("grupoId") Long grupoId);

    /** Cobros en los que una persona participa: los de grupos con las cuentas activas y las celebraciones que no son sorpresa para ella. */
    @EntityGraph(attributePaths = {"grupo", "convocatoria"})
    @Query("SELECT c FROM Cobro c WHERE (c.grupo.cuentasActivas = true OR c.tipo = com.event.backend.model.TipoCobro.CELEBRACION) "
            + "AND (c.sorpresa = false OR c.homenajeado.id IS NULL OR c.homenajeado.id <> :usuarioId) AND ("
            + "EXISTS (SELECT 1 FROM Aporte a WHERE a.cobro = c AND a.usuario.id = :usuarioId) "
            + "OR EXISTS (SELECT 1 FROM Asistencia s WHERE s.convocatoria = c.convocatoria AND s.usuario.id = :usuarioId "
            + "AND s.estado = com.event.backend.model.EstadoAsistencia.ASISTIRE)) ORDER BY c.id")
    List<Cobro> findDeUsuario(@Param("usuarioId") Long usuarioId);
}
