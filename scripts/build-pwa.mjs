import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import path from 'node:path';

// Raster versions of the same simple vector house icon, for iOS and Android launchers.
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let i=0; i<8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type); const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}
function icon(size) {
  const segments = [[42,92,96,44],[96,44,150,92],[150,92,150,149],[150,149,144,155],[144,155,113,155],[113,155,113,112],[113,112,79,112],[79,112,79,155],[79,155,48,155],[48,155,42,149],[42,149,42,92]];
  const distance = (x,y,[ax,ay,bx,by]) => {
    const t = Math.max(0, Math.min(1, ((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)));
    return Math.hypot(x-ax-t*(bx-ax), y-ay-t*(by-ay));
  };
  const rows = Buffer.alloc((size*4+1)*size);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const d = Math.min(...segments.map(s => distance((x+.5)*192/size,(y+.5)*192/size,s)));
    const coverage = Math.max(0,Math.min(1,(5-d)*size/192+.5));
    const offset = y*(size*4+1)+1+x*4;
    [29,83,46].forEach((c,i) => rows[offset+i]=Math.round(c+(255-c)*coverage)); rows[offset+3]=255;
  }
  const ihdr=Buffer.alloc(13); ihdr.writeUInt32BE(size,0); ihdr.writeUInt32BE(size,4); ihdr[8]=8; ihdr[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
for (const size of [180,192,512]) await writeFile(`dist/${size===180?'apple-touch-icon':`icon-${size}`}.png`,icon(size));
async function files(dir, root = dir) {
  const output=[];
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    const full=path.join(dir,entry.name);
    if(entry.isDirectory()) output.push(...await files(full,root));
    else output.push(path.relative(root,full).replaceAll('\\','/'));
  }
  return output;
}
// Runtime connection settings are public but must be refreshed, never frozen in the offline cache.
const assets=(await files('dist')).filter(file => !['sw.js','config.json'].includes(file));
const hash=createHash('sha256'); for(const file of assets) hash.update(await readFile(`dist/${file}`));
await writeFile('dist/sw.js', `const PREFIX='a-casa-'+self.registration.scope;
const CACHE=PREFIX+'${hash.digest('hex').slice(0,16)}';
const ASSETS=${JSON.stringify(assets)}.map(path=>new URL(path,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match(new URL('index.html',self.registration.scope).href)));
 // Only immutable same-origin precached assets: ignore the development server's Vary: Origin.
 else if(ASSETS.includes(event.request.url))event.respondWith(caches.match(event.request,{ignoreVary:true}).then(cached=>cached||fetch(event.request)));
});
self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('A casa',{
 body:'Il calendario è stato modificato',icon:new URL('icon-192.png',self.registration.scope).href,
 badge:new URL('icon-192.png',self.registration.scope).href,tag:'a-casa-calendar',
 data:{url:self.registration.scope}
}).then(()=>self.clients.matchAll({type:'window'})).then(clients=>clients.forEach(client=>client.postMessage({type:'calendar-changed'})))));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{
  const client=clients.find(client=>client.url.startsWith(self.registration.scope));
  if(client){client.postMessage({type:'open-notifications'});return client.focus();}
  return self.clients.openWindow(new URL('?notifiche=1',self.registration.scope).href);
 }));
});
`);
console.log(`PWA: ${assets.length} file precached; API responses are never cached.`);
