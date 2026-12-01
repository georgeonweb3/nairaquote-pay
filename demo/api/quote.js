// Live quote proxy for the NairaQuote Pay demo.
// Fetches the Textile USDT_NGN book, the independent NGN/USD reference,
// and a $10 RFQ preview server-side (the Textile API only allows CORS
// from its own app origin, so the browser cannot call it directly).
// Preview is keyless and free: no signing, no spending, nothing sent.
const TEXTILE = "https://api.textilecredit.com";
const USDT = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e";
const CNGN = "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f";

async function fetchJson(url, init) {
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`${url} -> ${r.status}`);
      return await r.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export default async function handler(req, res) {
  try {
    const [tickers, refBody, previewBody] = await Promise.all([
      fetchJson(`${TEXTILE}/tickers`),
      fetchJson("https://open.er-api.com/v6/latest/USD"),
      fetchJson(`${TEXTILE}/v2/rfq/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chainId: 42220, sellToken: USDT, buyToken: CNGN, sellAmount: "10000000" }),
      }),
    ]);

    const t = tickers.find((x) => x.ticker_id === "USDT_NGN");
    if (!t) throw new Error("USDT_NGN ticker not found");
    const bid = Number(t.bid);
    const ask = Number(t.ask);
    const fairMid = (bid + ask) / 2;
    const refRate = refBody.rates?.NGN;
    const d = previewBody.data;
    if (!d || d.status !== "preview") throw new Error(`preview status ${d?.status ?? "missing"}`);
    const buyCngn = Number(d.buyAmount) / 1e6;
    const feeUsd = Number(d.feeAmount) / 1e6;
    const rate = buyCngn / 10;

    res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
    res.status(200).json({
      capturedAt: new Date().toISOString(),
      sizeUsdt: 10,
      bid,
      ask,
      fairMid,
      refRate,
      rate,
      buyCngn,
      feeUsd,
      takerPaysUsdt: Number(d.takerPays) / 1e6,
    });
  } catch (e) {
    res.status(502).json({ error: String(e).slice(0, 200) });
  }
}
