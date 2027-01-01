// This Worker only serves static files. Bank documents are never submitted here.
const headers = {
  'Cache-Control': 'no-store, no-transform',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=(), payment=()',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'"
}
function redirect() {
  return new Response(null, {status:302, headers:{...headers, Location:'https://joinallworld.com/money/'}})
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    if (url.hostname !== 'joinallworld.com') return new Response(null, {status:404, headers})
    if (path.startsWith('/chowdeck/api/')) return new Response(null, {status:410, headers})
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {status:405, headers:{...headers, Allow:'GET, HEAD'}})
    }
    if (path === '/money' || path === '/chowdeck' || path === '/chowdeck/') return redirect()
    if (!path.startsWith('/money/')) return new Response(null, {status:404, headers})
    // Forward neither cookies nor query parameters to the asset layer.
    url.search = ''
    const asset = await env.ASSETS.fetch(new Request(url, {method:request.method}))
    const response = new Response(asset.body, asset)
    for (const [key,value] of Object.entries(headers)) response.headers.set(key,value)
    return response
  }
}
