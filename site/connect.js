// One user-initiated OAuth grant. Codes, tokens and order rows stay out of the comic. Scrub the one-time callback before loading other assets.
const account = (() => {
  const site = 'https://joinallworld.com/chowdeck/'
  const issuer = 'https://api.chowdeck.com'
  const resource = issuer + '/mcp'
  const client = site + 'client.json'
  const key = 'aw.comic.pkce.v1'
  const query = new URLSearchParams(location.search)
  const returning = query.has('code') || query.has('error') || query.has('state')
  if (returning) history.replaceState(null, '', location.pathname)
  const encoded = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
  const random = () => encoded(crypto.getRandomValues(new Uint8Array(32)))
  const supported = location.origin + location.pathname === site && window.self === window.top
  const require = (condition, reason = 'provider') => { if (!condition) throw Error(reason) }
  let handled = false

  async function connect() {
    require(supported,'origin')
    const state = random(), verifier = random()
    const challenge = encoded(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
    const consent = new URL(issuer + '/oauth/authorize')
    consent.search = new URLSearchParams({response_type:'code',client_id:client,redirect_uri:site,
      resource,scope:'orders:read',code_challenge_method:'S256',code_challenge:challenge,state})
    sessionStorage.setItem(key, JSON.stringify({verifier,state,issued:Date.now()}))
    location.assign(consent.href)
  }

  async function post(url, options, signal, notify = false) {
    const r = await fetch(url, {...options, method:'POST',signal,credentials:'omit',
      cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'})
    require(r.ok)
    if (notify) return
    require(r.headers.get('content-type')?.includes('application/json'))
    const reader = r.body.getReader(), decoder = new TextDecoder()
    let size = 0, text = ''
    for (;;) {
      const {done,value} = await reader.read()
      if (done) break
      if ((size += value.length) > 4194304) { await reader.cancel(); throw Error('size') }
      text += decoder.decode(value,{stream:true})
    }
    return JSON.parse(text + decoder.decode())
  }

  async function discover(access, signal, progress) {
    let id = 0, version
    async function rpc(method, params, notify = false) {
      const request = {jsonrpc:'2.0',method,params}
      if (!notify) request.id = ++id
      const headers = {Authorization:'Bearer '+access, 'Content-Type':'application/json',
        Accept:'application/json, text/event-stream'}
      if (version) headers['MCP-Protocol-Version'] = version
      const response = await post(resource,{headers,body:JSON.stringify(request)},signal,notify)
      if (notify) return
      require(response?.jsonrpc === '2.0' && response.id === request.id && !response.error && response.result)
      return response.result
    }
    const hello = await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'allworld-comics',version:'1.0.0'}})
    require(['2025-11-25','2025-06-18','2025-03-26'].includes(hello.protocolVersion))
    version = hello.protocolVersion
    await rpc('notifications/initialized',{},true)
    progress('Checking which orders Chowdeck can share…')
    const tools = []
    let cursor
    for (let n=0;n<8;n++) {
      const page = await rpc('tools/list',cursor ? {cursor} : {})
      require(Array.isArray(page.tools))
      tools.push(...page.tools)
      cursor = page.nextCursor
      if (!cursor) break
      require(typeof cursor === 'string' && cursor.length <= 1024)
    }
    require(!cursor)
    // Compatibility gate only. No such listing is in the published MCP reference.
    // Never guess IDs, repurpose single-order tracking or execute arbitrary tool names.
    const listing = tools.find(t => t.name === 'list_orders' && t.annotations?.readOnlyHint === true &&
      t.inputSchema?.properties?.page?.type === 'integer' &&
      t.inputSchema?.properties?.per_page?.type === 'integer' &&
      (t.inputSchema.required || []).every(k => ['page','per_page'].includes(k)))
    require(listing, 'unavailable')
    const rows = []
    let total
    for (let page=1;page<=50;page++) {
      progress('Reading order history · page '+page)
      const result = await rpc('tools/call',{name:'list_orders',arguments:{page,per_page:100}})
      const body = result.structuredContent
      require(!result.isError && body?.status === 'success','incomplete')
      const {data,meta} = body
      if (page===1) total=meta?.total
      require(Number.isSafeInteger(total) && total>=0 && total<=5000 &&
        meta?.current_page===page && meta.total===total &&
        meta.total_pages===Math.max(1,Math.ceil(total/100)) &&
        Array.isArray(data) && data.length===Math.min(100,total-rows.length),'incomplete')
      rows.push(...data)
      if (page===meta.total_pages) return orderSummary.fromRows(rows)
    }
    throw Error('incomplete')
  }

  async function finish(signal, progress) {
    require(!handled && returning && supported,'expired')
    handled = true
    const saved = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    const pending = JSON.parse(saved || 'null')
    const valid = v => typeof v === 'string' && /^[\w-]{43}$/.test(v)
    require(valid(pending?.state) && valid(pending.verifier) &&
      query.getAll('state').length===1 && pending.state===query.get('state') &&
      Date.now()>=pending.issued && Date.now()-pending.issued < 600000,'expired')
    if (query.has('error')) throw Error('declined')
    require(query.getAll('code').length===1 && query.get('code') && query.get('code').length<=4096 &&
      query.getAll('iss').length===1 && query.get('iss')===issuer,'expired')
    const grant = new URLSearchParams({grant_type:'authorization_code',client_id:client,
      redirect_uri:site,resource,code:query.get('code'),code_verifier:pending.verifier})
    query.delete('code')
    const token = await post(issuer+'/oauth/token',{body:grant},signal)
    require(typeof token.access_token==='string' && token.access_token.length>0 &&
      String(token.token_type).toLowerCase()==='bearer' && (!token.scope || token.scope==='orders:read'))
    // Never persist or use a refresh token.
    return discover(token.access_token,signal,progress)
  }
  function forget() {
    try { sessionStorage.removeItem(key) } catch {}
    for (const field of ['code','state','error','error_description']) query.delete(field)
  }
  if (!returning && supported) forget()
  return {returning, supported, connect, finish, forget}
})()
