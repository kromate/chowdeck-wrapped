// Six panels per sheet, painted entirely with SVG shapes.
const palette = [['#bd3a21','#ffcf46'],['#00aeaf','#693298'],['#ffbe26','#007356'],['#b071e6','#ff935a']]
const ink = '#1b1720'
function pot(tone, i) {
  const lid = [-2,-18,5,1,12,-8][i]
  const eyes = i === 3 || i === 5 ? '<path d="M-64 48q20 24 40 0m46 0q20 24 40 0" fill="none"/>'
    : [-42,42].map(x=>'<ellipse cx="'+x+'" cy="43" rx="21" ry="31" fill="#fff"/><circle cx="'+(x+i*3-6)+'" cy="50" r="10" fill="'+ink+'"/>').join('')
  return `<g stroke="${ink}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-100 40h-55v26h42m205-26h60v26h-47" fill="#fff"/>
    <path d="M-122 0h244l-9 105q-2 44-53 44H-60q-51 0-53-44Z" fill="${tone}"/>
    <path d="M-99 27l4 63q0 24 19 29" fill="none" stroke="#fff" opacity=".5"/>
    <g transform="translate(0 ${i===1?-28:0}) rotate(${lid})">
      <rect x="-25" y="-74" width="50" height="35" rx="16" fill="${ink}"/>
      <path fill="${tone}" d="M-122-7Q-103-61 0-59T122-7Z"/>
      <rect x="-132" y="-14" width="264" height="21" rx="10" fill="#fff8e4"/>
    </g>${eyes}<path d="M-20 94q20 ${i===1?-27:25} 40 0" fill="none"/>
  </g>`
}
export const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-175 -130 350 350">'+pot('#ffbe26',0)+'</svg>'
export function sheet(index) {
  const [tone,paper]=palette[index]
  const panels=Array.from({length:6},(_,i)=>{
    const spokes=Array.from({length:18},(_,j)=>`<path d="M256 256l-36-400h70Z" fill="#fff" opacity=".18" transform="rotate(${20*j+i*5} 256 256)"/>`).join('')
    const motif=['01','02','03','04','05','06'][i]
    return `<svg x="${i%3*512}" y="${Math.floor(i/3)*512}" width="512" height="512" viewBox="0 0 512 512">
     <rect width="512" height="512" fill="${paper}"/>${spokes}
     <text x="390" y="105" font-size="82" font-family="sans-serif" font-weight="bold" fill="#fff" opacity=".65">${motif}</text>
     <ellipse cx="262" cy="381" rx="180" ry="28" fill="${ink}" opacity=".5"/>
     <g transform="translate(${252+14*Math.sin(i)} 204) rotate(${[-6,11,-12,6,-8,3][i]}) scale(1.18)">${pot(tone,i)}</g>
    </svg>`
  })
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024">'+panels.join('')+'</svg>'
}
