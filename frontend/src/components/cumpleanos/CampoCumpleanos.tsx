const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_POR_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const dos = (n: number) => String(n).padStart(2, "0");
const clase = "select-native h-11 w-full rounded-md border border-input pl-3 text-base";

/** Día y mes, sin año. El valor es "MM-dd"; a medio elegir le falta una parte, como "03-". */
export function CampoCumpleanos({ valor, onChange }: { valor: string; onChange: (valor: string) => void }) {
  const [mes = "", dia = ""] = valor.split("-");
  const maximo = mes ? DIAS_POR_MES[Number(mes) - 1] : 31;

  function cambiar(nuevoMes: string, nuevoDia: string) {
    const cabe = !nuevoMes || Number(nuevoDia) <= DIAS_POR_MES[Number(nuevoMes) - 1];
    const d = cabe ? nuevoDia : "";
    onChange(nuevoMes || d ? `${nuevoMes}-${d}` : "");
  }

  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="text-sm font-medium">
        Cumpleaños <span className="font-normal text-muted-foreground">(opcional)</span>
      </legend>
      <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
        <select aria-label="Día" value={dia} onChange={(e) => cambiar(mes, e.target.value)} className={clase}>
          <option value="">Día</option>
          {Array.from({ length: maximo }, (_, i) => dos(i + 1)).map((d) => (
            <option key={d} value={d}>
              {Number(d)}
            </option>
          ))}
        </select>
        <select aria-label="Mes" value={mes} onChange={(e) => cambiar(e.target.value, dia)} className={clase}>
          <option value="">Mes</option>
          {MESES.map((nombre, i) => (
            <option key={nombre} value={dos(i + 1)}>
              {nombre}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-muted-foreground">Lo verá la gente de tus grupos.</p>
    </fieldset>
  );
}
