const {test,after} = require('node:test');
const assert = require('node:assert/strict');
const server = require('./server');
after(() => server.close());
test('serves app and safely reports unconfigured provider', async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await fetch(base); assert.equal(page.status, 200); assert.match(await page.text(), /berthway/i);
  const result = await fetch(base+'/api/pnr',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pnr:'1234567890'})});
  assert.equal(result.status, 503); assert.match((await result.json()).error,/not configured/i);
  const unknown = await fetch(base+'/server.js'); assert.equal(unknown.status,404);
  const cross = await fetch(base+'/api/pnr',{method:'POST',headers:{origin:'https://example.com','content-type':'application/json'},body:'{}'}); assert.equal(cross.status,403);
});
