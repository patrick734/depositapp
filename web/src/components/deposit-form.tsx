"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isAddress, parseEventLogs, type Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { depositsAbi } from "@/lib/abis";
import { deposits, ZERO } from "@/lib/coins";
import { explain, useReadyWallet } from "@/lib/hooks";
import { HYPE, amountText, daysText, same, textBytes, toUnits, useTokenMeta, useWalletInput } from "@/lib/deposits";
import { Note, chip, useSend } from "./send";

const input = "h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60";

/** Ask for a deposit: what for, how much of which coin, the most you may keep, who pays, when it ends. */
export function DepositForm() {
  const router = useRouter();
  const { address } = useAccount();
  const D = SITE.deposit;
  const [memo, setMemo] = useState("");
  const [amountIn, setAmountIn] = useState("");
  const [coinMode, setCoinMode] = useState<"hype" | "coin">("hype");
  const [coinIn, setCoinIn] = useState("");
  const [pct, setPct] = useState<number>(D.defaultClaimPercent);
  const [oneWallet, setOneWallet] = useState(false);
  const [payerIn, setPayerIn] = useState("");
  const [endDays, setEndDays] = useState<number>(D.defaultEndDays);
  const [payByDays, setPayByDays] = useState(0);
  const [windowDays, setWindowDays] = useState<number>(D.defaultWindowDays);
  const feeBps = Number((useReadContract({ ...deposits, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined) ?? 0);
  const { busy, msg, run } = useSend();
  const { ensure } = useReadyWallet();
  const [connectErr, setConnectErr] = useState<string | null>(null);

  const token: Address | undefined = coinMode === "hype" ? HYPE : isAddress(coinIn.trim()) ? (coinIn.trim() as Address) : undefined;
  const meta = useTokenMeta(token && token !== HYPE ? [token] : []);
  const m = token ? meta(token) : undefined;
  const amount = m?.ok ? toUnits(amountIn, m.decimals) : undefined;
  const payerW = useWalletInput(oneWallet ? payerIn : "");
  const payer = oneWallet ? payerW.address : ZERO;
  const payBy = payByDays < endDays ? payByDays : 0;
  const capAmount = amount ? (amount * BigInt(pct)) / 100n : undefined;

  const problem = !IS_LIVE
    ? "Deposits isn't live yet."
    : !memo.trim()
      ? "Say what the deposit is for."
      : textBytes(memo.trim()) > D.maxText
        ? `Keep it to ${D.maxText} characters.`
        : coinMode === "coin" && !token
          ? "Paste the coin's address."
          : !m?.ok
            ? "That address isn't a coin on Elysium."
            : !amount
              ? "Enter the amount."
              : oneWallet && !payer
                ? payerW.looking
                  ? "Looking up the wallet…"
                  : "Enter the wallet that should pay."
                : oneWallet && same(payer, address)
                  ? "You can't pay your own deposit."
                  : null;

  const make = () =>
    run((w) => {
      const now = Math.floor(Date.now() / 1000);
      return w({
        ...deposits,
        functionName: "request",
        args: [payer!, token!, amount!, pct * 100, payBy ? now + payBy * 86_400 : 0, now + endDays * 86_400, windowDays * 86_400, memo.trim()],
      });
    }, "Your request is ready. Opening it…").then((r) => {
      if (!r) return;
      const ev = parseEventLogs({ abi: depositsAbi, logs: r.logs, eventName: "Requested" })[0];
      if (ev) router.push(`/deposit/${ev.args.id}`);
    });

  const connect = async () => {
    try {
      await ensure();
    } catch (e) {
      setConnectErr(explain(e));
    }
  };
  const sym = m?.ok ? m.symbol : "";

  return (
    <div className="space-y-4">
      <div>
        <span className="label block">What it&apos;s for</span>
        <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="e.g. Flat, 5 nights · Camera rental · Booking for Saturday" aria-label="what for" className={`mt-1.5 ${input}`} />
      </div>

      <div className="space-y-1.5">
        <span className="label block">Deposit</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCoinMode("hype")} className={chip(coinMode === "hype")}>
            HYPE
          </button>
          <button type="button" onClick={() => setCoinMode("coin")} className={chip(coinMode === "coin")}>
            Another coin
          </button>
        </div>
        {coinMode === "coin" && <input value={coinIn} onChange={(e) => setCoinIn(e.target.value.trim())} placeholder="0x… coin address" aria-label="coin" spellCheck={false} className={`num ${input}`} />}
        <div className="flex items-center gap-2">
          <input value={amountIn} onChange={(e) => setAmountIn(e.target.value)} placeholder="0.0" inputMode="decimal" aria-label="amount" className={`num ${input}`} />
          <span className="num w-24 flex-none truncate text-[13px] text-soft">{sym || "—"}</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="label block">The most you can keep</span>
        <div className="flex flex-wrap gap-2">
          {D.claimPercents.map((p) => (
            <button key={p} type="button" onClick={() => setPct(p)} className={chip(pct === p)}>
              {p === 100 ? "All of it" : `${p}%`}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted">The payer sees this cap before paying. You can never keep more, and you must give a reason for anything you keep.</p>
      </div>

      <div className="space-y-1.5">
        <span className="label block">Who pays it</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOneWallet(false)} className={chip(!oneWallet)}>
            Anyone with the link
          </button>
          <button type="button" onClick={() => setOneWallet(true)} className={chip(oneWallet)}>
            One wallet
          </button>
        </div>
        {oneWallet && <input value={payerIn} onChange={(e) => setPayerIn(e.target.value.trim())} placeholder="0x… or name.ely" aria-label="payer" spellCheck={false} className={`num ${input}`} />}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <span className="label block">Ends in</span>
          <div className="flex flex-wrap gap-2">
            {D.endDays.map((d) => (
              <button key={d} type="button" onClick={() => setEndDays(d)} className={chip(endDays === d)}>
                {daysText(d)}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <span className="label block">Pay within</span>
          <div className="flex flex-wrap gap-2">
            {D.payByDays
              .filter((d) => d < endDays)
              .map((d) => (
                <button key={d} type="button" onClick={() => setPayByDays(d)} className={chip(payBy === d)}>
                  {d ? daysText(d) : "Until it ends"}
                </button>
              ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <span className="label block">Time to settle</span>
          <div className="flex flex-wrap gap-2">
            {D.windowDays.map((d) => (
              <button key={d} type="button" onClick={() => setWindowDays(d)} className={chip(windowDays === d)}>
                {daysText(d)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {amount && capAmount !== undefined && m && (
        <div className="border border-line bg-panel-2 px-3.5 py-3 text-[13px] leading-relaxed text-soft">
          The payer locks <b className="text-text">{amountText(amount, m.decimals)} {sym}</b>. It&apos;s held for {daysText(endDays)}; you can return it early at any time. Then you have{" "}
          {daysText(windowDays)} to return it, or keep up to <b className="text-gold">{amountText(capAmount, m.decimals)} {sym}</b> with a reason and return the rest. If you do nothing, anyone can
          return it in full. {token === HYPE ? `${feeBps / 100}% of anything you keep goes to the fee vault; returns are free.` : "No fee on coin deposits."}
        </div>
      )}

      {!address ? (
        <button type="button" onClick={() => void connect()} className="btn btn-gold h-11 w-full">
          Connect wallet
        </button>
      ) : (
        <button type="button" onClick={() => void make()} disabled={!!problem || !!busy} className="btn btn-gold h-11 w-full">
          {busy ?? "Ask for the deposit"}
        </button>
      )}
      {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
      {connectErr && <p className="text-[12px] text-amber">{connectErr}</p>}
      <Note msg={msg} />
    </div>
  );
}
