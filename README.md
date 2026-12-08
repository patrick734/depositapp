# Deposits ($DEPOSIT)

Security deposits on **Elysium mainnet** (chain 99901), held by a contract instead of by either side. The holder asks
for a deposit (what it's for, how much in HYPE or any coin, the most they could keep, when it ends); the payer locks it
in the contract. When it ends, the holder returns it, or keeps up to the agreed cap with a written reason and the rest
goes back. If the holder does nothing in time, anyone can return it in full.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Deposits`, `DepositsFeeVault`, tests (incl. a fuzz test and a fork test), deploy and verify scripts |
| `web/` | Next.js site: ask for a deposit, each deposit's page (terms, timeline, pay with coin approval, cancel, return early, settle with a reason, return after the window, withdraw), your deposits (to pay, holding, paid), find, wallet pages, docs, terms, privacy |
| `brand/` | Token image, X profile picture and banner, and the script that renders them |

## How it works

- **Asking.** `request(payer, token, amount, maxClaimBps, payBy, endsAt, window, memo)`. `payer` `address(0)` lets
  anyone with the link pay; `token` `address(0)` is HYPE. The cap is 0.01–100% of the deposit, the end date is within a
  year, `payBy` (0 = until the end) is before the end, and the settle window is 1–30 days. The holder can `cancel(id)`
  until it's paid.
- **Paying.** `pay(id)`: the exact amount, in HYPE with the call or a coin approved first. Coins that take a cut on
  transfer are refused, so the full amount is always held. It can't be paid after `payBy` (or the end).
- **While it's held.** Only the holder can end it early, with `release(id)`, and only by returning all of it. The payer
  can't pull it back early; that's what makes it a deposit.
- **Settling.** From the end date until the window closes, the holder calls `settle(id, claim, reason)`: `claim` at
  most the cap, and a reason (up to 140 bytes) whenever `claim` is above 0. The rest goes back to the payer in the same
  transaction. After the window, `refund(id)` lets anyone return it in full to the payer.
- **Wallets that refuse payments.** HYPE is pushed with a gas limit; if a wallet refuses it or burns the gas, the amount
  is kept for that wallet (`owed`) and it calls `withdraw(wallet, tokens)` later. Nobody can block a settlement.
- **Fees.** `feeBps` (0.5% at launch, capped at 2%) is fixed per deposit when it's asked for and taken only from HYPE
  the holder keeps. Returns, coin deposits, asking, paying and cancelling are free. It goes to `DepositsFeeVault`, which
  sends only to the treasury.
- **Reading.** `getDeposit(s)`, `heldBy`, `paidBy`, `maxClaim`, `owed(Many)`, `depositCount`; events `Requested`,
  `DepositPaid`, `Cancelled`, `Settled`, `Paid`, `Withdrawn`.
- **Owner:** can change only the fee for deposits asked for later. It can't change a deposit or move anyone's money.

The contract enforces the cap, the dates and that a reason is given; it doesn't judge whether the reason is fair. The
site says to agree terms first and only pay deposits to people you know.

## Tests

```bash
cd contracts && npm install && forge test        # 13 tests incl. a fuzz test: any amount, cap, fee and claim adds up
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract DepositsFork -vv
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, a live Jointly 2-of-2 wallet asked for and settled a 10 HYPE deposit through its own proposals: it kept 2
(1.99 after the fee, 0.01 to the vault) and the guest got 8 back. A $ROOM deposit nobody settled was returned in full by
a third wallet after the window.

The site was also tested end to end on a fork with browser wallets:
- the form refused a deposit the holder would pay themselves, and showed a 2.5 HYPE cap for 10 HYPE at 25%;
- a 10 HYPE deposit naming one payer: another wallet was told only that wallet can pay; the payer paid and the
  contract held 10 HYPE;
- a 1,000,000 $ROOM deposit anyone could pay: a wallet approved and paid it, the holder returned it early and the payer
  got all of it back;
- after the end, settling refused keeping 3 HYPE (over the 2.5 cap) and keeping 2 without a reason; keeping 2 with a
  reason paid 1.99 to the holder, 0.01 to the vault and exactly 8 back to the payer, and the page showed the reason;
- a 5 HYPE deposit past its 1-day window was returned in full to its payer by an unrelated wallet;
- an unpaid request showed "Not paid in time" after its pay-by date; a cancelled one showed when it was cancelled;
- the home page listed the holder's 5 deposits and the payer's paid one; "#1" in Find opened deposit #1; a wallet page
  listed its deposits;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <deposits>`.
3. **Fill in `web/src/config/site.ts`** (`deposits`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $DEPOSIT**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $DEPOSIT launches**: set `addresses.token`.
