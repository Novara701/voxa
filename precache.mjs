import { readdirSync, writeFileSync } from 'node:fs'
const assets = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => f.parentPath.slice(4) + '/' + f.name)
writeFileSync(
  'dist/sw.js',
  `
const version='voxa-shell-${Date.now()}',assets=${JSON.stringify(assets)}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 // Never report a complete install if a runtime or worklet failed to download.
 await cache.addAll(assets.map(path=>new Request(path,{cache:'reload'})))
 const index=await cache.match('/index.html')
 if(!index||!(await index.clone().text()).includes('id="root"'))throw Error('Missing application shell')
 // Some static hosts redirect index.html to /. A redirected response can't
 // satisfy an offline top-level navigation with redirect mode manual.
 if(index.redirected)await cache.put('/index.html',new Response(await index.arrayBuffer(),{headers:index.headers}))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim()
 for(const key of await caches.keys()){
  if((/^voxa-[0-9]+$/.test(key)||key.startsWith('voxa-shell-'))&&key!==version)await caches.delete(key)
 }
})()))
self.addEventListener('message',event=>{
 if(event.data!=='check-shell')return
 event.waitUntil((async()=>{
  const cache=await caches.open(version)
  const keys=new Set((await cache.keys()).map(k=>new URL(k.url).pathname))
  const missing=assets.filter(p=>!keys.has(p))
  event.ports[0]?.postMessage({ready:missing.length===0,missing})
 })())
})
self.addEventListener('fetch',event=>{
 const request=event.request,u=new URL(request.url)
 if(u.origin!==self.location.origin||request.method!=='GET')return
 const path=request.mode==='navigate'&&u.pathname==='/'?'/index.html':u.pathname
 if(!assets.includes(path))return
 event.respondWith((async()=>{
   const cache=await caches.open(version)
   const saved=await cache.match(path)
   if(saved)return saved
   const fresh=await fetch(path)
   if(fresh.ok&&!fresh.redirected)await cache.put(path,fresh.clone())
   return fresh
 })())
})
`,
)
