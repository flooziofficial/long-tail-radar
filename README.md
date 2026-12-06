# Long Tail Radar

Plain-English safety checks for brand-new Solana tokens, built on the CoinGecko API.

Live demo:https://long-tail-radar-pi.vercel.app/
Track: Analytics, Data & Media
Built for: Long Tail Solana Hackathon (CoinGecko API x Superteam)

## What it does

Most new Solana tokens launch minutes ago, have almost no history, and are hard for beginners to judge. Long Tail Radar turns raw onchain data into a readable report.

- Pools tab: a live feed of Solana pools, refreshed every 15 seconds. Sub-tabs: All, New, High volume, Low volume, Trending.
- All tab: every pool the app has seen, saved in the visitor's browser (up to 500), so older tokens stay on the board.
- Rugged tab: the app watches pools while it is open and lists those that crash 80% or more, or whose liquidity is drained, as "likely rugged". It is a pattern check, not proof of a rug.
- Live alerts panel: a side panel slides in alerts, with a sound and a glow, when a new pool with $5,000+ liquidity appears or a token looks rugged. Alerts are on by default and can be switched off.
- Check tab: paste any Solana token address and get a report card with price, liquidity, 24h volume, GeckoTerminal score, holders, mint and freeze authority, a 24h price chart and a plain-English verdict (Looks okay, Be careful, High risk). Several cards can stay open at once.
- Watchlist tab: pin tokens and come back to them later.
- Token addresses with a Copy button on every pool and card.
- Honest about missing data: brand-new tokens often have no indexed liquidity or score yet. The app shows "unknown" instead of a false zero, and treats missing data as a warning.
- Copycat flag: pools that share a name are tagged, because impersonator tokens are common.
- Light, Dark and System themes.

## How CoinGecko API is used

All data comes from the CoinGecko Pro API (Analyst plan), through a small server proxy that keeps the API key private.

| Feature | Endpoint |
|---|---|
| New pools feed and alerts | `/onchain/networks/solana/new_pools` |
| Trending tab | `/onchain/networks/solana/trending_pools` |
| Token price, liquidity, volume | `/onchain/networks/solana/tokens/{address}` |
| Safety info (GT score, holders, mint and freeze authority) | `/onchain/networks/solana/tokens/{address}/info` |
| 24h price chart | `/onchain/networks/solana/tokens/{address}/ohlcv/hour` |
| Rugged tracking (re-checks pools) | `/onchain/networks/solana/pools/multi/{addresses}` |

Data by CoinGecko API is shown on every screen.

## How Solana is used

The app reads onchain Solana data: newly created liquidity pools, token liquidity and trading volume, holder counts, and token authorities (mint and freeze). These authorities are Solana token settings that show whether a creator can still create more supply or freeze wallets, and the app turns them into warnings. It does not move funds or connect to a wallet.

## Run it locally

1. Install Node.js (LTS).
2. Clone this repository and run `npm install`.
3. Copy `.env.example` to `.env` and put your CoinGecko API key in it: `COINGECKO_API_KEY=your_key_here`
4. Run `npm run dev` and open http://localhost:5173.

The key is never sent to the browser. In development, Vite proxies `/cg/*` requests and adds the key. In production, `api/proxy.js` does the same job as a Vercel serverless function, and `vercel.json` routes `/cg/*` to it.

## Limits

- The All and Rugged lists are saved in the visitor's own browser and only cover pools seen while the app was open.
- "Likely rugged" is a pattern match, not proof.

## Deploy

Import the repository on Vercel, add the environment variable `COINGECKO_API_KEY`, and deploy.

## Notes

Not financial advice. New tokens are very risky, and a good verdict only means the basic checks passed.