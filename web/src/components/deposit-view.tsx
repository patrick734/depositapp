"use client";

import Link from "next/link";
import { useState } from "react";
import { formatUnits, type Address } from "viem";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { deposits, useNames, ZERO } from "@/lib/coins";
import { short } from "@/lib/format";
import { explain, useMounted, useNow, useReadyWallet } from "@/lib/hooks";
import {
  HYPE,
  amountText,
  cap,
  daysText,
  feeOn,
  payDeadline,
  pctText,
  phase,
  same,
  status,
  textBytes,
  toUnits,
  toneClass,
  useDeposit,
  useOwed,
  useTokenMeta,
  windowEnds,
  type Deposit,
  type TokenMeta,
} from "@/lib/deposits";
import { Note, dateText, until, useSend } from "./send";

type Who = (w: Address) => string;
type Send = ReturnType<typeof useSend>;

/** One deposit: what it's for, the terms, where it stands, and what the viewer can do with it. */
export function DepositView({ id }: { id: bigint }) {
  const { address } = useAccount();
  const now = useNow();
  const mounted = useMounted();
  const { d, loading } = useDeposit(id);
  const names = useNames(d ? [d.holder, d.payer] : []);
  const meta = useTokenMeta(d ? [d.token] : []);
  // One sender for every action, kept above the boxes so its message stays on screen after the box it came from goes.
  const act = useSend();
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Deposits appear here once the contract is live.</p>;
  if (loading) return <p className="panel p-5 text-[14px] text-muted">Loading deposit #{id.toString()}…</p>;
  if (!d || d.holder === ZERO) return <p className="panel p-5 text-[14px] text-soft">There&apos;s no deposit #{id.toString()}.</p>;
  const who: Who = (w) => (names(w) ?? short(w)) + (same(w, address) ? " (you)" : "");
  const m = meta(d.token);
  const t = mounted ? now : 0;
  const ph = phase(d, t);
  const st = status(d, t);
  const isHolder = same(address, d.holder);
  const when = (x: number) => (mounted ? dateText(x) : "…");

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label">Deposit #{d.id.toString()}</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{d.memo}</h1>
            <p className="num mt-1 text-[12px] text-muted">
              held by{" "}
              <Link href={`/wallet/${d.holder}`} className="text-soft hover:text-sea">
                {who(d.holder)}
              </Link>{" "}
              · asked {mounted ? dateText(d.createdAt) : ""}
            </p>
          </div>
          <span className={`chip ${toneClass[st.tone]}`}>
            <span className="dot !h-1.5 !w-1.5" />
            {st.text}
          </span>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="border border-gold/40 bg-panel-2 px-3.5 py-3">
            <span className="label block">Deposit</span>
            <p className="num mt-1 text-[28px] font-semibold text-gold sm:text-[34px]">
              {amountText(d.amount, m.decimals)} <span className="text-[18px] text-soft sm:text-[22px]">{m.symbol}</span>
            </p>
            {d.token !== HYPE && (
              <p className="num mt-1 break-all text-[11.5px] text-muted">
                coin{" "}
                <a href={`${ELYSIUM.explorer}/address/${d.token}`} target="_blank" rel="noreferrer" className="hover:text-sea">
                  {d.token}
                </a>
              </p>
            )}
          </div>
          <div className="border border-line bg-panel-2 px-3.5 py-3">
            <span className="label block">Most the holder can keep</span>
            <p className="num mt-1 text-[22px] font-semibold text-text sm:text-[26px]">
              {amountText(cap(d), m.decimals)} <span className="text-[15px] text-soft">{m.symbol}</span>
            </p>
            <p className="num mt-1 text-[11.5px] text-muted">
              {pctText(d.maxClaimBps)} of it · with a reason · the rest always goes back
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 sm:grid-cols-4">
          <Fact label="Paid by" value={d.payer === ZERO ? "Anyone with the link" : who(d.payer)} href={d.payer === ZERO ? undefined : `/wallet/${d.payer}`} />
          <Fact label={d.state === 0 ? "Pay before" : "Paid"} value={d.state === 0 ? when(payDeadline(d)) : d.paidAt ? when(d.paidAt) : "Never"} accent={ph === "unpaid"} />
          <Fact label="Held until" value={`${when(d.endsAt)}${ph === "held" && mounted ? ` (${until(d.endsAt, now)})` : ""}`} />
          <Fact label="Time to settle" value={`${daysText(d.window / 86_400)} · ${d.token === HYPE ? `${d.feeBps / 100}% fee` : "no fee"}`} accent={ph === "settling"} />
        </div>
        {d.state === 0 && <ShareBox id={d.id} />}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Timeline d={d} m={m} who={who} mounted={mounted} now={now} />
        <div className="space-y-4">
          {ph === "waiting" && !isHolder && <PayBox d={d} m={m} who={who} pay={act} />}
          {isHolder && ph !== "done" && ph !== "cancelled" && <HolderBox d={d} m={m} ph={ph} now={now} act={act} />}
          {ph === "returnable" && !isHolder && <RefundBox d={d} m={m} who={who} act={act} />}
          {(ph === "done" || ph === "cancelled" || ph === "unpaid") && <Result d={d} m={m} who={who} mounted={mounted} />}
          {act.msg && (
            <div className="panel p-4 sm:p-5">
              <Note msg={act.msg} />
            </div>
          )}
          <OwedBox token={d.token} m={m} />
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value, href, accent }: { label: string; value: string; href?: string; accent?: boolean }) {
  const cls = `num mt-1 block truncate text-[13.5px] ${accent ? "text-amber" : "text-soft"}`;
  return (
    <div className="min-w-0 border border-line bg-panel-2 px-3 py-2.5">
      <span className="label block truncate">{label}</span>
      {href ? (
        <Link href={href} className={`${cls} hover:text-sea`}>
          {value}
        </Link>
      ) : (
        <span className={cls}>{value}</span>
      )}
    </div>
  );
}

