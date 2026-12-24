# XRPL Globe

**Live demo:** https://carlwiddowson.github.io/xrpl-globe/

Live XRP Ledger transactions drawn as glowing arcs on an interactive dotted globe, filterable by **RWA**, **Token**, **Escrow**, **Direct**, **DEX / AMM** and **NFT**.

The look is inspired by the globe on [waybill.network](https://waybill.network/): a dark teal sphere with a dot-matrix landmass, contour lines, a cyan rim glow, a thin glass shell and two tilted orbital rings, with comet-trail arcs and pulsing endpoint markers on top. The renderer is written from scratch (a WebGL fragment shader plus a 2D canvas overlay); no globe library is used, and no Waybill assets are included.

## Quick start

```bash
git clone https://github.com/carlwiddowson/xrpl-globe.git
cd xrpl-globe
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the Vitest unit tests |
| `npm run typecheck` | Type-check only |

Requires Node.js 20.19+ or 22.12+.

## What you see

- **Top bar**: connection status (`LIVE`, `CONNECTING`, `RECONNECTING`, `DEMO`, `PAUSED`), transactions per second, latest ledger index, a *Known entities only* toggle, a *Demo* toggle and pause/resume.
- **Filter pills**: All, RWA, Token, Escrow, Direct, DEX/AMM, NFT, each with a running count of matching transactions since the page loaded.
- **Live feed**: the latest ~50 transactions that match the current filter. Click a row to inspect it; the ↗ link opens it on [livenet.xrpl.org](https://livenet.xrpl.org).
- **Inspector card**: appears bottom-right when you click an arc or a feed row. Shows category, type, amount, sender/destination, the location label for each side, ledger and a link to the explorer.
- **Globe**: drag to rotate (tilt is clamped), gentle idle sway, click an arc to select it. Honors "reduce motion" OS settings and pauses rendering when the tab is hidden.

## Data source

The browser connects directly to public XRPL WebSocket servers and subscribes to the `transactions` stream:

1. `wss://xrplcluster.com`
2. `wss://s1.ripple.com` (fallback)
3. `wss://s2.ripple.com` (fallback)

The client reconnects with exponential backoff and rotates endpoints. It understands both response shapes (`tx_json` on newer API versions, `transaction` on older ones), ignores unvalidated or failed transactions, and **unpacks `Batch` transactions** into their inner transactions so each inner one is classified on its own. If the browser is offline at startup, demo mode starts automatically.

**Demo mode** replays `src/data/demo-sample.json`: about 2,800 successful mainnet transactions recorded from the public stream (2026-12-24 02:13–02:15 UTC), at their original pace, looping. No escrow settled during that window, so six representative escrow examples (flagged `"demo_synthetic": true`) were added so the Escrow filter has something to show in demo mode.

## How transactions are classified

Each transaction gets exactly one category. Rules are checked in this order and the first match wins (`src/xrpl/classify.ts`):

| # | Category | Rule |
| --- | --- | --- |
| 1 | **RWA** | Any referenced asset matches an entry in `src/data/rwa-registry.json` (issuer + currency, or MPT issuance ID), or the sender, destination, escrow owner or issuer is a registered issuer or an account listed under `accounts`. Assets checked include `Amount`, `DeliverMax`, `SendMax`, `TakerPays`, `TakerGets`, AMM `Asset`/`Asset2`, trust-line `LimitAmount`, `MPTokenIssuanceID` and the metadata `delivered_amount`. RWA takes priority over every other category. |
| 2 | **Escrow** | `EscrowCreate`, `EscrowFinish`, `EscrowCancel` (including token and MPT escrows that are not RWA). |
| 3 | **DEX / AMM** | `OfferCreate`, `OfferCancel`, `AMMCreate`, `AMMDeposit`, `AMMWithdraw`, `AMMVote`, `AMMBid`, `AMMDelete`, `AMMClawback`. |
| 4 | **NFT** | Any `NFToken*` transaction. |
| 5 | **Token** | `TrustSet`, `Clawback`, `MPTokenIssuanceCreate/Destroy/Set`, `MPTokenAuthorize`, and `Payment` whose amount is an issued currency or MPT. |
| 6 | **Direct** | `Payment` in native XRP, `CheckCreate/Cash/Cancel`, `PaymentChannelCreate/Fund/Claim`. |
| 7 | **Other** | Everything else (`AccountSet`, `TicketCreate`, `SignerListSet`, DID, credentials, oracles…). Shown only under **All**. |

Arc endpoints: `Payment` and `EscrowCreate` use sender → destination; `EscrowFinish`/`EscrowCancel` use the submitter → escrow owner. Transactions without a counterparty (offers, trust lines, NFT offers, account settings) appear as a pulse at the account's location.

## Adding RWA issuers

Edit `src/data/rwa-registry.json` and add an object to `entries`:

```json
{
  "name": "Example Tokenized Fund",
  "kind": "tokenized fund",
  "issuer": "rXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
  "currency": "FUND",
  "source": "https://example.com/issuer-docs"
}
```

- `currency` is the readable code (`RLUSD`, `TBILL`) or the 40-character hex code. Omit it to treat **every** token from that issuer as RWA.
- For multi-purpose tokens, set `"mptIssuanceId": "<48 hex chars>"`, or omit `currency` to match all MPTs issued by `issuer`.
- `accounts` is a list of extra addresses (for example an issuer's operational wallets) whose transactions count as RWA.

Please verify an issuer on-ledger (for example its `account_info` `Domain`) and against the issuer's own documentation before adding it. The bundled entries were verified this way:

| Token | Issuer | Verification |
| --- | --- | --- |
| RLUSD | `rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De` | [Ripple RLUSD token addresses](https://docs.ripple.com/products/stablecoin/overview/token-addresses) |
| TBILL (OpenEden) | `rTBLjLp1sWxCrMPjKruhaDrEB61wy4X36` | on-ledger Domain `openeden.com` |
| OUSG (Ondo) | `roUSG6gvxKGBcgGVXhPKHEgy4YyDfiSi3` | on-ledger Domain `ondo.finance/ousg` |
| OUSG (Ondo, second issuer) | `rHuiXXjHLpMP8ZE9sSQU5aADQVWDwv6h5p` | on-ledger Domain `ondo.finance` |

## Location mapping (please read)

**XRP Ledger accounts do not have locations.** The positions on the globe are inferred and are not evidence of where anyone is:

- **Known entity**: addresses listed in `src/data/known-entities.json` (currently the verified RWA issuers above) are placed at the city of the organisation that publicly identifies them. Their badges have a gold outline.
- **Approximate hub**: every other address is hashed (FNV-1a) and deterministically assigned to one of 30 global financial hubs, weighted by hub size, with a small jitter so markers don't overlap exactly. The same address always lands on the same hub. These badges have a dashed blue outline.

The inspector card labels each side as *Known entity* or *Approximate hub*. The *Known entities only* toggle keeps transactions where the sender or destination is a known entity, or where the transferred asset is issued by one (for example an RLUSD payment between two ordinary wallets). To add a known entity, append `{ "address", "name", "city", "code", "lat", "lon" }` to `known-entities.json`.

## Performance

Mainnet produces well over a dozen transactions per second in bursts. To stay smooth:

- Active arcs are capped (about 120 on desktop, 50 on mobile); the oldest are removed first and arcs fade out after ~7.5 s.
- New arcs are rate-limited (token bucket, ~14/s desktop, ~7/s mobile). Transactions skipped for display still count in the pill counters and appear in the feed.
- Device pixel ratio is capped at 2×, and feed/stat updates are batched to ~4 Hz.
- Rendering stops when the tab is hidden or the globe is offscreen.

## Project structure

```
public/land-mask.png        2048×1024 land mask generated from Natural Earth (public domain)
scripts/make-land-mask.py   regenerates the land mask
src/globe/                  shader.ts (WebGL globe + 2D fallback), engine.ts (camera, arcs, markers, hit-testing), math.ts, palette.ts
src/xrpl/                   client.ts (WebSocket + failover), normalize.ts (tx_json/transaction, Batch), classify.ts, demo.ts, assets.ts, base58.ts
src/geo/                    hubs.ts (30 hubs), locate.ts (known vs approximate)
src/data/                   rwa-registry.json, known-entities.json, demo-sample.json
src/ui/                     TopBar, FilterPills, LiveFeed, InspectorCard, Globe
src/store.ts                zustand store wiring data to the globe and UI
```

### Regenerating the land mask

```bash
pip install pillow numpy
curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson
python3 scripts/make-land-mask.py ne_50m_land.geojson public/land-mask.png
```

## Credits and license

- Land data: [Natural Earth](https://www.naturalearthdata.com/) 1:50m Land, public domain.
- Fonts: [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/), SIL Open Font License.
- Visual inspiration: the Waybill hero globe.

Code is MIT licensed; see [LICENSE](LICENSE).
