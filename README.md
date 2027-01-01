# Money in Motion · Allworld Comics

[Open the app](https://joinallworld.com/money/) · [Read the source and verification notes](./money/README.md)

The current app reads a Nigerian bank statement on your device and makes a comic. Only the **money/** directory is used in the release. It has no account connection, order API or sign-in.

---

## Archived project · My 2026 on Chowdeck

The following notes describe the previous implementation. The old URL now leads to Money in Motion.

An independent, open-source comic by Allworld. This is not an official Chowdeck year in review. [Open the comic](https://joinallworld.com/chowdeck/).

## How it works

1. **Connect your account** (primary flow):
   - First shows a clear **risk and data-retention disclosure** explaining that this is an independent Allworld app, that Chowdeck's phone-OTP login temporarily produces a full customer session, and that Chowdeck's [Terms of Use](https://www.chowdeck.com/terms) require customers to keep login details confidential.
   - Only after explicit confirmation does the modal accept your Chowdeck phone number (`NG +234` or `GH +233`), request a Chowdeck one-time login code, verify the code on the Cloudflare Worker, paginate completed orders via `GET /customer/order?status=completed&page=N&per_page=100` (`x-chowdeck-api-version: v2`), compute your 2026 aggregate summary in memory, and immediately discard your phone number, login code, temporary session token, and individual order rows.
   - Nothing is written to a database, KV store, or log. Only the 9 aggregate recap fields (`year`, `orders`, `months`, `afterDark`, `weekend`, `vendors`, `repeats`, `busiest`, `peak`) are returned to the browser.
2. **Use order file** (offline fallback):
   - Accepts one CSV, tab-separated or JSON history file and parses it 100% inside your browser tab without uploading it. Read [Chowdeck's support instructions](https://help.chowdeck.com/en/articles/11895163-how-to-view-your-order-history-and-receipts) or test with the fictional [example CSV](site/example.csv).
3. **No, read sample**:
   - Explores four fictional 2026 issues without connecting an account or selecting a file.

## Calculation rules

Successful, completed, and delivered orders in 2026 count (cancelled, rejected, failed, and refunded orders are excluded). Vendor names are normalized and grouped. Weekend means Saturday or Sunday. Late orders start at 22:00 and end before 05:00. All calculations use Lagos time (`Africa/Lagos`, UTC+1). The comic does not infer spending, gender, or nutrition.

## Share an issue

On the final panel, **Share stats** opens your device’s share sheet when it supports file sharing. Otherwise you can preview and save the 1080 × 1350 PNG image. The card contains only the edition label, illustration, comic title, completed orders, different spots, weekend and late counts. It excludes vendor names, order IDs, phone numbers, and private links.

## Server & privacy architecture

- [worker.mjs](worker.mjs): Cloudflare Worker serving `/chowdeck/api/auth/request-otp`, `/chowdeck/api/auth/resend-otp`, and `/chowdeck/api/recap` with same-origin checks (`Origin`, `Sec-Fetch-Site`, `X-Requested-With`), server-side `consentAcknowledged: true` enforcement, `Cache-Control: private, no-store`, and `observability.enabled = false`. Static assets are served through `env.ASSETS`.
- [chowdeck.mjs](chowdeck.mjs): Strict allowlisted Chowdeck HTTP client supporting only `/auth/phone/validate`, `/auth/login`, `/auth/resend-otp`, `/auth/login/validate-otp`, and read-only `GET /customer/order?status=completed`. No cart, checkout, wallet, or profile mutation endpoints exist in this codebase.
- [recap.mjs](recap.mjs): Pure-ESM 2026 pagination and aggregation engine. Stops paginating once orders cross before 2026, deduplicates IDs across pages, validates every invariant via `checkedYear`, and returns only aggregate counts and month names.
- Every frontend file and all three server files (`worker.mjs`, `chowdeck.mjs`, `recap.mjs`) are bundled into **View source** inside the live app so any visitor can audit the exact code running on the page and Worker.

## Run and test from source

Use Node 22 or later. There are no package dependencies.

```sh
node --test test.mjs
node build.mjs dist
```

Pass a new output path and an optional authorized skin directory as the two `build.mjs` arguments. Existing output is never overwritten.

## License

Code and example drawings are MIT licensed. Names and trademarks belong to their respective owners. The hosted brand artwork is outside this license.
