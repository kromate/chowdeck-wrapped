// Ignore callbacks from the retired connection test. Do not redeem old grants.
try { sessionStorage.removeItem('aw.comic.pkce.v1') } catch {}
if (location.search) history.replaceState(null, '', location.pathname + location.hash)
