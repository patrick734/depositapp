"use client";

import { formatUnits, parseUnits, type Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi, erc20Abi } from "./abis";
import { deposits, ZERO } from "./coins";

export const HYPE = ZERO;
export const BPS = 10_000;
export const State = { Requested: 0, Held: 1, Done: 2, Cancelled: 3 } as const;

export type Deposit = {
  id: bigint;
  holder: Address;
  payer: Address; // ZERO = anyone, until paid
  token: Address; // ZERO = HYPE
  amount: bigint;
  claimed: bigint;
  createdAt: number;
  payBy: number; // 0 = until it ends
  endsAt: number;
  paidAt: number;
  settledAt: number;
  window: number; // seconds
  maxClaimBps: number;
  feeBps: number;
  state: number;
  memo: string;
  reason: string;
};

type Raw = Omit<Deposit, "id" | "createdAt" | "payBy" | "endsAt" | "paidAt" | "settledAt" | "window" | "maxClaimBps" | "feeBps" | "state"> & {
  createdAt: number;
  payBy: number;
  endsAt: number;
  paidAt: number;
  settledAt: number;
  window: number;
  maxClaimBps: number;
  feeBps: number;
  state: number;
};

export const toDeposit = (id: bigint, r: Raw): Deposit => ({
  ...r,
  id,
  createdAt: Number(r.createdAt),
  payBy: Number(r.payBy),
  endsAt: Number(r.endsAt),
  paidAt: Number(r.paidAt),
  settledAt: Number(r.settledAt),
  window: Number(r.window),
  maxClaimBps: Number(r.maxClaimBps),
  feeBps: Number(r.feeBps),
  state: Number(r.state),
});

/** The most the holder may keep. */
export const cap = (d: Deposit) => (d.amount * BigInt(d.maxClaimBps)) / BigInt(BPS);
/** Until when it can be paid. */
export const payDeadline = (d: Deposit) => (d.payBy || d.endsAt);
/** When the holder's time to settle runs out. */
export const windowEnds = (d: Deposit) => d.endsAt + d.window;
/** The fee on what the holder keeps (HYPE only). */
export const feeOn = (d: Deposit, claim: bigint) => (d.token === HYPE ? (claim * BigInt(d.feeBps)) / BigInt(BPS) : 0n);
export const pctText = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

export type Phase = "waiting" | "unpaid" | "cancelled" | "held" | "settling" | "returnable" | "done";

/** Where a deposit stands, by the viewer's clock (0 before the page has a clock). */
export function phase(d: Deposit, now: number): Phase {
  if (d.state === State.Cancelled) return "cancelled";
  if (d.state === State.Done) return "done";
  if (d.state === State.Requested) return now && now >= payDeadline(d) ? "unpaid" : "waiting";
  if (!now || now < d.endsAt) return "held";
  return now < windowEnds(d) ? "settling" : "returnable";
}

/** The phase in words and a colour. */
export function status(d: Deposit, now: number): { text: string; tone: "gold" | "sea" | "amber" | "dim" } {
  switch (phase(d, now)) {
    case "waiting":
      return { text: "Waiting for payment", tone: "sea" };
    case "unpaid":
      return { text: "Not paid in time", tone: "dim" };
    case "cancelled":
      return { text: "Cancelled", tone: "dim" };
    case "held":
      return { text: "Held", tone: "gold" };
    case "settling":
      return { text: "Holder deciding", tone: "amber" };
    case "returnable":
      return { text: "Can be returned", tone: "amber" };
    default:
      return d.claimed > 0n ? { text: `${pctText(Number((d.claimed * 10_000n) / d.amount))} kept · rest returned`, tone: "dim" } : { text: "Returned in full", tone: "gold" };
  }
}

export const toneClass = { gold: "border-gold/60 text-gold", sea: "border-sea/50 text-sea", amber: "border-amber/60 text-amber", dim: "text-muted" } as const;

/** An amount in a coin's own decimals, kept short. */
export function amountText(v: bigint, decimals = 18) {
  const x = Number(formatUnits(v, decimals));
  return x.toLocaleString("en-US", { maximumFractionDigits: x >= 1000 ? 2 : x >= 1 ? 4 : 6 });
}

