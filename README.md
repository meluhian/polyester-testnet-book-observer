# Polyester Testnet order-book observer

Independent, read-only CLI for one public Testnet order-book snapshot. It reports market and snapshot IDs, availability, spread, and indicative depth-weighted prices for a requested base size. It never connects a wallet, asks for credentials, sends an order, or runs a continuous strategy.

## Run from a source checkout

Use **Node.js 22+**. There are no npm dependencies or setup steps. Run from the project directory:

    node rest-book.mjs --help
    node rest-book.mjs fixtures/book-two-sided.json BTC-USDT 2
    node rest-book.mjs fixtures/book-unavailable.json BTC-USDT
    npm test

The first sample is synthetic. It returns a spread of 1.000000000 and buy/sell averages of 100.561728394 and 98.561728394. The second displays unavailable, not zero liquidity. If preferred, package and install this privately without a registry:

    npm pack --offline
    npm install --offline --prefix ./local-install ./polyester-testnet-book-observer-0.1.0.tgz
    ./local-install/node_modules/.bin/polyester-book fixtures/book-two-sided.json BTC-USDT 2

On Windows use the accompanying .cmd executable instead of the POSIX bin shim. The npm package is not published.

## One public Testnet read

    node rest-book.mjs --live BTC-USDT 0.01

Makes one bounded, unauthenticated GET to the documented Testnet REST host at depth 5. No redirects, retries, cookies, signing, SDK installation, or configurable host. HTTP/challenge/timeout/schema failure returns an error (exit 1), not a market conclusion. The default symbol and base size are BTC-USDT and 0.01. To review a local capture, pass its path in place of --live; the CLI checks its fields but cannot establish who produced it.

The displayed depth is limited. A null average means the requested size was not covered by the shown levels. One-sided and locked/crossed snapshots do not get prices. A missing legacy epoch is null. Sequence and epoch are strings, never floating-point. Decimal arithmetic uses up to nine fractional places and truncates calculated averages at nine. No fees, slippage beyond displayed levels, fill guarantees or recommendations are inferred. The snapshot does not establish current conditions after retrieval.

## Optional offline catalog comparison

Python 3.10+; standard library only:

    python3 -B -m unittest -v
    python3 -B catalog_check.py fixtures/catalog-rest.json fixtures/catalog-connect.json

The synthetic comparison reports selected_fields_match. For real external captures, the comparator handles selected public fields only, preserves missing-vs-false flags and absent-vs-zero limits, and calls comparisons over 10 seconds apart inconclusive. Agreement does not establish full schema parity. A failed API response is not a catalog and cannot be compared.

See [attribution and public API references](NOTICE.md) and [MIT license](LICENSE).

## Verification, 9 December 2026

- Node 24.22.3: 14 original analyzer/fake-SDK checks and 6 CLI tests passed. The offline packed CLI installation also reproduced the sample.
- Python 3.12.16: all 8 original catalog checks passed; the synthetic two-file comparison matched the selected fields.
- A live read through this CLI succeeded for BTC-USDT, depth 5, epoch 5, sequence 62766624, at 05:07:25.627 UTC on 9 December. This is snapshot evidence, not a current price claim. The source ZIP includes only synthetic fixtures.
- Independent official REST spot catalog read returned HTTP 200; official ConnectRPC catalog returned HTTP 503 on repeat checks. Live REST/ConnectRPC parity and live SDK behavior were not verified. Linux was tested; Node 22 itself and the Windows npm shim were not run.
