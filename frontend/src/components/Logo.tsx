import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Trazados de «Event» en Archivo Expanded: el logotipo se ve igual aunque la fuente no haya cargado. */
const LETRAS_EVENT = [
  { transform: "translate(0 0)", d: "M254.2 0 1.1 527.8H223.5L318.6 297.2Q324.8 282.2 332.9 259.8Q341 237.3 349.6 214.6Q358.1 192 363.8 174.3H373.4Q379.8 192.7 388.2 215.8Q396.5 238.9 405.2 261.3Q414 283.8 420.2 298.8L512.3 527.8H726.7L473.6 0Z" },
  { transform: "translate(728 0)", d: "M406.8 -12Q296.3 -12 213.5 17.1Q130.8 46.2 85 107.6Q39.2 169 39.2 263.8Q39.2 356.5 84.4 418Q129.5 479.5 210.3 509.7Q291 539.8 397.9 539.8Q509.9 539.8 590.2 510.4Q670.6 481.1 713.6 420.7Q756.5 360.2 756.5 267V226.7H252.9Q255.1 186.9 273.6 160.9Q292.1 134.9 326.6 122.7Q361.2 110.4 409.2 110.4Q437.4 110.4 461.8 116.2Q486.2 122 504.4 132.4Q522.6 142.7 532.9 156.5Q543.1 170.3 543.8 186.6H754.8Q754.8 138.9 728.2 101.9Q701.5 64.8 654.1 39.5Q606.8 14.1 543.4 1.1Q480 -12 406.8 -12ZM253.7 326.4H538Q538 346.1 528.7 362.5Q519.5 378.9 502 391.2Q484.6 403.6 460.1 410.5Q435.7 417.3 406.1 417.3Q360.5 417.3 328.3 405.6Q296.2 393.9 277.4 373.1Q258.7 352.4 253.7 326.4Z" },
  { transform: "translate(1524 0)", d: "M62.5 0V527.8H228.3L242.2 440.9H251.2Q278.6 476.8 315.2 498.4Q351.8 520 393.3 529.9Q434.8 539.8 476.9 539.8Q554.8 539.8 606.6 514.8Q658.4 489.9 684.6 439.8Q710.7 389.7 710.7 315.2V0H506.4V288.9Q506.4 312.8 499.6 332.5Q492.8 352.1 479.5 365.4Q466.3 378.6 446.4 385.7Q426.5 392.9 399.6 392.9Q361.8 392.9 331.8 377.6Q301.8 362.3 284.3 335.3Q266.9 308.3 266.9 273.1V0Z" },
  { transform: "translate(2296 0)", d: "M346.4 -12Q277.6 -12 229.3 2.5Q180.9 16.9 155.5 53.6Q130.2 90.4 130.2 156.9V394.5H26.1V527.8H138L178.4 686.4H334.5V527.8H483.7V394.5H334.5V200.9Q334.5 162.3 351.5 141.8Q368.5 121.2 419.3 121.2H483.7V6.5Q469.7 1.5 444 -2.8Q418.2 -7.2 391.6 -9.6Q365 -12 346.4 -12Z" },
];

const SIMBOLO = "M0 0H56V15H16V24.5H31V39.5H16V49H56V64H0Z";

/** La E con el punto naranja: el jugador que faltaba. */
export function LogoSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 64" className={cn("h-7 w-auto shrink-0", className)} aria-hidden>
      <path fill="currentColor" d={SIMBOLO} />
      <circle cx="46" cy="32" r="10" className="fill-primary" />
    </svg>
  );
}

/** Logotipo completo. Toma el color del texto; el punto siempre es naranja. */
export function Logo({ className }: { className?: string }) {
  // El dibujo del logotipo dice «Event»: con otro nombre se compone símbolo + texto.
  if (APP_NAME !== "Event") {
    return (
      <span className={cn("inline-flex h-7 items-center gap-2 text-foreground", className)}>
        <LogoSymbol className="h-full" />
        <span className="font-display text-xl font-bold">{APP_NAME}</span>
      </span>
    );
  }
  return (
    <svg
      viewBox="0 0 323.5 65"
      role="img"
      aria-label={APP_NAME}
      className={cn("h-7 w-auto shrink-0 text-foreground", className)}
    >
      <path fill="currentColor" d={SIMBOLO} />
      <circle cx="46" cy="32" r="10" className="fill-primary" />
      <g fill="currentColor" transform="translate(60.5 64) scale(0.09329 -0.09329)">
        {LETRAS_EVENT.map((letra) => (
          <path key={letra.transform} transform={letra.transform} d={letra.d} />
        ))}
      </g>
    </svg>
  );
}
