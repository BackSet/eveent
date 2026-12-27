import type { Cobro, Cuentas } from "@/types";

const LOCALE = "es-EC";

/** "$5", "$4,50" o "-$12". Los centavos solo salen si los hay. */
export function formatDinero(monto: number): string {
  const decimales = Number.isInteger(monto) ? 0 : 2;
  // El español de Ecuador escribe "$-12": el signo se pone aparte.
  const texto = new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(Math.abs(monto));
  return monto < 0 ? `-${texto}` : texto;
}

/** Lo que se escribe en un campo de dinero, con coma o con punto. Null si no es un monto. */
export function leerDinero(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  return /^\d{1,6}(\.\d{0,2})?$/.test(limpio) ? Number(limpio) : null;
}

export const dineroEditable = (monto?: number | null) => (monto ? String(monto).replace(".", ",") : "");

// Se calcula en centavos para no arrastrar errores de decimales.
const centavos = (monto: number) => Math.round(monto * 100);

export const sumar = (a: number, b: number) => (centavos(a) + centavos(b)) / 100;

export const restar = (a: number, b: number) => (centavos(a) - centavos(b)) / 100;

/** Cuotas que cubren un monto entre varias personas: ajustada a 25 centavos y a dólares enteros. */
export function sugerirCuotas(monto: number, personas: number): number[] {
  if (monto <= 0 || personas <= 0) return [];
  const exacta = centavos(monto) / personas;
  return [...new Set([25, 100].map((paso) => (Math.ceil(exacta / paso) * paso) / 100))];
}

/** Lo que pone cada persona si solo se reparte el costo, como lo calcula el servidor: hacia arriba, a 5 centavos. */
export const repartir = (monto: number, personas: number) =>
  personas > 0 ? (Math.ceil(centavos(monto) / personas / 5) * 5) / 100 : 0;

/** La parte de un grupo cuando varios pagan la misma cancha. */
export const parteDe = (monto: number, grupos: number) => Math.ceil(centavos(monto) / grupos) / 100;

/** Lo que sobra (positivo) o falta (negativo) si paga todo el mundo. */
export function diferencia({ costo, aporteCaja, cuota, personas }: { costo: number; aporteCaja: number; cuota: number; personas: number }): number {
  return (centavos(cuota) * personas + centavos(aporteCaja) - centavos(costo)) / 100;
}

/** Un grupo que dejó la caja la sigue viendo mientras quede dinero en ella. */
export const tieneCaja = (c: Cuentas) => c.cajaChica || (c.saldo ?? 0) !== 0;

/** Las fechas sin hora se leen como día local, no como medianoche UTC. */
export const fechaLocal = (fecha: string) => new Date(`${fecha}T00:00`);

export const personas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);

/** Recordatorio para el chat del grupo, con lo que le falta a cada quien. */
export function textoRecordatorio(cobro: Cobro, url: string): string {
  const deben = (cobro.personas ?? []).filter((p) => p.debe > 0);
  return [
    `${cobro.nombre}: falta por pagar`,
    deben.map((p) => `- ${p.nombre}: ${formatDinero(p.debe)}`).join("\n"),
    cobro.sorpresa && `Es sorpresa: ${cobro.homenajeadoNombre} no lo sabe.`,
    url,
  ]
    .filter(Boolean)
    .join("\n\n");
}