/** The deposit's link, to send to whoever pays it. */
function ShareBox({ id }: { id: bigint }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard
      .writeText(`${window.location.origin}/deposit/${id}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
      <span className="text-[13px] text-soft">Send this page&apos;s link to whoever pays. They see the terms, connect a wallet and pay in one click.</span>
      <button type="button" onClick={() => void copy()} className="btn h-9">
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

/** What happened and what happens next, in order. */
function Timeline({ d, m, who, mounted, now }: { d: Deposit; m: TokenMeta; who: Who; mounted: boolean; now: number }) {
  const when = (x: number) => (mounted ? dateText(x) : "");
  const done = (x: number) => mounted && x <= now;
  const rows: { at: number; text: string; past: boolean }[] = [{ at: d.createdAt, text: `${who(d.holder)} asked for ${amountText(d.amount, m.decimals)} ${m.symbol}`, past: true }];
  if (d.state === 3) rows.push({ at: d.settledAt, text: "Cancelled before it was paid", past: true });
  else if (d.state === 0) {
    rows.push({ at: payDeadline(d), text: "Last moment to pay it", past: done(payDeadline(d)) });
  } else {
    rows.push({ at: d.paidAt, text: `${who(d.payer)} paid it; it's locked in the contract`, past: true });
    if (d.state === 2 && d.settledAt < d.endsAt) rows.push({ at: d.settledAt, text: "The holder returned it early, in full", past: true });
    else {
      rows.push({ at: d.endsAt, text: `Holding ends; the holder has ${daysText(d.window / 86_400)} to settle`, past: done(d.endsAt) });
      if (d.state === 2) {
        const kept = d.claimed > 0n ? `${amountText(d.claimed, m.decimals)} ${m.symbol} kept, the rest returned` : "Returned in full";
        rows.push({ at: d.settledAt, text: d.settledAt >= windowEnds(d) ? "Nobody settled in time, so it was returned in full" : kept, past: true });
      } else rows.push({ at: windowEnds(d), text: "If the holder hasn't settled, anyone can return it in full", past: done(windowEnds(d)) });
    }
  }
  return (
    <div className="panel space-y-3 self-start p-4 sm:p-5">
      <span className="label block">Timeline</span>
      <ol className="space-y-0 border-l border-line pl-4">
        {rows.map((r, i) => (
          <li key={i} className="relative pb-3 last:pb-0">
            <span className={`absolute -left-[21px] top-1.5 h-2 w-2 ${r.past ? "bg-gold" : "border border-line bg-panel"}`} />
            <span className={`block text-[13.5px] ${r.past ? "text-soft" : "text-muted"}`}>{r.text}</span>
            <span className="num block text-[11.5px] text-muted">{when(r.at)}</span>
          </li>
        ))}
      </ol>
      {d.state === 2 && d.reason && (
        <div className="border border-line bg-panel-2 px-3 py-2.5">
          <span className="label block">Reason given</span>
          <p className="mt-1 break-words text-[13.5px] text-soft">{d.reason}</p>
        </div>
      )}
    </div>
  );
}

