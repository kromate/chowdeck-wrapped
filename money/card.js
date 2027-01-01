const WIDTH = 1080
const HEIGHT = 1350
const ART = {x: 35, y: 112, width: 1010, height: 906}
const STYLES = [
  {art: 'day', paper: '#FFF3CE', ink: '#171410', title: '#9F2917', pop: '#FFD83B', footer: '#171410', footerText: '#FFF3CE'},
  {art: 'night', paper: '#211239', ink: '#FFF1FD', title: '#FFCBF1', pop: '#FDBDFF', footer: '#F1C4FC', footerText: '#211239'},
  {art: 'lagoon', paper: '#DAFFE9', ink: '#093B2C', title: '#075240', pop: '#EFFF64', footer: '#093B2C', footerText: '#DAFFE9'},
]

const THOUGHTS = new Map([
  ['the one-day wonder', 'A brief appearance can steal the show.'],
  ['weekend headliner', 'The weekend had its own soundtrack.'],
  ['the steady beat', 'You found a rhythm and made it yours.'],
  ['the scene stealer', 'Your wallet knows how to take the spotlight.'],
  ['city in motion', 'Your wallet knows every shortcut in town.'],
  ['the pace setter', 'Your wallet moved to its own rhythm.'],
  ['the marathoner', 'Your wallet went the distance.'],
  ['one take wonder', 'You made it look effortless.'],
  ['the year regular', 'The calendar couldn’t shake your wallet.'],
  ['the all-week cast', 'The whole week got a speaking part.'],
  ['the big-scene lead', 'Your wallet knew when to make an entrance.'],
  ['the quiet cut', 'Even the quiet scenes earned their place.'],
  ['the short feature', 'A short feature can still get an encore.'],
])

function thoughtFor(persona) {
  return THOUGHTS.get(persona.toLowerCase()) ??
    (persona.endsWith(' headliner') ? 'Your calendar has a main character.' : 'Your wallet had a story to tell.')
}

function print(ctx, text, {x, y, size, color, width, align = 'left', face = 'Press', weight = 800}) {
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.font = weight + ' ' + size + 'px ' + face + ', sans-serif'
  const measured = ctx.measureText(text).width
  if (width && measured > width) {
    const fitted = Math.floor(size * width / measured)
    ctx.font = weight + ' ' + fitted + 'px ' + face + ', sans-serif'
  }
  ctx.fillText(text, x, y)
}

function paintArt(ctx, art, frame) {
  const {x, y, width, height} = ART
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, width, height)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  const left = frame % 3 * 512 + 5
  const top = Math.floor(frame / 3) * 512 + 5
  ctx.drawImage(art, left, top, 502, 502, x, y - (width - height) / 2, width, width)
  ctx.restore()
}

function sampleStamp(ctx, ink) {
  ctx.save()
  ctx.translate(901, 177)
  ctx.rotate(0.115)
  ctx.fillStyle = ink
  ctx.fillRect(-102, -28, 214, 68)
  ctx.fillStyle = '#FFF3CE'
  ctx.fillRect(-109, -35, 214, 68)
  ctx.strokeStyle = ink
  ctx.lineWidth = 4
  ctx.strokeRect(-109, -35, 214, 68)
  print(ctx, 'SAMPLE ISSUE', {x: -2, y: 0, size: 35, color: '#171410', align: 'center', width: 190})
  ctx.restore()
}

function weekendShare(s) {
  if (s.weekendPct === 0 && s.weekend > 0) return '<1%'
  if (s.weekendPct === 100 && s.weekend < s.count) return '>99%'
  return s.weekendPct + '%'
}

export function drawCard(s, frames, art, sample, includeCounts = false, style = 0) {
  const closing = frames.at(-1)
  const scenes = [...new Map(frames.map(scene => [scene.frame, scene])).values()]
  const lead = closing.palette % scenes.length
  const variant = Number.isInteger(style) && style >= 0 ? style % STYLES.length : 0
  const openingEdition = STYLES.findIndex(theme => theme.art === scenes[lead].art)
  const theme = STYLES[(Math.max(0, openingEdition) + variant) % STYLES.length]
  const scene = scenes[(lead + variant) % scenes.length]
  const portrait = art[theme.art] ?? art.day ?? art.night ?? art.lagoon
  if (!portrait) throw new Error('The comic artwork is still loading.')

  const persona = closing.heading
  const thought = thoughtFor(persona)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d', {alpha: false})
  const number = new Intl.NumberFormat('en-NG')
  const figures = includeCounts === true ? [
    [number.format(s.count), 'TRANSACTIONS'],
    [number.format(s.days), 'ACTIVE DAYS'],
    [weekendShare(s), 'WEEKEND TRANSACTION SHARE'],
  ] : []

  const alt = [
    sample ? 'Fictional sample from Allworld Comics' : 'Allworld Comics',
    'Money in Motion, ' + s.year,
    persona,
    thought,
    ...figures.map(([value, label]) => value + ' ' + label.toLowerCase()),
    'Comic illustration of a caped wallet in Lagos',
    'joinallworld.com/money',
  ].join('. ')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', alt)
  canvas.textContent = alt

  ctx.fillStyle = theme.paper
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.fillStyle = theme.pop
  ctx.fillRect(34, 24, 390, 70)
  ctx.fillStyle = theme.ink
  ctx.fillRect(34, 90, 390, 4)
  print(ctx, 'ALLWORLD COMICS', {x: 49, y: 56, size: 45, color: '#171410', width: 358})
  print(ctx, String(s.year), {x: 1044, y: 58, size: 71, color: theme.ink, align: 'right', width: 270})

  paintArt(ctx, portrait, scene.frame)
  ctx.strokeStyle = theme.ink
  ctx.lineWidth = 7
  ctx.strokeRect(ART.x, ART.y, ART.width, ART.height)
  if (sample) sampleStamp(ctx, '#171410')

  const centered = {x: WIDTH / 2, align: 'center'}
  print(ctx, persona.toUpperCase(), {...centered, y: figures.length ? 1082 : 1101, size: figures.length ? 107 : 121,
    width: 995, color: theme.title})
  print(ctx, thought, {...centered, y: figures.length ? 1142 : 1193, size: figures.length ? 30 : 37,
    width: 962, color: theme.ink, face: 'Letter', weight: 650})

  if (figures.length) {
    ctx.fillStyle = theme.ink
    ctx.fillRect(40, 1175, 1000, 2)
    ctx.fillRect(359, 1190, 2, 64)
    ctx.fillRect(719, 1190, 2, 64)
    for (const [index, [value, label]] of figures.entries()) {
      const x = 180 + index * 360
      print(ctx, value, {x, y: 1208, size: 46, color: theme.title, align: 'center', width: 280})
      print(ctx, label, {x, y: 1242, size: 18, color: theme.ink, align: 'center', width: 307, face: 'Letter'})
    }
  }

  ctx.fillStyle = theme.footer
  ctx.fillRect(0, 1275, WIDTH, 75)
  print(ctx, 'MONEY IN MOTION', {x: 35, y: 1311, size: 36, color: theme.footerText, width: 450})
  print(ctx, 'joinallworld.com/money', {x: 1045, y: 1312, size: 27, color: theme.footerText, align: 'right',
    width: 510, face: 'Letter'})
  return canvas
}
