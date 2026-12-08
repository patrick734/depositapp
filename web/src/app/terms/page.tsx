import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";

export const metadata: Metadata = { title: `Terms · ${SITE.brand.name}` };

const UPDATED = "7 December 2026";

export default function Terms() {
  const n = SITE.brand.name;
  const who = `the team behind ${n} (“${n}”, “we”, “us”)`;
  const contact = SITE.links.x ? (
    <a href={SITE.links.x} target="_blank" rel="noreferrer" className="text-sea hover:underline">
      our X account
    </a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "agreement",
      title: "These terms",
      body: (
        <p>
          These terms are an agreement between you and {who}. They cover this website and its tools: asking for, paying, returning and settling deposits on the Deposits contract (the
          &ldquo;Site&rdquo;). By using the Site you accept them. How we handle data is in the{" "}
          <Link href="/privacy" className="text-sea hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      ),
    },
    {
      id: "eligibility",
      title: "Who can use it",
      body: (
        <p>
          You must be at least 18 and able to enter a binding agreement where you live. Don&apos;t use the Site if you&apos;re on a sanctions list, act for someone who is, or are
          in a place where using it would break the law.
        </p>
      ),
    },
    {
      id: "service",
      title: "What the Site is",
      body: (
        <>
          <p>
            The Site is an interface to the Deposits contract, public smart contracts on Elysium (chain {ELYSIUM.id}). It is non-custodial: we never hold your funds or keys, and every
            transaction is signed by you in your own wallet. Transactions on Elysium are final once confirmed.
          </p>
          <p>
            We don&apos;t check or endorse deposits, who asks for them, what they say they&apos;re for, the reasons given for keeping any of them, or the coins they use. Anyone can ask for a deposit and write anything on it. Only pay deposits to people you know and for things you agreed to.
          </p>
        </>
      ),
    },
    {
      id: "deposits",
      title: "Deposits",
      body: (
        <Bullets
          items={[
            <>A paid deposit is held by the contract and moves only by its rules: the holder returns it, or keeps up to the agreed cap with a reason, or anyone returns it in full after the time to settle. We can&apos;t change a deposit, decide a dispute, reverse a settlement or move anyone&apos;s money.</>,
            <>Check the terms before paying: the amount, the coin, the most the holder can keep and the dates. Within those terms, the holder alone decides how much to keep, and a settlement can&apos;t be undone.</>,
            <>The contract enforces only the cap, the dates and that a reason is given. Whether the reason is fair, and anything else that was agreed, is between the people involved.</>,
            <>You are responsible for any tax or legal obligations on what you pay, hold or keep.</>,
            <>Smart contracts can have bugs. The contracts are public and verified, but use them at your own risk.</>,
          ]}
        />
      ),
    },
    {
      id: "conduct",
      title: "Fair use",
      body: (
        <Bullets
          items={[
            <>Don&apos;t attack, overload or try to disrupt the Site or its contracts.</>,
            <>Don&apos;t use the Site to mislead others or break the law.</>,
            <>If you find a security issue, tell us through {contact} rather than exploiting it.</>,
          ]}
        />
      ),
    },
    {
      id: "changes",
      title: "Changes",
      body: (
        <p>
          We may update these terms; the date at the top shows the latest version, and we&apos;ll announce significant changes on our channels. Continuing to use the Site means you
          accept the updated terms. If any part can&apos;t be enforced, the rest still applies.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: <p>Questions about these terms: {contact}.</p>,
    },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Terms of use"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={
        <Bullets
          items={[
            <>The Site is a non-custodial interface: you keep your own wallet, and we never hold your funds.</>,
            <>Nothing on the Site is financial advice. Do your own research.</>,
            <>The only fee is a small share of HYPE payments, and it isn&apos;t refundable.</>,
          ]}
        />
      }
      sections={sections}
    />
  );
}
