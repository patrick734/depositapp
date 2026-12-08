import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const D = SITE.deposit;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Deposits does",
      body: (
        <p>
          A deposit on Elysium (chain {ELYSIUM.id}) that neither side holds. The holder asks for it with terms anyone can read; the payer locks it in the Deposits contract. When
          it ends, the holder returns it, or keeps up to a cap agreed upfront and writes why. If the holder does nothing in time, anyone can send it all back to the payer.
        </p>
      ),
    },
    {
      id: "ask",
      title: "Asking for a deposit",
      body: (
        <Bullets
          items={[
            <>
              <b>What it&apos;s for</b>: up to {D.maxText} characters, shown at the top of the deposit. It&apos;s public, so don&apos;t put anything private in it.
            </>,
            <>
              <b>Amount</b>: in HYPE, or in any coin on Elysium (paste its address). Coins that take a cut on transfer are refused, so the full amount is always held.
            </>,
            <>
              <b>The most you can keep</b>: a share of the deposit, from a small part up to all of it. The payer sees it before paying, and you can never keep more.
            </>,
            <>
              <b>Who pays it</b>: anyone with the link, or one named wallet. A deposit that names a wallet shows up under &quot;To pay&quot; for it, and nobody else can pay it.
            </>,
            <>
              <b>Ends in</b>: when holding ends, up to {D.maxTermDays} days ahead. <b>Pay within</b>: optional; after it the request can&apos;t be paid any more.
            </>,
            <>
              <b>Time to settle</b>: how long you have after the end to return it or keep part of it (1 to 30 days).
            </>,
          ]}
        />
      ),
    },
    {
      id: "life",
      title: "Paying, returning and settling",
      body: (
        <Bullets
          items={[
            <>HYPE is paid in one transaction. A coin is approved first (for exactly the deposit), then paid. Until it&apos;s paid, the holder can cancel the request.</>,
            <>While it&apos;s held, only the holder can end it early, and only by returning all of it to the payer. The payer can&apos;t take it back early.</>,
            <>
              After the end, during the time to settle, the holder can return it in full or keep any amount up to the cap with a reason (up to {D.maxText} characters). The rest goes
              straight back to the payer in the same transaction. Settling is final.
            </>,
            <>Once the time to settle has passed, anyone can return it in full to the payer. Whoever presses the button gets nothing; it all goes to the payer.</>,
            <>
              If a wallet doesn&apos;t accept a payment (some contract wallets), it&apos;s kept for that wallet in the contract and shows up as &quot;Waiting for you&quot; to
              withdraw. A wallet can&apos;t block a settlement.
            </>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The fee is taken only from HYPE the holder keeps: 0.5% at launch, never above 2%, and fixed for each deposit when it&apos;s asked for. Returns are free, coin deposits carry
          no fee, and asking, paying and cancelling are free. The fee goes to the fee vault, which sends it only to the treasury. The owner of the contracts can change the fee for
          deposits asked for later, and nothing else. ${t} is Deposits&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Deposits", SITE.addresses.deposits],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">request(payer, token, amount, maxClaimBps, payBy, endsAt, window, memo)</span> returns the deposit&apos;s id (<span className="num">payer</span> and{" "}
          <span className="num">token</span> <span className="num">address(0)</span> mean anyone and HYPE; <span className="num">payBy</span> 0 means until the end).{" "}
          <span className="num">pay(id)</span> (send the HYPE with it, or approve the coin first), <span className="num">cancel(id)</span>, <span className="num">release(id)</span>,{" "}
          <span className="num">settle(id, claim, reason)</span>, <span className="num">refund(id)</span>, <span className="num">withdraw(wallet, tokens)</span>. Reads:{" "}
          <span className="num">getDeposit(s)</span>, <span className="num">heldBy</span>, <span className="num">paidBy</span>, <span className="num">maxClaim</span>,{" "}
          <span className="num">owed(Many)</span>, <span className="num">depositCount</span>. Events: <span className="num">Requested</span>, <span className="num">DepositPaid</span>,{" "}
          <span className="num">Cancelled</span>, <span className="num">Settled</span>, <span className="num">Paid</span>, <span className="num">Withdrawn</span>. A Jointly wallet
          or any contract can hold deposits too. Link straight to <span className="num">/deposit/&lt;id&gt;</span> to send someone a request.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Deposits held by a contract: returned in full unless the holder keeps part of it, up to a cap agreed upfront, with a written reason.</p>}
      sections={sections}
    />
  );
}
