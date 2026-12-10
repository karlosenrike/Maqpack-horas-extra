const CACHE_NAME = 'maqpack-horas-extras-v2';

// Solo recursos estáticos locales (nunca la API de Google Apps Script)
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png'
];

// 1. Instalación: guarda los archivos base y toma el control sin esperar
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
});

// 2. Activación: borra automáticamente cualquier caché de versiones anteriores
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// 3. Interceptación de peticiones
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Ignorar métodos que no sean GET (ej. POST hacia Google Sheets)
  if (req.method !== 'GET') return;

  // NUNCA cachear respuestas de Google Apps Script ni de Google APIs
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // Para la navegación / HTML principal: NETWORK FIRST (siempre intenta bajar lo último)
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((networkRes) => {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return networkRes;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Para íconos, manifest o CDNs externos: STALE-WHILE-REVALIDATE
  // Responde rápido desde caché y actualiza en segundo plano para la próxima vez
  event.respondWith(
    caches.match(req).then((cachedRes) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => cachedRes);

      return cachedRes || fetchPromise;
    })
  );
});