/** Parses a typed amount in a coin's decimals; undefined if it isn't a number that fits (0 allowed with `zero`). */
export function toUnits(text: string, decimals: number, zero = false) {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  try {
    const v = parseUnits(t, decimals);
    return (zero ? v >= 0n : v > 0n) && v < 2n ** 128n ? v : undefined;
  } catch {
    return undefined;
  }
}

export function useDeposit(id: bigint) {
  const q = useReadContract({ ...deposits, functionName: "getDeposit", args: [id], query: { enabled: IS_LIVE, refetchInterval: 10_000 } });
  return { d: q.data ? toDeposit(id, q.data as Raw) : undefined, loading: q.isLoading && IS_LIVE };
}

export function useDeposits(ids: readonly bigint[]) {
  const q = useReadContract({ ...deposits, functionName: "getDeposits", args: [ids], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 } });
  const list = ((q.data as readonly Raw[] | undefined) ?? []).map((r, i) => toDeposit(ids[i], r));
  return { list, loading: q.isLoading && ids.length > 0 };
}

/** A wallet's deposits, newest first: ones it asked for, and ones it was asked to pay or paid. */
export function useWalletIds(wallet?: Address) {
  const fns = ["heldBy", "paidBy"] as const;
  const q = useReadContracts({
    contracts: fns.map((functionName) => ({ ...deposits, functionName, args: [wallet ?? ZERO] as const })),
    query: { enabled: IS_LIVE && !!wallet, refetchInterval: 15_000 },
  });
  const ids = (i: number) => ((q.data?.[i]?.result as readonly bigint[] | undefined) ?? []).slice().reverse();
  return { held: ids(0), paid: ids(1), loading: q.isLoading };
}

/** Every id in the lists, once, newest first. */
export const allIds = (...lists: (readonly bigint[])[]) => [...new Set(lists.flat().map(String))].map(BigInt).sort((a, b) => (a > b ? -1 : 1));

/** What's waiting for a wallet (payments its wallet didn't accept), per coin. */
export function useOwed(wallet: Address | undefined, tokens: readonly Address[]) {
  const q = useReadContract({
    ...deposits,
    functionName: "owedMany",
    args: [wallet ?? ZERO, tokens],
    query: { enabled: IS_LIVE && !!wallet && tokens.length > 0, refetchInterval: 15_000 },
  });
  const r = (q.data as readonly bigint[] | undefined) ?? [];
  return tokens.map((token, i) => ({ token, amount: r[i] ?? 0n }));
}

export type TokenMeta = { symbol: string; decimals: number; ok: boolean };

/** Ticker and decimals for each coin (HYPE for the zero address). `ok` is false until the coin answers as a token. */
export function useTokenMeta(tokens: readonly Address[]) {
  const list = [...new Set(tokens.map((t) => t.toLowerCase()))].filter((t) => t !== HYPE) as Address[];
  const q = useReadContracts({
    allowFailure: true,
    contracts: list.flatMap((address) => [
      { address, abi: erc20Abi, functionName: "symbol" as const, chainId: ELYSIUM.id },
      { address, abi: erc20Abi, functionName: "decimals" as const, chainId: ELYSIUM.id },
    ]),
    query: { enabled: list.length > 0, staleTime: 300_000 },
  });
  return (t: Address): TokenMeta => {
    if (t === HYPE) return { symbol: "HYPE", decimals: 18, ok: true };
    const i = list.indexOf(t.toLowerCase() as Address);
    const sym = q.data?.[2 * i]?.result as string | undefined;
    const dec = q.data?.[2 * i + 1]?.result as number | undefined;
    return { symbol: sym ? `$${sym}` : `${t.slice(0, 6)}…`, decimals: dec ?? 18, ok: sym != null && dec != null };
  };
}

const ELY = /^[a-z0-9-]+\.ely$/i;
const HEX = /^0x[0-9a-fA-F]{40}$/;

/** A wallet typed as 0x… or name.ely. Undefined until it resolves. */
export function useWalletInput(text: string) {
  const t = text.trim();
  const label = ELY.test(t) ? t.slice(0, -4).toLowerCase() : null;
  const q = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const r = q.data as Address | undefined;
  const address = HEX.test(t) ? (t as Address) : label && r && r !== ZERO ? r : undefined;
  const looking = !!label && q.isLoading;
  return { address, looking, unknown: !!t && !looking && !address };
}

export const textBytes = (s: string) => new TextEncoder().encode(s).length;
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
export const daysText = (d: number) => (d === 1 ? "1 day" : `${d} days`);
