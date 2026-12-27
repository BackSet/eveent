package com.event.backend.repository;

import com.event.backend.model.MovimientoCaja;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface MovimientoCajaRepository extends JpaRepository<MovimientoCaja, Long> {

    @EntityGraph(attributePaths = "autor")
    List<MovimientoCaja> findByGrupoId(Long grupoId);

    /** Entradas menos gastos anotados a mano. */
    @Query("SELECT COALESCE(SUM(CASE WHEN m.tipo = com.event.backend.model.TipoMovimientoCaja.INGRESO THEN m.monto ELSE -m.monto END), 0) "
            + "FROM MovimientoCaja m WHERE m.grupo.id = :grupoId")
    BigDecimal sumNeto(@Param("grupoId") Long grupoId);
}
