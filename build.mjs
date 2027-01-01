// Node 22+. No install, environment variables, or network required.
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const source = join(root,'site')
const out = resolve(process.argv[2] || 'dist')
const skin = process.argv[3] && resolve(process.argv[3])
const files = ['index.html','reader.js','model.js','comic.css','history.js','return.js','example.csv']
const content = Object.fromEntries(files.map(name=>[name,read(join(source,name),'utf8')]))
const controls = ['_headers','robots.txt']
const extra = Object.fromEntries(controls.map(name=>[name,read(join(source,name),'utf8')]))
content.LICENSE = read(join(root,'LICENSE'),'utf8')
const themes = ['regular','midnight','explorer','weekend']
const art = {}
if (skin) {
  // Only presentation assets from the owner. No scripts, configuration or customer inputs.
  const images = themes.map(theme=>theme+'.webp')
  for(const name of [...images,'mark.svg','body.woff2','display.woff2','barlowcondensed-OFL.txt','dmsans-OFL.txt'])
    art[name] = read(join(skin,name))
} else {
  // The open edition draws its own kitchen instead of bundling Allworld brand assets.
  const {sheet,mark} = await import('./kitchen.mjs')
  themes.forEach((theme,index)=>{art[theme+'.svg']=sheet(index)})
  art['mark.svg']=mark
  content['comic.css']=content['comic.css'].replace(/^@font-face.*\n/gm,'')
  content['index.html']=content['index.html'].replace(/<link rel="preload"[^>]*>/,'')
}
const serverFiles = ['worker.mjs','chowdeck.mjs','recap.mjs']
const serverCode = Object.fromEntries(serverFiles.map(name=>[name,read(join(root,name),'utf8')]))
const code = Object.entries({...content,...serverCode,...extra}).filter(([key])=>key!=='robots.txt')
const program = 'window.comicFormat='+JSON.stringify(skin?'webp':'svg')+';\nwindow.readerSource='+JSON.stringify(code)+';\n'
if(existsSync(out))throw Error('Please use a new output folder.')
mkdirSync(out)
mkdirSync(join(out,'chowdeck'))
for (const [name,data] of Object.entries(extra)) write(join(out,name),data,{flag:'wx'})
for (const [name,data] of Object.entries({...content,...art,'source.js':program}))
  write(join(out,'chowdeck',name),data,{flag:'wx'})
write(join(out,'index.html'),'<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>2026</title><a href="./chowdeck/">Open the comic</a>',{flag:'wx'})
