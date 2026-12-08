"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { useNames, ZERO } from "@/lib/coins";
import { short } from "@/lib/format";
import { useMounted, useNow } from "@/lib/hooks";
import { allIds, amountText, phase, same, status, toneClass, useDeposits, useTokenMeta, useWalletIds, type Deposit } from "@/lib/deposits";
import { dateText } from "./send";
import { Section } from "./ui";

/** Deposits as rows: what for, amount, the other side, the end date, status. */
function DepositRows({ list, empty, wallet }: { list: Deposit[]; empty: string; wallet: Address }) {
  const names = useNames(list.flatMap((d) => [d.holder, d.payer]));
  const meta = useTokenMeta(list.map((d) => d.token));
  const now = useNow();
  const mounted = useMounted();
  if (!list.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line border border-line">
      {list.map((d) => {
        const m = meta(d.token);
        const st = status(d, mounted ? now : 0);
        const holding = same(d.holder, wallet);
        const other = holding ? d.payer : d.holder;
        const otherText = other === ZERO ? "anyone" : (names(other) ?? short(other));
        return (
          <Link key={d.id.toString()} href={`/deposit/${d.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] text-text">
                <span className="num text-[12px] text-dim">#{d.id.toString()} </span>
                {d.memo}
              </span>
              <span className="num block text-[11.5px] text-muted">
                {holding ? "payer" : "held by"} {otherText}
                {mounted ? ` · ends ${dateText(d.endsAt)}` : ""}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="num text-[13px] text-text">
                {amountText(d.amount, m.decimals)} {m.symbol}
              </span>
              <span className={`chip ${toneClass[st.tone]}`}>{st.text}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** The connected wallet's deposits. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  const off = !IS_LIVE ? "This fills in once the contract is live." : !address ? "Connect your wallet to see your deposits." : null;
  return (
    <Section id="mine" index={index} title="Your deposits">
      {off ? <p className="text-[13px] text-muted">{off}</p> : <WalletDeposits wallet={address!} you />}
    </Section>
  );
}

/** Any wallet's deposits: waiting for it to pay, ones it holds, ones it paid. */
export function WalletDeposits({ wallet, you = false }: { wallet: Address; you?: boolean }) {
  const ids = useWalletIds(wallet);
  const { list, loading } = useDeposits(allIds(ids.held, ids.paid));
  if (!IS_LIVE) return <p className="text-[13px] text-muted">Deposits appear here once the contract is live.</p>;
  if (ids.loading || loading) return <p className="text-[13px] text-muted">Loading…</p>;
  const toPay = list.filter((d) => ids.paid.includes(d.id) && phase(d, 0) === "waiting");
  const holding = list.filter((d) => same(d.holder, wallet));
  const paid = list.filter((d) => ids.paid.includes(d.id) && d.state !== 0);
  const groups: [string, Deposit[], string][] = [
    [you ? "To pay" : "Asked to pay", toPay, you ? "Nothing to pay. Requests that name your wallet show up here." : "None."],
    [you ? "Holding: deposits you asked for" : "Deposits it holds", holding, you ? "You haven't asked for a deposit yet." : "None."],
    [you ? "Paid by you" : "Paid by it", paid, "None yet."],
  ];
  return (
    <div className="space-y-5">
      {groups.map(([title, l, empty]) => (
        <div key={title}>
          <span className="label mb-2 block">
            {title}
            {l.length ? ` · ${l.length}` : ""}
          </span>
          <DepositRows list={l} empty={empty} wallet={wallet} />
        </div>
      ))}
    </div>
  );
}
