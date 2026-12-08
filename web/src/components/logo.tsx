import { SITE } from "@/config/site";

/** The Deposits mark: a padlock (indigo) with a return arrow (lime): held safely, then given back. Drawn on a 64 grid; the cut-outs use the panel colour. */
export const INDIGO = "#818CF8";
export const LIME = "#A3E635";
export const CUT = "#0A0D10";
export const MARK: [string, string][] = [
  ["M20 30v-9a12 12 0 0 1 24 0v9h-6v-9a6 6 0 0 0-12 0v9z", INDIGO],
  ["M10 28h44v31H10z", INDIGO],
  ["M26 36a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM24 42h4v9h-4z", CUT],
  ["M48 34.5a14.5 14.5 0 1 1 0 29a14.5 14.5 0 1 1 0-29z", CUT],
  ["M48 37a12 12 0 1 1 0 24a12 12 0 1 1 0-24z", LIME],
  ["M40 49l7-7v4.5h9v5h-9v4.5z", CUT],
];

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(129,140,248,0.4))" } : undefined}>
      {MARK.map(([d, fill], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

/** The brand name as a logo, in indigo. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
