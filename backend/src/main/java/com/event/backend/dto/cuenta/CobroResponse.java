package com.event.backend.dto.cuenta;

import com.event.backend.model.MotivoCelebracion;
import com.event.backend.model.TipoCobro;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CobroResponse {
    private Long id;
    private TipoCobro tipo;
    private Long grupoId;
    private String grupoNombre;
    private Long convocatoriaId;
    // Solo en las celebraciones. Si es sorpresa, la persona homenajeada nunca recibe este cobro.
    private MotivoCelebracion motivo;
    private LocalDate fechaEspecial;
    private String concepto;
    private Boolean sorpresa;
    private Long homenajeadoId;
    private String homenajeadoNombre;
    private String nombre;
    private LocalDate fecha;
    /** El partido se canceló: ya nadie debe nada. */
    private Boolean cancelado;
    private BigDecimal costo;
    /** Lo que cuesta la cancha entera si este grupo solo paga una parte. */
    private BigDecimal costoTotal;
    private BigDecimal cuota;
    /** False si lo que sobra o falta no va a ninguna caja. */
    private Boolean cajaChica;
    /** La cuota sale de repartir el costo: cambia según cuánta gente juegue. */
    private Boolean seReparte;
    /** False en un partido entre grupos si el costo de la cancha lo puso el otro. Solo al abrir un cobro concreto. */
    private Boolean puedeCambiarCosto;
    private BigDecimal aporteCaja;
    private LocalDateTime cerradoEn;
    private BigDecimal recaudado;
    private BigDecimal porCobrar;
    /** Cuánta gente tiene que pagar y cuánta lo ha hecho del todo. */
    private Integer pagan;
    private Integer alDia;
    /** Entre cuánta gente se reparte un partido, según sus plazas. Solo al abrir un cobro concreto. */
    private Integer previstas;
    private Boolean puedeGestionar;
    /** Quien consulta, si participa o ha pagado. */
    private PersonaCobroResponse yo;
    /** Solo para quien organiza el grupo y al abrir un cobro concreto. */
    private List<PersonaCobroResponse> personas;
}
