/* Menyimpan aplikasi di perangkat supaya jalan tanpa internet.
   Naikkan VERSI setiap kali ada file yang berubah. */
const VERSI = 'koreksi-ljk-3';
const FILE = ['./', 'index.html', 'app.css', 'omr.js', 'xlsx.js', 'app.js', 'manifest.webmanifest', 'ikon-192.png', 'ikon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSI).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('koreksi-ljk-') && n !== VERSI).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSI).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
