/**
 * Every setting for the Deposits site lives here. Until the Deposits contract's address is set, the site shows its
 * pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Deposits",
    ticker: "DEPOSIT",
    tagline: "Security deposits on Elysium, held by a contract instead of by either side. The holder can claim only up to an agreed cap, and the rest always goes back.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    deposits: "0x3E58d268Ec93d9365096302b86A1B22BD5130D15" as `0x${string}` | "",
    feeVault: "0xf94484d8d03Db6e83370Ae637d93480e473e737D" as `0x${string}` | "",
    /** The $DEPOSIT token, once launched on Montra. */
    token: "" as `0x${string}` | "",
  },
  /** Block Deposits was deployed at. */
  deployBlock: 20110329,

  /** ElyNames on Elysium, for typing wallets as name.ely and showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  deposit: {
    /** Must match the contract's limits. */
    maxText: 140,
    maxTermDays: 365,
    /** The most the holder may claim, in percent of the deposit, as offered on the form. */
    claimPercents: [10, 25, 50, 100],
    defaultClaimPercent: 25,
    /** When it ends, in days from now. */
    endDays: [1, 3, 7, 14, 30, 90],
    defaultEndDays: 7,
    /** Pay-by choices, in days from now (0 = until it ends). */
    payByDays: [0, 1, 3],
    /** How long the holder has to settle after it ends, in days (the contract allows 1 to 30). */
    windowDays: [1, 3, 7],
    defaultWindowDays: 3,
  },

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://deposits.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the Deposits contract's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.deposits);