/** Paying the deposit in full. Coins are approved first. */
function PayBox({ d, m, who, pay }: { d: Deposit; m: TokenMeta; who: Who; pay: Send }) {
  const { address } = useAccount();
  const { ensure } = useReadyWallet();
  const [connectErr, setConnectErr] = useState<string | null>(null);
  const approve = useSend();
  const isHype = d.token === HYPE;
  const hype = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address && isHype } }).data?.value;
  const coinQ = useReadContract({ address: d.token, abi: erc20Abi, functionName: "balanceOf", args: [address ?? ZERO], chainId: ELYSIUM.id, query: { enabled: !!address && !isHype } });
  const allowQ = useReadContract({
    address: d.token,
    abi: erc20Abi,
    functionName: "allowance",
    args: [address ?? ZERO, SITE.addresses.deposits as Address],
    chainId: ELYSIUM.id,
    query: { enabled: !!address && !isHype },
  });
  const balance = isHype ? hype : (coinQ.data as bigint | undefined);
  const allowance = (allowQ.data as bigint | undefined) ?? 0n;
  const problem =
    d.payer !== ZERO && !!address && !same(address, d.payer)
      ? `Only ${who(d.payer)} can pay this deposit.`
      : address && balance != null && balance < d.amount
        ? `Your wallet has ${amountText(balance, m.decimals)} ${m.symbol}.`
        : null;
  const needsApproval = !isHype && !!address && allowance < d.amount;
  const doPay = () => pay.run((w) => w({ ...deposits, functionName: "pay", args: [d.id], value: isHype ? d.amount : undefined }), "Paid. The deposit is held in the contract.");
  const doApprove = () =>
    approve.run((w) => w({ address: d.token, abi: erc20Abi, functionName: "approve", args: [SITE.addresses.deposits as Address, d.amount], chainId: ELYSIUM.id }), `${m.symbol} approved. Now pay.`);

  return (
    <div className="panel space-y-3 border-gold/40 p-4 sm:p-5">
      <span className="label block !text-gold">Pay this deposit</span>
      <p className="num text-[20px] text-text">
        {amountText(d.amount, m.decimals)} {m.symbol}
      </p>
      <p className="text-[12px] leading-relaxed text-muted">
        It&apos;s locked in the contract, not sent to {who(d.holder)}. They can keep at most {amountText(cap(d), m.decimals)} {m.symbol}, and only with a written reason. Everything else comes back to
        you. If they don&apos;t settle within {daysText(d.window / 86_400)} of the end, anyone can return it all to you.
      </p>
      {!address ? (
        <button type="button" onClick={() => void ensure().catch((e) => setConnectErr(explain(e)))} className="btn btn-gold h-11 w-full">
          Connect wallet to pay
        </button>
      ) : needsApproval && !problem ? (
        <button type="button" onClick={() => void doApprove()} disabled={!!approve.busy} className="btn btn-gold h-11 w-full">
          {approve.busy ?? `Approve ${amountText(d.amount, m.decimals)} ${m.symbol}`}
        </button>
      ) : (
        <button type="button" onClick={() => void doPay()} disabled={!!problem || !!pay.busy} className="btn btn-gold h-11 w-full">
          {pay.busy ?? `Pay ${amountText(d.amount, m.decimals)} ${m.symbol}`}
        </button>
      )}
      {problem && !pay.busy && <p className="text-[12px] text-muted">{problem}</p>}
      {connectErr && <p className="text-[12px] text-amber">{connectErr}</p>}
      <Note msg={approve.msg} />
    </div>
  );
}

