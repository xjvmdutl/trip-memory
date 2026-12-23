import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const indexPath = path.join(distDir, 'index.html');
const iconSrc = path.resolve('assets/icon.png');
const iconDest = path.join(distDir, 'icon-512.png');

if (!fs.existsSync(indexPath)) {
  console.error('dist/index.html not found. Run expo export --platform web first.');
  process.exit(1);
}

if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, iconDest);
}

// Collect all exported static JS/CSS/font assets under dist/_expo for offline precaching
function listFilesRecursive(dir, baseDir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(full, baseDir));
    } else {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      files.push(`./${rel}`);
    }
  }
  return files;
}

const expoAssets = listFilesRecursive(path.join(distDir, '_expo'), distDir);
const precacheList = Array.from(
  new Set([
    './',
    './index.html',
    './manifest.json',
    './favicon.ico',
    './icon-512.png',
    ...expoAssets,
  ])
);

const cacheVersion = `tripmemory-${Date.now()}`;

const swSource = `const CACHE_NAME = '${cacheVersion}';
const PRECACHE_URLS = ${JSON.stringify(precacheList, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('tripmemory-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept cross-origin AI provider requests
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first so updates arrive automatically, cache fallback offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Static assets: cache-first with background refresh
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
`;

fs.writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf8');

const manifest = {
  name: 'TripMemory — BYOK AI Travel Companion',
  short_name: 'TripMemory',
  description:
    'Open-source BYOK/BYOA AI Travel Companion App — Prep deals, daily itinerary, live expenses & packing, and post-trip settlement & photo archive.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#000000',
  theme_color: '#000000',
  icons: [
    {
      src: './icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable',
    },
  ],
};

fs.writeFileSync(
  path.join(distDir, 'manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);

let html = fs.readFileSync(indexPath, 'utf8').replace('<html lang="en">', '<html lang="ko">');

// Rewrite root-relative paths to relative paths so GitHub Pages /<repo>/ works cleanly
html = html.replace(/src="\/_expo\//g, 'src="./_expo/');
html = html.replace(/href="\/favicon\.ico"/g, 'href="./favicon.ico"');

// Enable edge-to-edge notch safe areas on iOS standalone PWA
html = html.replace(
  'shrink-to-fit=no"',
  'shrink-to-fit=no, viewport-fit=cover"'
);

// Inject full-bleed dark background + iOS/Android PWA standalone tags
const pwaHeadTags = `
  <style id="mm-dark-shell">
    html, body, #root {
      background-color: #000000 !important;
      color: #F5F5F5;
    }
    body {
      word-break: keep-all;
      overflow-wrap: anywhere;
      padding-top: env(safe-area-inset-top);
      padding-bottom: env(safe-area-inset-bottom);
      box-sizing: border-box;
    }
  </style>
  <link rel="manifest" href="./manifest.json" />
  <link rel="apple-touch-icon" href="./icon-512.png" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="TripMemory" />
  <meta name="mobile-web-app-capable" content="yes" />
</head>`;

if (!html.includes('rel="manifest"')) {
  html = html.replace('</head>', pwaHeadTags);
}

// Register Service Worker for offline underground-gym usage
const swScript = `
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  </script>
</body>`;

if (!html.includes("serviceWorker.register('./sw.js')")) {
  html = html.replace('</body>', swScript);
}

fs.writeFileSync(indexPath, html, 'utf8');
fs.copyFileSync(indexPath, path.join(distDir, '404.html'));
console.log(
  `PWA manifest, dark safe-area shell, and offline Service Worker (${precacheList.length} assets) prepared in dist/`
);
