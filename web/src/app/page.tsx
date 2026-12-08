import { Contracts } from "@/components/contracts";
import { DepositForm } from "@/components/deposit-form";
import { Mine } from "@/components/deposit-list";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { Section } from "@/components/ui";

const STEPS = [
  ["Ask for a deposit", "Say what it's for, how much (HYPE or any coin), the most you could keep, and how long it's held. You get a page to send to whoever pays."],
  ["They lock it in", "The payer sees the terms and pays in one click. The money sits in the contract, not with you, so they know it isn't simply gone."],
  ["Return it, or keep part with a reason", "When it ends, return it in full, or keep up to the cap and write why. If you do nothing in time, anyone can send it all back."],
] as const;

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Deposits on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            A deposit that&apos;s held, not handed over. <span className="text-gold">It comes back unless there&apos;s a reason.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            For rentals, bookings, gear and anything else where you&apos;d normally ask for a deposit and hope for it back. The payer locks it in a public contract; the holder can
            keep only up to a cap agreed upfront, only with a written reason, and only for a set time after it ends.
          </p>
        </div>
        <Section id="make" index="01" title="Ask for a deposit">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <DepositForm />
            <ol className="space-y-4 self-start border border-line bg-panel-2 p-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="block text-[14px] font-semibold text-text">{t}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-soft">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </Section>
        <Mine index="02" />
        <Lookup index="03" />
        <Contracts index="04" />
      </main>
      <Footer />
    </div>
  );
}
