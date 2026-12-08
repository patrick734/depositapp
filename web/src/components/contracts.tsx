"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts({ index }: { index: string }) {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Deposits", a.deposits],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "A paid deposit sits in the Deposits contract, not with the holder. Nobody can move it except by the rules below, including the Deposits team.",
    "The holder can keep at most the cap shown before paying, only after the end date, only within the settle window, and only with a written reason. The rest always goes back to the payer.",
    "The holder can return the whole deposit at any time. The payer can't take it back early; that's what makes it a deposit.",
    "If the holder doesn't settle within the window, anyone can send the whole deposit back to the payer.",
    "The fee is set when a deposit is asked for (0.5% now, never above 2%) and is taken only from HYPE the holder keeps. Returns and coin deposits are free.",
    "The team can change only the fee for deposits asked for later. Nobody can change a deposit's terms once it's asked for.",
  ];
  return (
    <Section id="contracts" index={index} title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
