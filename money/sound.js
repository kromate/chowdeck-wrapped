// Original local audio. No statement fields enter the sound engine.
export function soundtrack(button) {
  const Audio = window.AudioContext || window.webkitAudioContext
  let context, loading, track, notes, music, enabled=true, playing=false
  let position=0, since=0, generation=0
  const accents=new Set()
  const cuts=[[.115,.34],[3.04,.36],[3.72,.57]]

  function paint() {
    button.setAttribute('aria-pressed',String(enabled))
    button.title=enabled?'Mute music and effects':'Turn on music and effects'
    button.querySelector('use').setAttribute('href',enabled?'#audible':'#muted')
  }
  function stopMusic(rewind=false) {
    if(music){
      position=(position + context.currentTime - since) % track.duration
      music.stop()
      music.disconnect()
      music=null
    }
    if(rewind)position=0
  }
  function hush(rewind=false) {
    ++generation
    stopMusic(rewind)
    for(const node of accents){ node.stop();node.disconnect() }
    accents.clear()
  }
  function source(buffer,level,rate=1) {
    const node=context.createBufferSource()
    const volume=context.createGain()
    volume.gain.value=level
    node.buffer=buffer
    node.playbackRate.value=rate
    node.connect(volume).connect(context.destination)
    node.onended=()=>{node.disconnect();volume.disconnect();accents.delete(node)}
    return node
  }
  function sync(){
    if(!enabled||!playing||document.hidden||!track||music||context.state!=='running')return
    music=source(track,.37)
    music.loop=true
    since=context.currentTime
    music.start(0,position)
  }
  function effect(frame) {
    const [cut,pitch]=[[0,1],[2,1.08],[0,.84],[1,1.04],[1,.9],[2,.9]][frame]||[0,1]
    const playCut=(n,delay,rate)=>{
      const node=source(notes,.62,rate)
      accents.add(node)
      node.start(context.currentTime+delay,...cuts[n])
    }
    playCut(cut,0,pitch)
    if(frame===5)playCut(2,.23,1.28)
  }
  function decode(bytes){
    const data=Uint8Array.from(atob(bytes),ch=>ch.charCodeAt(0))
    return context.decodeAudioData(data.buffer)
  }
  async function prepare(frame){
    if(!enabled||document.hidden||!Audio)return
    const now=performance.now()
    const id=generation
    try{
      context??=new Audio()
      const resume=context.state==='running'?null:context.resume()
      loading??=import('./audio-data.js').then(m=>Promise.all([decode(m.music),decode(m.effects)]))
      const [buffers]=await Promise.all([loading,resume])
      ;[track,notes]=buffers
      if(!enabled||document.hidden||generation!==id)return
      sync()
      if(frame!=null&&performance.now()-now<650)effect(frame)
    }catch{
      if(generation!==id)return
      loading=null
      enabled=false
      hush()
      paint()
      button.title='Audio unavailable. Tap to retry or reload when connected.'
    }
  }
  button.hidden=!Audio
  paint()
  button.onclick=()=>{
    enabled=!enabled
    paint()
    if(enabled)prepare(0)
    else hush()
  }
  return {
    pause(rewind=false){playing=false;hush(rewind)},
    play(){playing=true;prepare()},
    scene(frame,auto){
      ++generation
      playing=auto
      if(!auto)stopMusic(frame===5)
      prepare(frame)
    }
  }
}
