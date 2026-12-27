package com.event.backend.dto.cuenta;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CuentasResponse {
    private Long grupoId;
    private String grupoNombre;
    private Boolean activas;
    private Boolean puedeGestionar;
    /** False si el grupo solo reparte lo que cuesta cada partido. */
    private Boolean cajaChica;
    private BigDecimal cuotaPartido;
    /** Lo que sigue falta si el grupo no lleva cuentas. */
    private BigDecimal saldo;
    /** Parte del saldo comprometida en eventos sin cerrar. */
    private BigDecimal reservado;
    private BigDecimal porCobrar;
    private List<CobroResponse> cobros;
    private List<MovimientoResponse> movimientos;
}
