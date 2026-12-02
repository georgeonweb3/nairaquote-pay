# NairaQuote Pay — ERC-8004 registration receipt, 2026-12-02

**Mode:** live registration on Celo mainnet (42220) from the agent
wallet `0x77fBd73F31ab04334e7BF7a9027e08fc81686cE2`, funded by the
event faucet claims in
[faucet-claims-2026-12-02.md](faucet-claims-2026-12-02.md).
Executed 2026-12-02 ~07:39 UTC with `npm run register:agent`.

## Registration

| Field | Value |
| --- | --- |
| Registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` (ERC-8004 Identity Registry) |
| agentId | **10207** |
| Global ID | `eip155:42220:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432:10207` |
| Tx | `0xa32e4b86bd952d6811f7ad7b0820dfd4a0ea30da2645a950a7cba6da4949fef0` |
| Block | 84296394 |
| Gas used | 201,338 (limit 204,103) at 202.5 gwei |
| Fee paid | 0.040770945 CELO (≈ $0.0024) |
| agentURI | `https://raw.githubusercontent.com/georgeonweb3/nairaquote-pay/main/agent.json` |
| ERC-8021 tag | `celo_f92cf52450d6` — verified on-chain by the registration script (`verifyTx` PASS); the registration tx itself carries the tag |

Explorer: https://celoscan.io/tx/0xa32e4b86bd952d6811f7ad7b0820dfd4a0ea30da2645a950a7cba6da4949fef0

The agentId was read from the `Registered` event in the receipt, not
from a simulation. The script's hard stops all passed before sending:
chain 42220, CELO balance 0.25, zero pre-existing registry NFTs.

## Verified state after registration

Read back on-chain at block 84296467:

- Agent wallet: **0.209229055 CELO** (0.25 claimed − 0.040770945 fee)
  + **0.10 USD₮**
- ERC-8004 NFTs held: **1** (agentId 10207)
- Nonce: 1 (the registration is the wallet's first sent transaction)

## What this clears, and what remains

Cleared: ERC-8004 identity registered; attribution tag seen onchain
(the registration tx carries `celo_f92cf52450d6`).

Still open: the first tagged Textile FX conversion and the cNGN payout
to the confirmed payee (Collins Agbe, MiniPay
`0xa867CeA7D630bf8F552dBb412B73434258854789`). Both wait on the
~0.9 USD₮ top-up: the USD₮ faucet's single 0.10 claim sits under the
payout's $1 RFQ floor, and the guard will not be loosened to fit the
faucet. Remaining CELO (0.209) covers the payout's swap + transfer gas
many times over.
