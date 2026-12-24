// Service worker : appli disponible hors connexion, et fichiers servis à l'adresse _blob/<id>
const SHELL = "carnet-shell-v100", FILES = "carnet-fichiers-v1";
const ASSETS = ["./", "./index.html", "./backend.js", "./archer.js", "./config.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
let auth = null;
self.addEventListener("install", (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("carnet-") && ![SHELL, FILES].includes(k)) /* ne touche pas aux copies de la copie d'essai (même site) */.map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", (e) => { if (e.data?.type === "auth") auth = e.data; });
async function askAuth() {
  const cs = await self.clients.matchAll(); cs.forEach((c) => c.postMessage({ type: "need-auth" }));
  for (let i = 0; i < 20 && !auth; i++) await new Promise((r) => setTimeout(r, 100));
}
async function blob(req, id) {
  const cache = await caches.open(FILES), hit = await cache.match(id);
  if (hit) return hit;
  if (!auth) await askAuth();
  if (!auth) return new Response("Fichier indisponible hors connexion", { status: 503 });
  let r = await fetch(`${auth.url}/storage/v1/object/authenticated/fichiers/${auth.uid}/${id}`, { headers: { Authorization: "Bearer " + auth.token, apikey: auth.key } });
  // V.1.10.142 : sinon dans le dossier de Dumoulin Archery (images des thèmes réglés dans l'ADMIN)
  if (!r.ok && auth.admin && auth.admin !== auth.uid) r = await fetch(`${auth.url}/storage/v1/object/authenticated/fichiers/${auth.admin}/${id}`, { headers: { Authorization: "Bearer " + auth.token, apikey: auth.key } });
  if (r.ok) cache.put(id, r.clone());
  return r;
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  const m = u.pathname.match(/\/_blob\/([0-9a-f]{32})$/);
  if (m && u.origin === location.origin) { e.respondWith(blob(e.request, m[1])); return; }
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin) {
    // l'appli d'abord depuis le réseau (pour les mises à jour), sinon depuis la copie locale
    // si le réseau ne répond pas en 4 secondes (Wi-Fi sans internet, réseau faible), on ouvre la copie locale
    const local = () => caches.match(e.request).then((r) => r || caches.match("./index.html"));
    e.respondWith(new Promise((resolve) => {
      let done = false; const end = (r) => { if (!done && r) { done = true; resolve(r); } };
      const t = setTimeout(() => local().then(end), 4000);
      fetch(e.request, { cache: "no-store" }).then((r) => { clearTimeout(t); if (r.ok) { const c = r.clone(); caches.open(SHELL).then((x) => x.put(e.request, c)); } end(r); })
        .catch(() => { clearTimeout(t); local().then((r) => end(r || Response.error())); });
    }));
  } else if (/cdnjs|jsdelivr|fonts\.(googleapis|gstatic)/.test(u.host)) {
    // V.1.10.101 : une ancienne copie sans contrôle (« opaque ») ne sert pas à un outil chargé avec empreinte
    e.respondWith(caches.match(e.request).then((hit) => (hit && !(hit.type === "opaque" && e.request.mode === "cors") ? hit : null) || fetch(e.request).then((r) => { if (r.ok || r.type === "opaque") caches.open(SHELL).then((c) => c.put(e.request, r.clone())); return r; })));
  }
});
