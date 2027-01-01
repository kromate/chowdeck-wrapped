# My 2026 on Chowdeck

An independent, open-source comic by Allworld. This is not an official Chowdeck year in review. [Open the comic](https://joinallworld.com/chowdeck/).

## Try it

Use **Read sample** to explore four fictional issues. **Get my recap** accepts one CSV, tab-separated or JSON history file. Read the [Chowdeck support instructions](https://help.chowdeck.com/en/articles/11895163-how-to-view-your-order-history-and-receipts) to ask for a history summary. Its format is not guaranteed. [Example CSV](site/example.csv) is fictional.

Use one row per order with unique order_id, created_at, vendor_name and status. For JSON use an array or an object with an orders array. Use ISO dates with a time, such as 2026-04-21 19:30. Times without a zone are interpreted in Lagos. Files must be UTF-8 and at most 5 MiB. Results reflect the file only. The reader cannot verify a complete year or the file owner.

Successful, completed and delivered orders count. Repeated IDs, ambiguous columns, unknown statuses or invalid dates stop the import. Up to 10,000 input rows and 5,000 completed orders in 2026 are supported. Vendor names are normalized and grouped. A branch may share a name. Weekend means Saturday or Sunday. Late orders start at 22:00 and end before 05:00. All calculations use Lagos time. The comic does not infer spending, gender or nutrition.

## Share an issue

On the final panel, **Share stats** opens a preview of a PNG generated in your browser. It contains the edition label, illustration, comic title, completed orders, different spots, weekend and late counts. Choose Share image or Save image to export. This never includes vendor names, order IDs, login details or a private recap link.

## Connection test

The optional production-only connection uses [Chowdeck authorization](https://chowdeck-api.readme.io/docs/mcp-authentication) with PKCE and orders:read. Only enter a verification code on Chowdeck. The browser uses the published authorization and token endpoints. No GoalMatic account or customer-login proxy is involved.

**A successful connection does not mean automatic history is available.** The [documented tools](https://chowdeck-api.readme.io/docs/mcp-tools) require an existing order ID for status and timeline. After consent, the client initializes MCP and checks tools/list. It does not guess order IDs or generate orders. A compatibility branch accepts a read-only list_orders tool only if the service advertises a matching page and per_page schema. That branch is experimental and has no confirmed live provider support. It requires consistent totals and complete pages. When unavailable, use an order file. No results silently switch to examples.

## Privacy

The file parser is local. Do not post phone numbers, codes, order files, access tokens or screenshots of your account in issues. A sign-in stores a random verifier, state and start time in this tab's session storage until return, restart or tab closure. The callback uses a one-time authorization code in the URL, which the page removes before loading other assets. The hosting provider handles that initial HTTP request. Tokens stay in memory in this tab, are never saved by the app and are never refreshed. Any provider-side permissions are managed by Chowdeck.

The reader uses no database, analytics SDK or third-party scripts. A legacy loopback reader can hand off a validated numeric summary through a one-use browser channel when it opens the private view. No sign-in code for that separate reader is included. Clear the comic, leave the page or let a private story go idle for five minutes to reset its display.

## Run from source

Use Node 22 or later. There are no package dependencies.

```sh
node build.mjs
```

Open dist/chowdeck/index.html or serve dist with a static file server. The default edition includes an original SVG pot. The hosted edition uses separately supplied art, mark and fonts. Those presentation assets are excluded from this repository. The calculation, import and connection logic is shared. Pass an empty output path that does not yet exist and an optional authorized skin directory as the two build arguments. Existing output is never overwritten.

For an independent OAuth deployment, configure your own HTTPS callback, client metadata document and production origin consistently in site/client.json and site/connect.js. Serve the JSON document without redirects. Honor the headers in site/_headers, disable edge injection, and exclude callback parameters from request logs. Never embed a client secret. The connection test is disabled for local copies.

## License

Code and example drawings are MIT licensed. Names and trademarks belong to their respective owners. The hosted brand artwork is outside this license.
