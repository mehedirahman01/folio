/* Takes over from the worker of Folio 1.10 and before, which would keep showing the old Folio. A window that is still open goes on working from
   what is stored, so nobody loses unsaved work; the next time Folio is opened, moved.js cleans up. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.destination!=='document'&&!/\/moved\.(js|css)$/.test(e.request.url))e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request)))});
