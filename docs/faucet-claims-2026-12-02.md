# NairaQuote Pay — faucet claims receipt, 2026-12-02

**Mode:** live claims against the event's FaucetDrops faucets on Celo
mainnet (42220), claimed into the agent wallet
`0x77fBd73F31ab04334e7BF7a9027e08fc81686cE2`. Captured 2026-12-02
~06:02–06:06 UTC.

## Claims

| Faucet | Code | Amount | Tx |
| --- | --- | --- | --- |
| Celo Agentic Hackathons — CELO (`0xe0A88D9408460c097bfc4552b1a4a4055ed23585`) | PM2M4C | 0.25 CELO | `92d9dd80ecab1c77e4a548d68b100c68a6fc357560588efe899c9babb7ae36f8` |
| Celo Agentic Hackathons — USDT (`0x38E18A785b818ecf8e0e80aa3b4df1f546c2c654`) | QXO4ND | 0.10 USD₮ | `f2905ab7d3b98a6551471282ad6fc133af1270062ae47a2a926f6a504b5e0b35` |

Both claims returned `{"success":true,"txHash":...}` from the FaucetDrops
backend (the only claim route: the faucet contracts' `claimWhenActive`
reverts `OnlyBackend` for direct calls).

## Repeat claims are blocked — one per wallet

A second USD₮ claim for the same wallet failed:

```
HTTP 500  {"detail":"Failed to claim tokens: ('0x646cf558', '0x646cf558')"}
```

`0x646cf558` is the `AlreadyClaimed()` error selector (verified by
keccak256 of the signature). The faucet pays 0.10 USD₮ once per wallet.

## What this means for the first payout

The payout code enforces a hard $1 floor (`sizeUsdt >= 1` in both
`planPayout` and `takeDecision`), matching Textile RFQ minimums. The
faucet's single 0.10 USD₮ claim cannot clear that floor, and the guard
will not be loosened to fit the faucet. The first live payout therefore
waits on a ~0.9 USD₮ top-up to the agent wallet. CELO is sufficient:
0.25 claimed against ~0.046 needed for registration + tagged tx.

## Status at capture

- Agent wallet: 0.25 CELO + 0.10 USD₮ at capture (backend success
  responses). Re-verified on-chain 2026-12-02 ~07:37 UTC before
  registration: 0.25 CELO, 0.10 USD₮, nonce 0.
- ERC-8004 registration: **done** 2026-12-02 ~07:39 UTC, agentId
  10207, tx `0xa32e4b86b…49fef0`, fee 0.040770945 CELO. Receipt:
  [registration-2026-12-02.md](registration-2026-12-02.md). Wallet
  after: 0.209229055 CELO + 0.10 USD₮.
- Live payout: **not run.** Payee confirmed (Collins Agbe, MiniPay
  `0xa867CeA7D630bf8F552dBb412B73434258854789`); blocked only on the
  USD₮ top-up above.
