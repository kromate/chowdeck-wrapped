# My 2026 on Chowdeck

An independent, open-source comic by Allworld. This is not an official Chowdeck year in review. [Open the comic](https://joinallworld.com/chowdeck/).

## Try it

Use **No, read sample** to explore four fictional issues. **Use order file** accepts one CSV, tab-separated or JSON history file. Read the [Chowdeck support instructions](https://help.chowdeck.com/en/articles/11895163-how-to-view-your-order-history-and-receipts) to ask for a history summary. Its format is not guaranteed. [Example CSV](site/example.csv) is fictional.

Use one row per order with unique order_id, created_at, vendor_name and status. For JSON use an array or an object with an orders array. Use ISO dates with a time, such as 2026-04-21 19:30. Times without a zone are interpreted in Lagos. Files must be UTF-8 and at most 5 MiB. Results reflect the file only. The reader cannot verify a complete year or the file owner.

Successful, completed and delivered orders count. Repeated IDs, ambiguous columns, unknown statuses or invalid dates stop the import. Up to 10,000 input rows and 5,000 completed orders in 2026 are supported. Vendor names are normalized and grouped. A branch may share a name. Weekend means Saturday or Sunday. Late orders start at 22:00 and end before 05:00. All calculations use Lagos time. The comic does not infer spending, gender or nutrition.

## Share an issue

On the final panel, **Share stats** opens your device’s share sheet when it supports file sharing. You choose the destination and confirm. Otherwise you can preview and save the image. The card contains the edition label, illustration, comic title, completed orders, different spots, weekend and late counts. It excludes vendor names, order IDs and private links. The optional Allworld invitation on the final panel opens the social app without your data.

## History integration

The public comic does not require an Allworld or GoalMatic account. **Connect your account** explains the privacy implications and directs visitors to the available options. It does not collect phone numbers or login codes. Chowdeck’s [documented order tools](https://chowdeck-api.readme.io/docs/mcp-tools) need known order IDs. The comic cannot currently fetch a customer's history automatically.

[recap.mjs](recap.mjs) is a server library for a provider-authorized, read-only history source. It is not a public endpoint. A trusted caller must obtain user consent and supply a request-scoped reader with `readPage({page, perPage, signal})` and `release()`. Never accept a customer session, login code or arbitrary API address from the browser. A provider connection is not included.

The adapter contract uses pages of 100 completed orders with `data` rows (id, created_at, vendor_name, status) and `meta` (current_page, total, total_pages). Map a verified provider response to that contract before use. It checks totals, page lengths, duplicate IDs and dates. It refuses incomplete results, limits the history to 5,000 orders and requests cancellation after 30 seconds. No automatic retries. The caller must honor cancellation, release its handles and disable request body and header logging. The response contains summary numbers and month names only. Test data is synthetic. Provider schema, access and retention policies require separate verification before enabling this route.

## Privacy

The file parser runs locally. Do not post phone numbers, codes, order files, access tokens or screenshots of your account in issues. The app does not save results to a profile. Sharing a card or saving a copy is your choice.

The reader uses no database, analytics SDK or third-party scripts. A legacy loopback reader can hand off a validated numeric summary through a one-use browser channel when it opens the private view. No sign-in code for that separate reader is included. Clear the comic, leave the page or let a private story go idle for five minutes to reset its display.

## Run from source

Use Node 22 or later. There are no package dependencies.

```sh
node build.mjs
```

Open dist/chowdeck/index.html or serve dist with a static file server. The default edition includes an original SVG pot. The hosted edition uses separately supplied art, mark and fonts. Those presentation assets are excluded from this repository. The browser and server use the same calculation and validation code. Pass an empty output path that does not yet exist and an optional authorized skin directory as the two build arguments. Existing output is never overwritten.

Serve the site with the security headers in site/_headers. The static viewer has no API connections.

## License

Code and example drawings are MIT licensed. Names and trademarks belong to their respective owners. The hosted brand artwork is outside this license.