/** The holder's controls: cancel an unpaid request, return a held deposit early, or settle it once it ends. */
function HolderBox({ d, m, ph, now, act }: { d: Deposit; m: TokenMeta; ph: string; now: number; act: Send }) {
  const [sure, setSure] = useState<"cancel" | "release" | "settle" | null>(null);
  const [keepIn, setKeepIn] = useState("");
  const [reason, setReason] = useState("");
  const busy = !!act.busy;
  const back = (
    <button type="button" onClick={() => setSure(null)} className="btn h-10">
      Back
    </button>
  );
  const go = (p: Promise<unknown>) => void p.then(() => setSure(null));

  if (ph === "waiting" || ph === "unpaid")
    return (
      <div className="panel space-y-2 p-4 sm:p-5">
        <span className="label block">Your request</span>
        <p className="text-[12.5px] text-muted">{ph === "waiting" ? "Nobody has paid it yet. Cancel it if you no longer need it." : "It wasn't paid in time. Cancel it to close it."}</p>
        {sure !== "cancel" ? (
          <button type="button" onClick={() => setSure("cancel")} disabled={busy} className="btn h-10 w-full">
            Cancel the request
          </button>
        ) : (
          <div className="flex gap-2">
            <button type="button" onClick={() => go(act.run((w) => w({ ...deposits, functionName: "cancel", args: [d.id] }), "Request cancelled."))} disabled={busy} className="btn h-10 flex-1 border-amber/60 text-amber">
              {act.busy ?? "Yes, cancel it"}
            </button>
            {back}
          </div>
        )}
      </div>
    );

  const max = cap(d);
  const keep = keepIn.trim() ? toUnits(keepIn, m.decimals, true) : 0n;
  const fee = keep !== undefined ? feeOn(d, keep) : 0n;
  const problem =
    keep === undefined
      ? "Enter an amount, or leave it empty to return it all."
      : keep > max
        ? `You can keep at most ${amountText(max, m.decimals)} ${m.symbol}.`
        : keep > 0n && !reason.trim()
          ? "Say why you're keeping it. The payer sees this."
          : textBytes(reason.trim()) > SITE.deposit.maxText
            ? `Keep the reason to ${SITE.deposit.maxText} characters.`
            : null;
  const settle = () =>
    go(
      act.run(
        (w) => w({ ...deposits, functionName: "settle", args: [d.id, keep!, keep ? reason.trim() : ""] }),
        keep ? `Settled. You kept ${amountText(keep - fee, m.decimals)} ${m.symbol}; the rest went back.` : "Returned in full.",
      ),
    );

  return (
    <div className="panel space-y-3 border-gold/40 p-4 sm:p-5">
      <span className="label block !text-gold">You&apos;re holding this deposit</span>
      {ph === "held" ? (
        <p className="text-[12.5px] text-muted">
          It ends {until(d.endsAt, now)}. Then you have {daysText(d.window / 86_400)} to return it or keep up to {amountText(max, m.decimals)} {m.symbol} with a reason. You can return it in full at any time before.
        </p>
      ) : ph === "settling" ? (
        <div className="space-y-2">
          <p className="text-[12.5px] text-amber">It has ended. Settle it {until(windowEnds(d), now).replace("in ", "within ")}, or anyone can return it all to the payer.</p>
          <span className="label block">Keep (up to {amountText(max, m.decimals)})</span>
          <div className="flex items-center gap-2">
            <input
              value={keepIn}
              onChange={(e) => setKeepIn(e.target.value)}
              placeholder="0"
              inputMode="decimal"
              aria-label="keep amount"
              className="num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
            />
            <button type="button" onClick={() => setKeepIn(formatUnits(max, m.decimals))} className="btn h-10">
              Max
            </button>
          </div>
          {keep !== undefined && keep > 0n && (
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason, e.g. Broken lamp, receipt attached in chat"
              aria-label="reason"
              className="h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
            />
          )}
          {keep !== undefined && keep <= max && (
            <p className="num text-[12px] text-muted">
              {keep > 0n
                ? `You get ${amountText(keep - fee, m.decimals)}${fee ? ` (after the ${d.feeBps / 100}% fee)` : ""} · ${amountText(d.amount - keep, m.decimals)} ${m.symbol} goes back`
                : `All ${amountText(d.amount, m.decimals)} ${m.symbol} goes back to the payer, free.`}
            </p>
          )}
          {sure !== "settle" ? (
            <button type="button" onClick={() => setSure("settle")} disabled={busy || !!problem} className="btn btn-gold h-11 w-full">
              {keep ? `Keep ${amountText(keep, m.decimals)} and return the rest` : "Return it in full"}
            </button>
          ) : (
            <div className="flex gap-2">
              <button type="button" onClick={settle} disabled={busy || !!problem} className="btn btn-gold h-11 flex-1">
                {act.busy ?? "Yes, settle it"}
              </button>
              {back}
            </div>
          )}
          {problem && <p className="text-[12px] text-muted">{problem}</p>}
          <p className="text-[11.5px] text-muted">Settling is final.</p>
        </div>
      ) : (
        <p className="text-[12.5px] text-muted">Your time to settle has passed. You can still return it in full; so can anyone.</p>
      )}
      {ph !== "settling" &&
        (sure !== "release" ? (
          <button type="button" onClick={() => setSure("release")} disabled={busy} className="btn h-10 w-full">
            Return it in full now
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-[12.5px] text-amber">All of it goes back to the payer now. You won&apos;t be able to keep any of it.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => go(act.run((w) => w({ ...deposits, functionName: ph === "returnable" ? "refund" : "release", args: [d.id] }), "Returned in full."))}
                disabled={busy}
                className="btn h-10 flex-1 border-amber/60 text-amber"
              >
                {act.busy ?? "Yes, return it"}
              </button>
              {back}
            </div>
          </div>
        ))}
    </div>
  );
}

