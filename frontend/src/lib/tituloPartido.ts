/** «Fútbol del jueves»: nombre razonable para quien no quiere pensar uno. */
export function sugerirTitulo(deporte?: string, fecha?: Date | null): string {
  if (!deporte) return "Partido";
  if (!fecha) return deporte;
  return `${deporte} del ${fecha.toLocaleDateString("es-ES", { weekday: "long" })}`;
}
