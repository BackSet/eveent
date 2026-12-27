package com.event.backend.repository;

import com.event.backend.model.Aporte;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

public interface AporteRepository extends JpaRepository<Aporte, Long> {

    @EntityGraph(attributePaths = "usuario")
    List<Aporte> findByCobroIdInOrderByNombreAsc(Collection<Long> cobroIds);

    boolean existsByCobroIdAndPagadoGreaterThan(Long cobroId, BigDecimal monto);

    /** Lo recaudado que ya es de la caja: cobros cerrados y recaudaciones. */
    @Query("SELECT COALESCE(SUM(a.pagado), 0) FROM Aporte a WHERE a.cobro.grupo.id = :grupoId AND a.cobro.cajaChica = true "
            + "AND a.cobro.tipo <> com.event.backend.model.TipoCobro.CELEBRACION "
            + "AND (a.cobro.cerradoEn IS NOT NULL OR a.cobro.tipo = com.event.backend.model.TipoCobro.FONDO)")
    BigDecimal sumEnCaja(@Param("grupoId") Long grupoId);
}