/** After the settle window anyone can send the whole deposit back to the payer. */
function RefundBox({ d, m, who, act }: { d: Deposit; m: TokenMeta; who: Who; act: Send }) {
  return (
    <div className="panel space-y-3 border-amber/50 p-4 sm:p-5">
      <span className="label block !text-amber">Return it to the payer</span>
      <p className="text-[12.5px] leading-relaxed text-muted">
        The holder didn&apos;t settle in time. Anyone can now send all {amountText(d.amount, m.decimals)} {m.symbol} back to {who(d.payer)}. Nothing goes to whoever presses the button.
      </p>
      <button type="button" onClick={() => void act.run((w) => w({ ...deposits, functionName: "refund", args: [d.id] }), "Returned in full.")} disabled={!!act.busy} className="btn btn-gold h-11 w-full">
        {act.busy ?? "Return it in full"}
      </button>
    </div>
  );
}

/** How it ended. */
function Result({ d, m, who, mounted }: { d: Deposit; m: TokenMeta; who: Who; mounted: boolean }) {
  const fee = feeOn(d, d.claimed);
  const title = d.state === 3 ? "Cancelled" : d.state === 0 ? "Not paid in time" : d.claimed ? "Settled" : "Returned in full";
  return (
    <div className={`panel space-y-2 p-4 sm:p-5 ${d.state === 2 ? "border-gold/40" : ""}`}>
      <span className={`label block ${d.state === 2 ? "!text-gold" : ""}`}>{title}</span>
      <p className="text-[13.5px] text-soft">
        {d.state === 3
          ? "The holder cancelled it before it was paid."
          : d.state === 0
            ? "Nobody paid it before the deadline. It can't be paid any more."
            : d.claimed
              ? `${who(d.holder)} kept ${amountText(d.claimed, m.decimals)} ${m.symbol}${fee ? ` (${amountText(fee, m.decimals)} of it to the fee)` : ""}. ${amountText(d.amount - d.claimed, m.decimals)} ${m.symbol} went back to ${who(d.payer)}${mounted ? ` on ${dateText(d.settledAt)}` : ""}.`
              : `All ${amountText(d.amount, m.decimals)} ${m.symbol} went back to ${who(d.payer)}${mounted ? ` on ${dateText(d.settledAt)}` : ""}.`}
      </p>
    </div>
  );
}

/** Payments the connected wallet didn't accept wait in the contract until it withdraws them. */
function OwedBox({ token, m }: { token: Address; m: TokenMeta }) {
  const { address } = useAccount();
  const [owed] = useOwed(address, [token]);
  const w = useSend();
  if (!address || !owed?.amount) return w.msg ? <Note msg={w.msg} /> : null;
  return (
    <div className="panel space-y-2 border-amber/50 p-4 sm:p-5">
      <span className="label block !text-amber">Waiting for you</span>
      <p className="text-[12.5px] text-muted">
        {amountText(owed.amount, m.decimals)} {m.symbol} couldn&apos;t be pushed to your wallet, so it&apos;s kept for you here.
      </p>
      <button type="button" onClick={() => void w.run((x) => x({ ...deposits, functionName: "withdraw", args: [address, [token]] }), "Withdrawn.")} disabled={!!w.busy} className="btn h-10 w-full">
        {w.busy ?? "Withdraw"}
      </button>
      <Note msg={w.msg} />
    </div>
  );
}
