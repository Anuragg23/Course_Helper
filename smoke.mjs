import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const base = 'http://127.0.0.1:8000';
async function request(path, expected, cookie = '', data) {
  const response = await fetch(base + path, {
    redirect: 'manual', headers: { cookie },
    method: data ? 'POST' : 'GET', body: data && new URLSearchParams(data)
  });
  assert.equal(response.status, expected, path + ' returned ' + response.status);
  return response;
}
async function account() {
  const credentials = { username: randomUUID(), password: randomUUID() };
  await request('/create2', 302, '', credentials);
  const login = await request('/login', 302, '', credentials);
  return login.headers.get('set-cookie').split(';')[0];
}
await request('/health', 200);
await request('/login', 200);
await request('/Home', 200);
await request('/signup', 200);
assert.equal((await request('/create', 302, '', {})).headers.get('location'), '/login');
const first = await account();
const second = await account();
await request('/', 200, first);
const data = { name: 'TestCourse', Type: 'Tech', credit: '3', code: 'CS101',
  image: 'https://example.org/test.png', Description: 'demo' };
await request('/create', 302, first, data);
const list = async cookie => (await request('/all', 200, cookie)).text();
const id = (await list(first)).match(/\/delete\/([a-f0-9]{24})/)?.[1];
assert.ok(id, 'Course link missing');
if (process.argv.includes('--restart')) {
  execFileSync('docker', ['compose','restart','web'], { stdio: 'inherit' });
  for (let i=0; i<30; i++) {
    try { if ((await fetch(base+'/health')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok((await list(first)).includes(id));
}
assert.ok(!(await list(second)).includes(id));
await request('/edit/'+id, 404, second);
await request('/update/'+id, 404, second, data);
await request('/delete/'+id, 404, second, {});
const edit = await (await request('/edit/'+id+'?returnTo=/tech', 200, first)).text();
assert.match(edit, /<option value="Tech" selected>/);
assert.match(edit, /name="returnTo" value="\/tech"/);
const edited = await request('/update/'+id,302,first,{name:'Renamed',returnTo:'/tech'});
assert.equal(edited.headers.get('location'), '/tech');
const tech = await (await request('/tech',200,first)).text();
assert.ok(tech.includes('Renamed') && tech.includes(id) && tech.includes('CS101'));
assert.ok(tech.includes('<dialog') && tech.includes('confirm-delete'));
await request('/update/'+id,400,first,{credit:'-1'});
await request('/delete/'+id,404,second);
await request('/Description/'+id, 200, first);
await request('/update/'+id, 302, first, {...data, Type:'NonTech'});
assert.ok((await (await request('/nontech',200,first)).text()).includes(id));
await request('/delete/'+id, 200, first);
assert.ok((await list(first)).includes(id));
const removed = await request('/delete/'+id, 302, first, {returnTo:'/nontech'});
assert.equal(removed.headers.get('location'), '/nontech');
assert.ok(!(await list(first)).includes(id));
console.log('Course Helper checks passed');
