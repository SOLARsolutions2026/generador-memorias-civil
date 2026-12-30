// Service worker mínimo: permite instalar la app y guarda los archivos propios.
// Los datos siempre se piden en vivo a Supabase.
const CACHE = 'memorias-v216';
const ARCHIVOS = ['./', 'index.html', 'app.css', 'app.js', 'config.js', 'calc/anexoA.js', 'anexoA-ui.js', 'calc/anexoB.js', 'anexoB-ui.js', 'calc/combos.js', 'combos-ui.js', 'calc/anexoC.js', 'anexoC-ui.js', 'data/perfiles.js', 'calc/anexoD.js', 'calc/flechas.js', 'anexoD-ui.js', 'calc/concreto.js', 'calc/vigasC.js', 'calc/columnasC.js', 'calc/entrepisosC.js', 'calc/sugerencias.js', 'anexoDc-ui.js', 'calc/anexoE.js', 'anexoE-ui.js', 'conexiones/calc.js', 'conexiones/ui-con.js', 'anexoEx-ui.js', 'conexiones/cx-e.css', 'memoria-ui.js', 'calc/carta.js', 'documentos-ui.js', 'ejes-ui.js', 'respaldo-ui.js', 'biblioteca-ui.js', 'variantes-ui.js', 'calc/correas.js', 'revision-ui.js', 'data/detallesPaneles.js', 'paneles-ui.js', 'concreto-ui.js', 'vigasC-ui.js', 'columnasC-ui.js', 'amarreC-ui.js', 'entrepisosC-ui.js', 'printDc-ui.js', 'calc/despiece.js', 'despiece-ui.js', 'calc/nudosC.js', 'nudosC-ui.js', 'memoriaCon-ui.js', 'img/ref-incision.jpg', 'img/ref-conjunta.jpg', 'img/ref-grano.jpg', 'img/irr-1P.jpg', 'img/irr-2P.jpg', 'img/irr-3P.jpg', 'img/irr-4P.jpg', 'img/irr-5P.jpg', 'img/irr-1A.jpg', 'img/irr-2A.jpg', 'img/irr-3A.jpg', 'img/irr-4A.jpg', 'img/irr-5A.jpg', 'vendor/fflate.min.js', 'vendor/supabase.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/logo-pe.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Red primero (para recibir mejoras), caché si no hay conexión
  // cache:'no-cache' obliga a preguntar al servidor si hay versión nueva (GitHub guarda copias 10 min)
  e.respondWith(fetch(e.request, { cache:'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
