import assert from 'node:assert/strict'
import test from 'node:test'
import worker from './entry.mjs'

const origin = 'https://joinallworld.com'
const read = (path, init, env) => worker.fetch(new Request(origin + path, init), env)
test('short links remove query parameters', async () => {
  for (const path of ['/money', '/chowdeck', '/chowdeck/']) {
    const r = await read(path + '?old=1')
    assert.equal(r.status, 302)
    assert.equal(r.headers.get('location'), origin + '/money/')
  }
})
test('only the static reader may receive requests', async () => {
  for (const path of ['/chowdeck/api/login', '/chowdeck/api/verify']) {
    assert.equal((await read(path, {method:'POST'})).status, 410)
  }
  assert.equal((await read('/money/', {method:'POST'})).status, 405)
  assert.equal((await read('/moneybox/')).status, 404)
  assert.equal((await read('/')).status, 404)
  assert.equal((await read('/chowdeck/reader.js')).status, 404)
  const r = await read('/money/main.js?old=1', {headers:{cookie:'example=1'}}, {ASSETS:{fetch(req) {
    assert.equal(req.url, origin + '/money/main.js')
    assert.equal(req.headers.has('cookie'), false)
    return new Response('example')
  }}})
  assert.equal(await r.text(), 'example')
  assert.match(r.headers.get('content-security-policy'), /connect-src 'none'/)
  assert.match(r.headers.get('cache-control'), /no-store/)
})
