import { copyFileSync, mkdirSync, writeFileSync, lstatSync, constants } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = dirname(fileURLToPath(import.meta.url))
const dest = resolve(process.argv[2] || 'dist')
const files = `index.html boot.js card.js story.js year.js csv.js xlsx.js main.js comic.css
artwork/barlowcondensed-OFL.txt artwork/body.woff2 artwork/cover.jpg artwork/day.webp artwork/display.woff2 artwork/dmsans-OFL.txt artwork/lagoon.webp artwork/mark.svg artwork/night.webp
vendor/LICENSE-pdfjs.txt vendor/pdf.min.mjs vendor/pdf.worker.min.mjs
pdf/access.js pdf/ecobank.js pdf/fcmb.js pdf/firstbank.js pdf/generic.js pdf/grouped.js pdf/gtbanks.js pdf/helpers.js pdf/kuda.js pdf/layout.js pdf/moniepoint.js pdf/opay.js pdf/palmpay.js pdf/read.js pdf/reconcile.js pdf/sterling.js pdf/uba.js pdf/wema.js pdf/zenith.js`.trim().split(/\s+/)

mkdirSync(dest)
function copy(name, target) {
  const from = join(source, name)
  if (!lstatSync(from).isFile()) throw Error('Expected regular source file: ' + name)
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(from, target, constants.COPYFILE_EXCL)
}
for (const name of files) copy(name, join(dest, 'money', name))
copy('_headers', join(dest, '_headers'))
writeFileSync(join(dest, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><title>Allworld Comics</title><a href="/money/">Money in Motion</a></html>', {flag:'wx'})
