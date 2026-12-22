const CACHE_NAME = 'sv-record-v36';
const ASSETS = [
    './',
    './index.html',
    './app.js',
    './sw.js',
    './manifest.json',
    './icon.svg'
];

const CDN_ORIGINS = new Set([
    'https://cdn.tailwindcss.com',
    'https://cdn.jsdelivr.net'
]);

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(ASSETS))
    );

    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => {
                return Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
                        .map((key) => caches.delete(key))
                );
            })
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') {
        return;
    }

    if (event.request.url.includes('supabase.co')) {
        return;
    }

    const url = new URL(event.request.url);

    if (CDN_ORIGINS.has(url.origin)) {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME)
                            .then((cache) => cache.put(event.request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    if (url.origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        fetch(event.request, { cache: 'no-cache' })
            .then((response) => {
                if (response.ok) {
                    const clone = response.clone();

                    caches.open(CACHE_NAME)
                        .then((cache) => cache.put(url.pathname, clone));
                }

                return response;
            })
            .catch(() => {
                return caches.match(url.pathname)
                    || caches.match(event.request, { ignoreSearch: true })
                    || caches.match('./index.html');
            })
    );
});
