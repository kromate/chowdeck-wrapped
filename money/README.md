# Money in Motion

[Open Money in Motion](https://joinallworld.com/money/) · An Allworld Comics app

[Browse all 26 illustrated money types](https://joinallworld.com/money/#types) without a statement. [The gallery](cast.js) runs fictional 2026 histories through the same rules as the reader. Pick a card to see the ending, replay the seven scenes or save a sample PNG.

For your own recap, choose one bank statement, pick a calendar year and open **Check private totals** to compare the figures with your statement. The last panel shows your active days, longest run, busiest month and transactions by weekday. Open **Day & month details** to see the counts for each listed date. **Share my type** previews a 1080 × 1350 image. Each title has a distinct lead illustration. Two alternate covers remix scenes from the comic. The app requests the same set of illustration sheets for every reader. On a poor connection it can fall back to available art.

## What happens to your file

* [The reader](main.js) opens your selection in the browser. No account connection, analytics, API, remote fonts or AI service is used. The host receives ordinary requests for the site and its assets. A PDF loads the bundled reader on first use. A locked file may prompt for its document password locally. Never enter a banking password or PIN.
* Dates, directions and amounts are used for calculations in memory. The reader has no database, cookies, local storage or statement upload endpoint. The [static Worker](entry.mjs) rejects POST. The [content policy](_headers) blocks network connections from app scripts.
* **Clear my recap** or leave the page to discard the view. A personal recap also clears after five idle minutes while the page is running. Browser timers can be suspended in the background. Clearing does not delete your original file or pictures you saved.
* A [share cover](card.js) includes the year, a playful title, artwork and the app address. Activity counts and the percentage of transactions on weekends are optional. No balances, money amounts, names, account numbers, bank names or transaction descriptions are printed. Review the image before sending it. What you send is handled by the app you choose.

## Music and effects

The speaker button switches off both the original instrumental and comic cues. Sound starts on a play gesture. Pause, backgrounding and clearing stop playback. Audio is served as a separate local module built from the two compressed files in [sounds](sounds). No money data is passed to the sound engine. The app works without audio.

## Calculations

[year.js](year.js) groups transaction dates by calendar year and computes integer kobo totals. Money in counts credits. Money out counts debits. Both can include transfers and reversals. Net movement equals money in minus money out. These numbers cannot establish income, savings or consumption. The displayed dates are the first and last transactions found for that year. Short periods stay short.

[story.js](story.js) uses counts, active dates, ties, weekdays and consecutive days to choose the panels, palette, speech and closing title. Weekend share divides Saturday and Sunday transactions by all transactions in the selected year. It is rounded to a whole percent, with less than 1% and more than 99% used for nonzero remainders near the endpoints. The chart measures transaction counts. The final panel shows a money type and a line to share. Big Move Boss means one of five or more debits accounted for at least half of all debit value. A debit could be a transfer. Weekend Minister means at least 40% of four or more transactions were on a weekend. These are playful observations. The same activity can produce the same comic. No rankings against other people are inferred.

## Input limits

Choose one **naira** account, up to 15 MiB. Confirm the currency yourself if the export omits it. Compare totals and dates before sharing. This is a personal recap and cannot certify a bank statement.

* [Text PDF](pdf/read.js), up to 100 pages. Scans and photos are unsupported. A PDF needs matching printed totals or running balances. Files can be refused if several readings disagree, if layout information is missing, or if the bank changes a template.
* There are specialised readers for Access, Ecobank, FCMB, FirstBank, GTBank, Kuda, Moniepoint, OPay, PalmPay, Sterling, UBA, Wema and Zenith. Fidelity, Keystone, Polaris, Stanbic IBTC and Union use generic layout matching. A bank name in the chooser does not guarantee support for every export.
* [UTF-8 CSV or TSV](csv.js) and [XLSX](xlsx.js) with a single account table. Use columns such as Transaction Date, Debit, Credit and Balance. Use explicit year-month-day dates or unambiguous local dates. Avoid formulas and extra worksheets. Where there is no complete cross-check the app marks the result **Unchecked**. Download a fresh spreadsheet if the PDF is unreadable.

## Reproduction and evidence

Run `node --test test-*.mjs` in this directory with Node 24. Tests use generated statements and include 10,000 fictional histories for measuring repeated story choices. Run `node build.mjs dist` with a fresh destination. Serve the resulting dist folder over HTTP and open `/money/`. No package installation is needed. The production Worker uses a static asset binding named ASSETS with Worker-first routing. Only files named in [build.mjs](build.mjs) go into the static release.

The separate browser checks use public test material from [Bankstract](https://github.com/logickoder/bankstract/tree/f27066ec0beb4c1d298a961b7c8c4234afe9e858/tests) and the fictional [Harmattan](https://evalmatch.com/corpus/files/nigeria_harmattan_bank_statement_drcr.pdf) and [Ember](https://evalmatch.com/corpus/files/nigeria_ember_wallet_statement_17pg.pdf) PDFs. No customer files are bundled. The [practice pack](https://joinallworld.com/money/examples/allworld-practice.zip) contains 13 deliberately fictional PDF and XLSX pairs with [expected totals](examples/expected.csv). Their dates and amounts come from [practice.mjs](practice.mjs). The bank names describe reader formats only. The Excel files use a common plain table. These examples demonstrate imports and do not authenticate a particular bank export. Legacy XLS files and formula-driven workbooks are unsupported.

| Public fixture | Transactions | Cross-check |
| --- | ---: | --- |
| FirstBank PDF | 14 | Printed credits and debits |
| Zenith PDF | 21 | Running balances and net movement |
| OPay PDF and XLSX | 18 each | Matching movements |
| PalmPay PDF | 27 | Printed credits and debits |
| Harmattan PDF | 81 | Published totals |
| Ember PDF | 629 | Published totals |
| [Access](https://bankfileconverter.net/bank-statement-examples/access-bank) and [Zenith](https://bankfileconverter.net/bank-statement-examples/zenith-bank) educational PDFs | 10 each | Fictional examples with separate In and Out columns |

Synthetic layout checks cover additional banks. These fixtures do not measure accuracy across all Nigerian banks. No bank sponsors or endorses this project. Please report problems with fictional rows and formatting details only. Do not post real statements or passwords.

## Credits

The comic and application code use the repository [MIT license](../LICENSE). Some statement readers adapt the author's earlier [Finance Wrapped](https://github.com/kromate/finance-wrapped) work. The upstream project retains its own terms. The Allworld mark and comic artwork are separate from the source code license. The illustrations and original audio were generated for the app. PDF.js 4.10.38 retains its [Apache license](vendor/LICENSE-pdfjs.txt). [Barlow Condensed](artwork/barlowcondensed-OFL.txt) and [DM Sans](artwork/dmsans-OFL.txt) retain their font licenses.
