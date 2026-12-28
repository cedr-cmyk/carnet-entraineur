// Carnet d'entraînement — version installée
// Remplace les services fournis par Claude (données, fichiers, téléchargements, compte) par Supabase,
// avec une copie locale pour travailler hors connexion : les modifications partent dès que le réseau revient.
(() => {
  const CFG = window.CARNET_CONFIG || {};
  window.CARNET_STANDALONE = true;
  window.CARNET_BLOB_BASE = "_blob/";
  // V.1.10.145 : l'appli ADMIN demande la connexion à chaque ouverture (gardée seulement dans l'onglet, le temps qu'il reste ouvert)
  if (window.CARNET_ADMIN_APP) try { localStorage.removeItem("carnet-admin-auth"); } catch (e) { /* mémoire bloquée : rien à effacer */ }
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, ...(window.CARNET_ADMIN_APP ? { storageKey: "carnet-admin-auth", storage: sessionStorage } : {}) } } /* l'appli ADMIN a sa propre connexion */);
  // V.1.10.82 : accès support (script 37) — l'administrateur ouvre, dans un onglet à part, le carnet d'un entraîneur qui l'a autorisé
  // (lecture seule) ; adresse ?support=<id de l'entraîneur>. Mémoire locale séparée, pour ne jamais mélanger avec son propre carnet.
  const SUP = (() => { try { const m = location.search.match(/[?&]support=([0-9a-f-]{36})/); if (m) { sessionStorage.setItem("carnet-support", m[1]); history.replaceState(null, "", location.pathname + location.hash); } return sessionStorage.getItem("carnet-support"); } catch (e) { return null; } })();
  const LSK = (k) => (window.CARNET_ADMIN_APP ? "carnet-admin:" : "") + (SUP ? "carnet:sup:" + SUP + ":" : "carnet:") + k;
  const ls = { get(k, d) { try { const v = localStorage.getItem(LSK(k)); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(LSK(k), JSON.stringify(v)); } catch (e) { console.warn("stockage local plein", e); } } };
  const rid = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  const hex32 = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const clone = (o) => JSON.parse(JSON.stringify(o ?? null));
  const merge = (a, b) => { const o = { ...(a || {}) }; Object.entries(b || {}).forEach(([k, v]) => { o[k] = v && typeof v === "object" && !Array.isArray(v) && o[k] && typeof o[k] === "object" && !Array.isArray(o[k]) ? merge(o[k], v) : v; }); return o; };

  // ---------- Hors connexion (V.1.7.1) ----------
  // Une réponse du serveur qui ne vient pas = pas de réseau : l'appli démarre quand même sur la copie gardée sur l'appareil.
  const withTimeout = (p, ms = 6000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("pas de réseau"), { code: "timeout" })), ms))]);
  const netErr = (e) => !navigator.onLine || e?.code === "timeout" || /fetch|network|réseau|load failed/i.test(e?.message || "");
  let bandeau = null;
  async function horsLigne(on, qui = "coach") {
    await domReady();
    if (!on) { if (bandeau) { bandeau._pt?.remove(); bandeau.remove(); bandeau = null; } return; }
    if (!bandeau) {
      bandeau = document.createElement("div"); bandeau.id = "hors-ligne"; bandeau.setAttribute("role", "status");
      bandeau.style.cssText = "position:relative;z-index:4;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px 14px;background:#78350F;color:#fff;font:600 .9rem/1.3 system-ui,sans-serif;text-align:center";
      document.body.prepend(bandeau);
      // le bandeau défile avec la page (il ne cache plus le bouton retour ni la cible) ; ce petit repère reste visible en bas à gauche, sans bloquer le doigt
      const pt = document.createElement("div"); pt.id = "hors-ligne-pt"; pt.textContent = "📴"; pt.title = "Hors connexion";
      pt.style.cssText = "position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom, 0px));z-index:4;pointer-events:none;padding:4px 8px;border-radius:999px;background:#78350F;color:#fff;font:600 .85rem system-ui,sans-serif;opacity:.85";
      document.body.append(pt); bandeau._pt = pt;
    }
    bandeau.style.background = qui === "maintenance" ? "#1E3A8A" : "#78350F"; if (bandeau._pt) bandeau._pt.style.background = bandeau.style.background;
    if (qui === "maintenance") { bandeau.innerHTML = `<span>🛠 Mise à jour du carnet en cours : en attendant, tu es hors ligne. Tu vois tes dernières données, et ce que tu notes est gardé sur ce téléphone : ça partira tout seul à la fin de la mise à jour.</span>`; return; }
    bandeau.innerHTML = `<span>📴 Hors connexion : ${qui === "archer" ? "tu vois tes dernières données gardées sur ce téléphone. Ce que tu notes est gardé ici et partira dès que le réseau revient." : "tu travailles sur la copie gardée sur cet appareil. Tes modifications partiront dès que le réseau revient."}</span>${qui === "archer" ? `<button type="button" style="font:inherit;padding:4px 12px;border-radius:999px;border:1px solid #fff;background:transparent;color:#fff">Réessayer</button>` : ""}`;
    bandeau.querySelector("button")?.addEventListener("click", () => location.reload());
  }
  async function besoinReseau(msg) {
    await domReady();
    document.body.innerHTML = `<div style="max-width:420px;margin:40px auto;padding:20px;font:1rem/1.5 system-ui,sans-serif;color:#E5E7EB;text-align:center"><p style="font-size:2rem;margin:0">📴</p><p>${msg}</p><button type="button" onclick="location.reload()" style="font:inherit;font-weight:700;padding:10px 20px;border-radius:999px;border:0;background:#F59E0B;color:#111">Réessayer</button></div>`;
    document.body.style.background = "#0B0F19";
    return new Promise(() => {});
  }

  // ---------- Écran de connexion ----------
  let session = null;
  // V.1.10 : encadrant ou animateur qui travaille dans le carnet d'un entraîneur (script 10) : { owner, nom, droits, entraineur }
  let enc = ls.get("enc", null);
  const ownerId = () => (enc ? enc.owner : session.user.id);
  const domReady = () => new Promise((r) => (document.body ? r() : document.addEventListener("DOMContentLoaded", r, { once: true })));

  // ---------- V.1.7.3 : Samsung Internet ----------
  // Installer l'appli depuis Samsung Internet déclenche souvent une fausse alerte de Google Play Protect et l'installation échoue :
  // on propose d'ouvrir la même page dans Chrome. Rien ne s'affiche une fois l'appli installée.
  (async () => {
    const samsung = /SamsungBrowser/i.test(navigator.userAgent), installee = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone;
    let vu = null; try { vu = localStorage.getItem("carnet:samsung-vu"); } catch (e) {}
    if (!samsung || installee || vu) return;
    await domReady();
    const url = location.host + location.pathname + location.search;
    const chrome = `intent://${url}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=com.android.chrome")};end`;
    const el = document.createElement("div"); el.id = "samsung-chrome"; el.setAttribute("role", "note");
    el.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:70;max-width:520px;margin:0 auto;padding:14px 16px;border-radius:18px;background:#0F172A;color:#F3F4F6;border:1px solid #F59E0B;box-shadow:0 12px 40px rgba(0,0,0,.5);font:15px/1.45 system-ui,sans-serif";
    el.innerHTML = `<b style="display:block;margin-bottom:4px">Pour installer l'appli, utilise Chrome</b>
      <span>Depuis Samsung Internet, l'installation est souvent bloquée par une fausse alerte de sécurité. Ouvre cette page dans Chrome, puis menu ⋮ › « Installer l'appli ». Tu peux aussi continuer ici sans installer.</span>
      <span style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><a href="${chrome}" style="flex:1;text-align:center;padding:10px 14px;border-radius:999px;background:#F59E0B;color:#0B0F19;font-weight:700;text-decoration:none">Ouvrir dans Chrome</a>
      <button type="button" style="padding:10px 14px;border-radius:999px;border:1px solid #475569;background:transparent;color:#F3F4F6;font:inherit">Plus tard</button></span>`;
    el.querySelector("button").onclick = () => { try { localStorage.setItem("carnet:samsung-vu", String(Date.now())); } catch (e) {} el.remove(); };
    document.body.appendChild(el);
  })();
  async function loginScreen(msg = "") {
    await domReady();
    return new Promise((resolve) => {
      const ADM = !!window.CARNET_ADMIN_APP, el = document.createElement("div"); el.id = "login";
      el.innerHTML = `<form class="sheet" style="position:fixed;inset:auto 0 0 0;margin:auto;top:0;height:fit-content;max-width:420px;border-radius:24px;z-index:50">
        <h3>${ADM ? "Carnet Dumoulin Archery ADMIN" : "Carnet d'entraînement"}</h3>
        <p class="notice">${ADM ? "Connecte-toi avec le compte de l'administrateur." : "Connecte-toi pour retrouver ton carnet sur cet appareil."}${msg ? "<br><b>" + msg + "</b>" : ""}</p>
        <label class="f">E-mail<input type="email" name="email" required autocomplete="username"></label>
        <label class="f">Mot de passe<input type="password" name="pw" required minlength="6" autocomplete="current-password"></label>
        <div class="acts">${ADM ? "" : `<button type="button" class="btn" id="lg-new">Créer mon compte</button>`}<button class="btn primary">Se connecter</button></div>
        <span class="tirline" id="lg-msg"></span></form>`;
      document.body.appendChild(el);
      const f = el.querySelector("form"), m = el.querySelector("#lg-msg");
      const go = async (create) => {
        const email = f.email.value.trim(), password = f.pw.value; if (!email || password.length < 6) { m.textContent = "E-mail et mot de passe (6 caractères minimum)"; return; }
        m.textContent = "…";
        const r = create ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }) /* le lien de confirmation ramène sur le carnet */ : await sb.auth.signInWithPassword({ email, password });
        if (r.error) { m.textContent = r.error.message.includes("Invalid login") ? "E-mail ou mot de passe incorrect" : r.error.message; return; }
        if (!r.data.session) { m.textContent = "Compte créé : ouvre le lien reçu par e-mail pour le confirmer, puis reconnecte-toi ici."; return; }
        el.remove(); resolve(r.data.session);
      };
      f.addEventListener("submit", (e) => { e.preventDefault(); go(false); });
      if (!ADM) el.querySelector("#lg-new").onclick = () => go(true);
    });
  }
  async function ensureSession() {
    // ADMIN : sans connexion faite dans cet onglet, la copie gardée sur l'ordinateur ne suffit pas pour entrer
    const cached = window.CARNET_ADMIN_APP && !sessionStorage.getItem("carnet-admin-auth") ? null : ls.get("uid", null);
    let r = null;
    try { r = await withTimeout(sb.auth.getSession(), 4000); } catch (e) { if (cached) return { user: { id: cached }, offline: true }; }
    if (r?.data?.session) return r.data.session;
    // session gardée mais impossible à renouveler faute de réseau : on reste sur l'appareil
    if (cached && (!navigator.onLine || (r?.error && netErr(r.error)))) return { user: { id: cached }, offline: true };
    if (!navigator.onLine) return besoinReseau("Pas de réseau. La première connexion au carnet a besoin d'internet.");
    return loginScreen();
  }

  // ---------- Données : copie locale + synchronisation ----------
  const cache = ls.get("cache", {});            // { col: { id: data } }
  const pending = ls.get("pending", {});        // { "col|id": { op: "set"|"del", data } }
  const listeners = new Set();                  // { col, filter, fn, docId }
  let online = false;
  const persist = () => { ls.set("cache", cache); ls.set("pending", pending); };
  const snapOf = (col, filters) => {
    const rows = Object.entries(cache[col] || {}).filter(([, d]) => filters.every(([f, v]) => d?.[f] === v));
    return { docs: rows.map(([id, d]) => ({ id, data: () => clone(d), exists: true })), metadata: { fromCache: !online } };
  };
  const notify = (col) => listeners.forEach((l) => {
    if (l.col !== col) return;
    try { l.docId ? l.fn(docSnap(col, l.docId)) : l.fn(snapOf(col, l.filters)); } catch (e) { console.error(e); }
  });
  // V.1.10.155 : les réglages (« parametres ») tiennent dans une seule fiche. On n'envoie que ce qui a changé, ajouté à la fiche en ligne :
  // une copie ancienne ou vide de l'appareil ne peut plus effacer les thèmes ou les autres réglages.
  const objet = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const ecart = (a, b) => { const o = {}; Object.entries(b || {}).forEach(([k, v]) => { const x = a?.[k]; if (objet(v) && objet(x)) { const d = ecart(x, v); if (Object.keys(d).length) o[k] = d; } else if (JSON.stringify(x) !== JSON.stringify(v)) o[k] = v; }); return o; };
  let recu = false; // vrai quand les données en ligne sont arrivées au moins une fois depuis l'ouverture
  window.carnetRecu = () => recu;
  window.carnetProprio = () => (enc || session ? ownerId() : null); // V.1.10.161 : compte à qui appartient le carnet ouvert
  const docSnap = (col, id) => { const d = cache[col]?.[id]; return { id, exists: d !== undefined, data: () => (d === undefined ? undefined : clone(d)) }; };
  let flushing = null;
  async function flush() {
    if (flushing || !session || session.offline || enc?.support) return flushing;
    let refus = 0, bloque = false;
    flushing = (async () => {
      for (const key of Object.keys(pending)) {
        const [col, id] = key.split("|"), p = pending[key];
        if (p.part) {
          const l = await sb.from("docs").select("data").eq("owner", ownerId()).eq("col", col).eq("id", id);
          if (l.error) { online = false; bloque = true; console.warn("synchro en attente", l.error.message); break; }
          if (l.data?.[0]?.data) p.data = merge(l.data[0].data, p.part);
        }
        const r = p.op === "del" ? await sb.from("docs").delete().eq("owner", ownerId()).eq("col", col).eq("id", id) : await sb.from("docs").upsert({ owner: ownerId(), col, id, data: p.data, updated_at: new Date().toISOString() });
        // encadrant : modification refusée par Supabase (droit retiré entre-temps) → on l'abandonne au lieu de bloquer les suivantes
        if (r.error && enc && (r.error.code === "42501" || /row-level security/i.test(r.error.message || ""))) { delete pending[key]; refus++; continue; }
        if (r.error) { online = false; bloque = true; console.warn("synchro en attente", r.error.message); break; }
        if (pending[key] === p) { delete pending[key]; if (p.part) { cache[col] = cache[col] || {}; cache[col][id] = p.data; notify(col); } }
      }
      persist(); online = navigator.onLine;
      if (refus) { avertir("Une modification n'a pas été enregistrée : ton accès ne le permet plus."); pull().catch(() => {}); }
      // un changement fait pendant l'envoi part juste après, sans attendre le suivant
      if (!bloque && Object.keys(pending).length) setTimeout(() => flush().catch(() => {}), 50);
    })().finally(() => { flushing = null; });
    return flushing;
  }
  // Encadrant : mêmes règles que Supabase (script 10), vérifiées avant d'enregistrer sur l'appareil
  const avertir = (t) => { const el = document.querySelector("#toast"); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(avertir.h); avertir.h = setTimeout(() => (el.hidden = true), 3500); };
  function encPeut(col, id, data) {
    const d = enc?.droits || {}, cl = Array.isArray(d.clubs) ? d.clubs : [], s = d.seances || "non", a = d.archers || "non";
    const archerOk = (aid) => { const ar = cache.archers?.[aid]; return !!ar && (ar.clubIds || []).some((c) => cl.includes(c)); };
    if (!data) data = cache[col]?.[id] || {};
    if (col === "seances") return s === "noter" && cl.includes(data.clubId) && (!cache.seances?.[id] || cl.includes(cache.seances[id].clubId));
    if (col === "archers") return a === "modifier" && (data.clubIds || []).some((c) => cl.includes(c));
    if (col === "carnetEntrees" || col === "evaluations") return (a === "modifier" || s === "noter") && archerOk(data.archerId);
    if (col === "carnets" || col === "attributions") return a === "modifier" && archerOk(data.archerId);
    if (col === "concours") return d.concours === "gerer";
    return false;
  }
  function write(col, id, op, data, part) {
    if (enc && !encPeut(col, id, op === "del" ? null : data)) { avertir("Ton accès ne permet pas de modifier ceci."); return Promise.resolve(); }
    if (enc && col === "concours" && op !== "del" && data && !data.creePar && !cache.concours?.[id]) data = { ...data, creePar: session.user.id }; // concours créé par l'encadrant : il le garde visible
    cache[col] = cache[col] || {};
    if (op === "del") delete cache[col][id]; else cache[col][id] = data;
    const av = pending[col + "|" + id];
    pending[col + "|" + id] = part && !(av && !av.part) ? { op, data, part: av ? merge(av.part, part) : part } : { op, data }; persist(); notify(col);
    flush().catch(() => {}); // enregistré sur l'appareil tout de suite ; l'envoi au serveur suit quand il peut
    return Promise.resolve();
  }
  async function pull() {
    const all = []; let from = 0;
    for (;;) { let q = sb.from("docs").select("col,id,data"); if (enc?.support) q = q.eq("owner", enc.owner); const r = await q.range(from, from + 999); if (r.error) throw r.error; all.push(...r.data); if (r.data.length < 1000) break; from += 1000; }
    const fresh = {};
    all.forEach((row) => { (fresh[row.col] = fresh[row.col] || {})[row.id] = row.data; });
    Object.keys(pending).forEach((k) => { const [col, id] = k.split("|"), p = pending[k]; fresh[col] = fresh[col] || {}; if (p.op === "del") delete fresh[col][id]; else { if (p.part && fresh[col][id]) p.data = merge(fresh[col][id], p.part); fresh[col][id] = p.data; } });
    const cols = new Set([...Object.keys(cache), ...Object.keys(fresh)]);
    cols.forEach((c) => { cache[c] = fresh[c] || {}; });
    online = true; recu = true; persist(); cols.forEach(notify);
  }
  // retour sur l'appli après l'avoir laissée ouverte : on relit les réglages, au cas où ils ont changé sur un autre appareil
  let reluLe = Date.now();
  async function relireReglages() {
    if (document.visibilityState !== "visible" || !recu || !session || session.offline || !navigator.onLine || Date.now() - reluLe < 20000) return;
    reluLe = Date.now();
    const r = await sb.from("docs").select("id,data").eq("owner", ownerId()).eq("col", "parametres"); if (r.error || !r.data) return;
    let change = false; r.data.forEach((x) => { if (pending["parametres|" + x.id]) return; cache.parametres = cache.parametres || {}; if (JSON.stringify(cache.parametres[x.id]) !== JSON.stringify(x.data)) { cache.parametres[x.id] = x.data; change = true; } });
    if (change) { persist(); notify("parametres"); }
  }
  document.addEventListener("visibilitychange", () => { relireReglages().catch(() => {}); });
  window.addEventListener("focus", () => { relireReglages().catch(() => {}); });
  function realtime() {
    sb.channel("docs").on("postgres_changes", { event: "*", schema: "public", table: "docs" }, (ev) => {
      const row = ev.new && ev.new.col ? ev.new : ev.old; if (!row || !row.col) return;
      if (enc?.support && row.owner && row.owner !== enc.owner) return; // accès support : seulement le carnet consulté
      if (pending[row.col + "|" + row.id]) return; // une modification locale plus récente attend d'être envoyée
      cache[row.col] = cache[row.col] || {};
      if (ev.eventType === "DELETE") delete cache[row.col][row.id]; else cache[row.col][row.id] = ev.new.data;
      persist(); notify(row.col);
    }).subscribe();
  }
  let rtOn = false;
  const startRealtime = () => { if (!rtOn) { rtOn = true; realtime(); } };
  async function reconnect() {
    if (ls.get("coach", true) === false && !enc) return; // espace archer : bouton « Réessayer »
    try {
      if (!session || session.offline) { const r = await withTimeout(sb.auth.getSession(), 5000); if (!r?.data?.session) return; session = r.data.session; sb.auth.onAuthStateChange((_e, s) => { if (s) { session = s; tellSW(); } }); tellSW(); }
      await withTimeout(flush(), 10000); await withTimeout(pull(), 10000); startRealtime(); horsLigne(false);
    } catch (e) { console.warn("toujours hors connexion", e); }
  }
  window.addEventListener("online", () => { reconnect(); });
  window.addEventListener("offline", () => { online = false; });

  function collection(col, filters = []) {
    return {
      where(f, op, v) { return collection(col, [...filters, [f, v]]); },
      orderBy() { return this; },
      async get() { return snapOf(col, filters); },
      onSnapshot(next, err) { const l = { col, filters, fn: next }; listeners.add(l); setTimeout(() => next(snapOf(col, filters)), 0); return () => listeners.delete(l); },
      doc(id) {
        id = id || rid();
        return {
          id,
          async get() { return docSnap(col, id); },
          async set(data) { return write(col, id, "set", clone(data)); },
          async update(data) { data = clone(data); const av = cache[col]?.[id], part = col === "parametres" ? ecart(av, data) : null; if (part && !Object.keys(part).length) return; return write(col, id, "set", merge(av, data), part); },
          async delete() { return write(col, id, "del", null); },
          onSnapshot(next) { const l = { col, docId: id, fn: next }; listeners.add(l); setTimeout(() => next(docSnap(col, id)), 0); return () => listeners.delete(l); },
        };
      },
    };
  }
  const db = { collection, doc: (id) => collection("_")?.doc(id) };

  // ---------- Fichiers (Supabase Storage, dossier propre au compte) ----------
  const bucket = () => sb.storage.from("fichiers");
  const MAX_BYTES = 1024 * 1048576;
  const assets = {
    async upload(blob, opt = {}) {
      const id = hex32(), type = opt.type || blob.type || "application/octet-stream";
      const r = await bucket().upload(`${session.user.id}/${id}`, blob, { contentType: type, upsert: false });
      if (r.error) { const e = new Error(r.error.message); e.code = /size|large/i.test(r.error.message) ? "too_large" : "quota_or_state"; throw e; }
      return { id, url: "_blob/" + id, sizeBytes: blob.size, contentType: type };
    },
    async list() {
      const out = []; let offset = 0;
      for (;;) { const r = await bucket().list(ownerId(), { limit: 1000, offset }); if (r.error) throw r.error; out.push(...r.data); if (r.data.length < 1000) break; offset += 1000; }
      const items = out.filter((x) => x.id).map((x) => ({ id: x.name, url: "_blob/" + x.name, contentType: x.metadata?.mimetype || "", sizeBytes: x.metadata?.size || 0, createdAt: x.created_at }));
      return { assets: items, usage: { files: items.length, bytes: items.reduce((n, x) => n + x.sizeBytes, 0), maxFiles: 5000, maxBytes: MAX_BYTES } };
    },
    async delete(id) { const r = await bucket().remove([`${session.user.id}/${id}`]); if (r.error) throw r.error; return { deleted: true }; },
  };
  // Le service worker sert les fichiers à l'adresse _blob/<id> : on lui transmet la clé de session
  let filesOwner = null; // dossier des fichiers : celui de l'entraîneur (pour un archer, celui de son entraîneur)
  let adminUid = ls.get("adminUid", null); // V.1.10.142 : dossier de Dumoulin Archery (images des thèmes), lu en second
  function tellSW() {
    if (!navigator.serviceWorker?.controller || !session || session.offline) { setTimeout(() => window.carnetFichiersSansSW?.(), 0); return; }
    navigator.serviceWorker.controller.postMessage({ type: "auth", url: CFG.supabaseUrl, key: CFG.supabaseAnonKey, token: session.access_token, uid: filesOwner || session.user.id, admin: adminUid });
  }
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "need-auth") tellSW(); });

  // V.1.10.102 : sans service worker (navigateur qui le bloque, navigation privée…), les fichiers _blob/<id>
  // sont lus directement dans Supabase, avec la connexion de la personne (mêmes droits que d'habitude)
  const sansSW = () => !navigator.serviceWorker?.controller && !!session && !session.offline;
  const idBlob = (u) => (String(u || "").match(/_blob\/([0-9a-f]{32})(?=$|[?#"')])/) || [])[1];
  const fichiersDirects = new Map();
  function fichierDirect(id) {
    if (!fichiersDirects.has(id)) fichiersDirects.set(id, bucket().download(`${filesOwner || session.user.id}/${id}`).then((r) => (r.error && adminUid && adminUid !== (filesOwner || session.user.id) ? bucket().download(`${adminUid}/${id}`) : r)).then((r) => {
      if (r.error) throw r.error;
      return URL.createObjectURL(r.data);
    }).catch((e) => { fichiersDirects.delete(id); throw e; }));
    return fichiersDirects.get(id);
  }
  const fetchReseau = window.fetch.bind(window);
  window.fetch = (req, init) => {
    const id = sansSW() && idBlob(typeof req === "string" ? req : req?.url);
    return id ? fichierDirect(id).then((u) => fetchReseau(u, init)) : fetchReseau(req, init);
  };
  function fichiersSansSW(racine) {
    if (!sansSW() || !racine?.querySelectorAll) return;
    const els = racine.matches?.("[src],[href],[style]") ? [racine, ...racine.querySelectorAll("[src],[href],[style]")] : racine.querySelectorAll("[src],[href],[style]");
    els.forEach((el) => {
      ["src", "href"].forEach((at) => { const id = idBlob(el.getAttribute(at)); if (id) fichierDirect(id).then((u) => el.setAttribute(at, u)).catch(() => el.dispatchEvent(new Event("error"))); });
      const id = idBlob(el.getAttribute("style")); if (id) fichierDirect(id).then((u) => { el.style.backgroundImage = `url("${u}")`; }).catch(() => {});
    });
  }
  new MutationObserver((ms) => { if (sansSW()) ms.forEach((m) => (m.type === "attributes" ? fichiersSansSW(m.target) : m.addedNodes.forEach(fichiersSansSW))); })
    .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "href", "style"] });
  window.carnetFichiersSansSW = () => fichiersSansSW(document.body);

  // ---------- Fiches Canva (V.1.9) : la fonction Supabase « canva » exporte les PDF et met à jour les documents ----------
  window.CARNET_CANVA = async (action, body = {}) => {
    if (!navigator.onLine || !session || session.offline) { const e = new Error("Il faut le réseau pour parler à Canva."); e.code = "reseau"; throw e; }
    const s = (await sb.auth.getSession()).data?.session || session;
    let r;
    try {
      r = await fetch(CFG.supabaseUrl + "/functions/v1/canva", { method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ action, ...body }) });
    } catch (e) { const er = new Error("Canva ne répond pas : vérifie le réseau, ou que la fonction « canva » est bien installée dans Supabase."); er.code = "reseau"; throw er; }
    const d = await r.json().catch(() => ({}));
    if (r.status === 404 && !d.erreur) { const e = new Error("La fonction « canva » n'est pas encore installée dans Supabase."); e.code = "absente"; throw e; }
    if (!r.ok || d.erreur) { const e = new Error(d.message || "Erreur " + r.status); e.code = d.erreur || "erreur"; throw e; }
    if (["ajouter", "sync"].includes(action)) await pull().catch(() => {}); // les documents mis à jour par le serveur
    return d;
  };

  // ---------- Boîte GMX dans l'appli ADMIN (V.1.10.137) : la fonction Supabase « mails » lit les messages, réservée à l'administrateur ----------
  if (window.CARNET_ADMIN_APP) window.carnetMails = async (action, body = {}) => {
    const echec = (code, message) => Object.assign(new Error(message), { code });
    if (!navigator.onLine || !session || session.offline) throw echec("reseau", "Il faut le réseau pour tes mails.");
    const s = (await sb.auth.getSession()).data?.session || session;
    let r;
    try { r = await fetch(CFG.supabaseUrl + "/functions/v1/mails", { method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ action, ...body }) }); }
    catch (e) { throw echec("reseau", "La messagerie ne répond pas : vérifie le réseau."); }
    if (r.ok && action === "piece") return r.blob();
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw echec(d.code || "erreur", d.message || "Erreur " + r.status);
    return d;
  };

  // ---------- Accès des encadrants (V.1.10, script 10) : gérés par l'entraîneur ----------
  window.carnetEncadrants = {
    async lister() { const r = await sb.from("encadrants").select("email,nom,droits,actif,uid,vu_le,created_at").eq("owner", session.user.id).order("nom"); if (r.error) throw r.error; return r.data; },
    async enregistrer(e, ancien) {
      const email = String(e.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Adresse e-mail invalide");
      if (ancien && ancien !== email) { const d = await sb.from("encadrants").delete().eq("owner", session.user.id).eq("email", ancien); if (d.error) throw d.error; }
      const row = { owner: session.user.id, email, nom: String(e.nom || "").trim(), droits: e.droits || {}, actif: e.actif !== false };
      const r = ancien === email ? await sb.from("encadrants").update(row).eq("owner", session.user.id).eq("email", email) : await sb.from("encadrants").insert(row);
      if (r.error) throw new Error(/duplicate|23505/.test(r.error.message + r.error.code) ? "Cette adresse a déjà un accès" : r.error.message);
    },
    async supprimer(email) { const r = await sb.from("encadrants").delete().eq("owner", session.user.id).eq("email", email); if (r.error) throw r.error; },
  };

  // ---------- Téléchargements ----------
  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: filename.endsWith(".json") ? "application/json" : "application/octet-stream" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    },
  };
  const user = { can: async () => true, isOwner: () => true, canEdit: () => true };

  // ---------- Accès des archers (côté entraîneur) ----------
  const rpc = async (fn, args) => { const r = await sb.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; };
  // Mode maintenance (V.1.7.7) : l'entraîneur met l'appli en pause pendant une mise à jour (script maintenance.sql)
  // V.1.10 (script 23) : modifier une animation par morceaux, sans écraser ce que les QR codes viennent d'enregistrer
  window.carnetAnimMaj = (id, ops) => rpc("anim_coach_maj", { p_id: id, p_ops: ops });
  // V.1.10 (script 24) : comptes créés sur le carnet, pour prévenir l'entraîneur sur son accueil
  window.carnetComptes = () => rpc("comptes_recents");
  // V.1.10.80 : scores de concours envoyés par les archers, à valider (script 35)
  window.carnetScores = { attente: () => rpc("scores_proposes_attente"), traiter: (cid, aid, statut) => rpc("score_propose_traiter", { p_concours: cid, p_archer: aid, p_statut: statut }) };
  // V.1.10.79 : Noisette de Platine, noisettes et boutique (script 34) — administration réservée au propriétaire du carnet
  window.carnetNoisettes = {
    etat: () => rpc("nz_admin_etat"),
    badge: (archerId, actif, motif) => rpc("nz_admin_badge", { p_archer: archerId, p_actif: !!actif, p_motif: motif || "" }),
    mouvement: (archerId, montant, motif) => rpc("nz_admin_mouvement", { p_archer: archerId, p_montant: montant, p_motif: motif }),
    reglages: (p) => rpc("nz_admin_reglages", { p }),
    categorie: (id, nom, ordre, suppr) => rpc("nz_admin_categorie", { p_id: id ?? null, p_nom: nom || "", p_ordre: ordre ?? 0, p_suppr: !!suppr }),
    article: (id, p) => rpc("nz_admin_article", { p_id: id ?? null, p }),
    annuler: (acqId, motif, rembourser) => rpc("nz_admin_annuler", { p_acq: acqId, p_motif: motif || "", p_rembourser: !!rembourser }),
    // V.1.10.169 (script 60) : gains et campagne du bénévolat
    gains: () => rpc("nz_admin_gains"),
    gainsMode: (mode) => rpc("nz_admin_gains_mode", { p_mode: mode }),
    sauvegarde: () => rpc("nz_admin_sauvegarde"), // script 63
    restaurer: (p) => rpc("nz_admin_restaurer", { p }),
    gainsEntraineurs: (v) => rpc("nz_admin_gains_entraineurs", { p_visible: !!v }),
    campagne: (id, p, suppr) => rpc("nz_admin_campagne", { p_id: id ?? null, p: p || {}, p_suppr: !!suppr }),
    proposition: (id, statut, montant) => rpc("nz_admin_proposition", { p_id: id, p_statut: statut, p_montant: montant ?? null }),
    remise: (id) => rpc("nz_admin_remise", { p_campagne: id }),
  };
  // V.1.10.169 (script 60) : gains des archers, côté entraîneur (aussi pour un entraîneur de club)
  window.carnetGains = {
    etat: () => rpc("nz_coach_etat"),
    concours: (id) => rpc("nz_coach_concours", { p_concours: id }),
    seance: (id, archer, motif, donner) => rpc("nz_coach_seance", { p_seance: id, p_archer: archer, p_motif: motif || "", p_donner: !!donner }),
    proposer: (camp, club, archer, raison) => rpc("nz_coach_proposer", { p_campagne: camp, p_club: club, p_archer: archer, p_raison: raison }),
    retirer: (id) => rpc("nz_coach_retirer", { p_id: id }),
  };
  // envoie tout de suite les modifications en attente (avant de demander quelque chose au serveur qui les lit)
  window.carnetEnvoyer = () => withTimeout(flush(), 10000);
  // V.1.10.99 : saisons ouvertes par l'administrateur pour tous les carnets (script 44)
  window.carnetSaisons = { liste: () => rpc("saisons_liste"), ouvrir: (lib) => rpc("admin_saison_ouvrir", { p_lib: lib }), fermer: (lib) => rpc("admin_saison_fermer", { p_lib: lib }) };
  window.carnetInfosAdmin = { entraineur: () => rpc("entraineur_infos_admin") }; // V.1.10.113 (script 46)
  // V.1.10.141 (script 49) : appli ADMIN — archers et clubs qui ont l'appli dans tous les carnets ; thèmes réglés par l'administrateur
  window.carnetAdminAppli = { archers: () => rpc("admin_archers"), clubs: () => rpc("admin_clubs"), archerMaj: (o, id, d) => rpc("admin_archer_maj", { p_owner: o, p_archer: id, p_data: d }), tels: () => rpc("admin_tels") };
  window.carnetMerci = { liste: () => rpc("merci_admin"), ecrire: (c, a, t, v) => rpc("merci_admin_maj", { p_carnet: c || null, p_archer: a, p_texte: t, p_affiche: !!v }) }; // V.1.10.178 (script 64)
  window.carnetFetesAdmin = () => rpc("fetes_admin");
  window.carnetAnimsClub = () => rpc("carnet_animations"); // V.1.10.153 (script 54) : bilan d'AG
  window.carnetMonUid = () => session?.user?.id || "";
  window.carnetMaintenance = { etat: () => rpc("etat_maintenance"), basculer: (on, qui, travail) => (on && (qui || travail) ? rpc("basculer_maintenance", { p_actif: true, p_qui: qui || "", p_travail: travail || "" }).catch(() => rpc("basculer_maintenance", { p_actif: !!on })) : rpc("basculer_maintenance", { p_actif: !!on })) }; // V.1.10.140 (script 48) : qui travaille dessus
  // V.1.10.82 : accès support (script 37) : l'administrateur demande, l'entraîneur accepte (lecture seule, durée limitée)
  // V.1.10.83 : documents partagés entre entraîneurs (script 38)
  window.carnetDocsEnt = {
    annuaire: () => rpc("entraineurs_annuaire"),
    recus: () => rpc("docs_entraineurs_recus"),
    fichier: async (owner, assetId) => { const r = await bucket().download(`${owner}/${assetId}`); if (r.error) throw new Error(r.error.message); return r.data; },
  };
  window.carnetSupport = {
    maDemande: () => rpc("support_ma_demande"),
    repondre: (id, accord, jours) => rpc("support_repondre", { p_id: id, p_accord: !!accord, p_jours: jours || 3 }),
    couper: () => rpc("support_couper"),
    demander: (owner, msg) => rpc("admin_support_demander", { p_owner: owner, p_message: msg || "" }),
    liste: () => rpc("admin_support_liste"),
    ouvrir: (owner) => window.open(location.pathname + "?support=" + owner, "_blank", "noopener"),
    quitter: () => { try { sessionStorage.removeItem("carnet-support"); } catch (e) {} location.href = location.pathname; },
  };
  // V.1.10.81 : espaces entraîneurs (script 36) — chaque entraîneur a son carnet ; l'administrateur les crée par code
  window.carnetAdmin = {
    role: () => rpc("mon_role"),
    liste: () => rpc("admin_entraineurs"),
    inviter: (nom, email) => rpc("admin_inviter_entraineur", { p_nom: nom, p_email: email || "" }),
    annuler: (code) => rpc("admin_annuler_invitation_entraineur", { p_code: code }),
    actif: (uid, on) => rpc("admin_entraineur_actif", { p_uid: uid, p_actif: !!on }),
    stockage: () => rpc("admin_stockage"), // V.1.10.84 (script 39)
    comptes: () => rpc("admin_comptes"), // V.1.10.87 (script 40)
    confirmer: (uid) => rpc("admin_compte_confirmer", { p_uid: uid }),
    supprimer: (uid) => rpc("admin_compte_supprimer", { p_uid: uid }),
    codeCreer: (owner, archer) => rpc("admin_code_creer", { p_owner: owner, p_archer: archer }), // V.1.10.88 (script 41)
    codeSupprimer: (code) => rpc("admin_code_supprimer", { p_code: code }),
    // V.1.10.162 (script 58) : accès « Entraîneur du club »
    accesClubs: () => rpc("admin_acces_clubs"),
    accesClubEnregistrer: (x) => rpc("admin_acces_club_enregistrer", { p_owner: x.owner, p_email: x.email, p_nom: x.nom, p_clubs: x.clubs, p_actif: x.actif, p_ancien: x.ancien }),
    accesClubRetirer: (owner, email) => rpc("admin_acces_club_retirer", { p_owner: owner, p_email: email }),
    renvoyer: async (email) => { const r = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: location.origin + location.pathname.replace(/admin\/?$/, "") } }); if (r.error) throw new Error(r.error.message); },
  };
  window.carnetAcces = {
    inviter: (archerId) => rpc("creer_invitation", { p_archer: archerId }),
    liste: (archerId) => rpc("acces_archer", { p_archer: archerId }),
    retirer: (userId, archerId) => rpc("retirer_acces", { p_user: userId, p_archer: archerId }),
    tous: () => rpc("acces_tous"),
    // V.1.9 : l'entraîneur qui est aussi archer relie sa propre fiche à son compte, puis passe d'un mode à l'autre sur le même appareil
    moi: () => rpc("mes_acces"),
    relierMoi: async (archerId) => { const c = await rpc("creer_invitation", { p_archer: archerId }); await rpc("utiliser_invitation", { p_code: c }); return rpc("mes_acces"); },
    basculer: (mode) => { ls.set("mode", mode); location.reload(); },
  };

  // ---------- Espace archer ----------
  async function codeScreen(msg = "") {
    await domReady();
    return new Promise((resolve) => {
      const el = document.createElement("div"); el.id = "login";
      el.innerHTML = `<form class="sheet" style="position:fixed;inset:auto 0 0 0;margin:auto;top:0;height:fit-content;max-width:420px;border-radius:24px;z-index:50">
        <h3>Ton espace archer</h3>
        <p class="notice">Tape le code d'invitation donné par ton entraîneur.<br><span style="font-size:.85em">Tu es entraîneur et tu as reçu un code entraîneur ? Tape-le ici aussi.</span>${msg ? "<br><b>" + msg + "</b>" : ""}</p>
        <label class="f">Code d'invitation<input type="text" name="code" required autocomplete="off" style="text-transform:uppercase;letter-spacing:.15em;font-size:1.3rem"></label>
        <div class="acts"><button type="button" class="btn" id="cd-out">Se déconnecter</button><button class="btn primary">Valider</button></div>
        <span class="tirline" id="cd-msg"></span></form>`;
      document.body.appendChild(el);
      const f = el.querySelector("form"), m = el.querySelector("#cd-msg");
      el.querySelector("#cd-out").onclick = () => window.carnetLogout();
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); m.textContent = "…";
        try {
          // V.1.10.81 : un code entraîneur ouvre un nouveau carnet d'entraîneur (script 36) ; sinon c'est un code archer
          let ent = false; try { ent = await rpc("utiliser_code_entraineur", { p_code: f.code.value }); } catch (e2) { /* script 36 pas encore lancé */ }
          if (ent === true) { ls.set("coach", true); ls.set("mode", "coach"); m.textContent = "Ton carnet d'entraîneur est prêt !"; location.reload(); return; }
          await rpc("utiliser_invitation", { p_code: f.code.value }); el.remove(); resolve(); }
        catch (err) { m.textContent = /invalide/.test(err.message) ? "Code invalide ou déjà utilisé" : err.message; }
      });
    });
  }
  async function archerMode(net = true, coach = false, maint = false) {
    let list = null;
    if (net) { try { list = await withTimeout(rpc("mes_acces")); ls.set("ar-acces", list); } catch (e) { if (!netErr(e)) throw e; } }
    if (!list) list = ls.get("ar-acces", null);
    if (!list || (!list.length && !net)) return besoinReseau("Pas de réseau. Ton espace archer a besoin d'internet la première fois ; ensuite il reste consultable sans réseau.");
    if (!list.length && coach) { ls.set("mode", "coach"); location.reload(); return new Promise(() => {}); }
    if (!list.length) { await codeScreen(); list = await rpc("mes_acces"); ls.set("ar-acces", list); }
    await domReady();
    window.carnetArcherAPI = {
      list,
      charger: async (a) => {
        const d = await rpc("espace_archer", { p_owner: a.owner, p_archer: a.archer_id });
        // Animations ouvertes aux archers (V.1.9, script 9) : si le script n'est pas encore installé, l'onglet reste simplement caché
        try { if (d) d.animations = await rpc("archer_animations", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.animations = []; }
        // Thèmes de fête (V.1.9, script 9) : si l'espace ne les donne pas encore (avant le script 6), on les demande à part
        try { if (d && !(d.reglagesEspace && "fetes" in d.reglagesEspace)) { const f = await rpc("archer_fetes", { p_owner: a.owner, p_archer: a.archer_id }); if (f) d.reglagesEspace = { ...(d.reglagesEspace || {}), ...f }; } } catch (e) {}
        // V.1.10.96 (script 42) : calendrier des concours à venir de sa fédération, où il n'est pas encore inscrit
        try { if (d) d.calendrier = await rpc("archer_calendrier", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.calendrier = []; }
        try { if (d) d.infosAdmin = await rpc("archer_infos_admin", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.infosAdmin = []; } // V.1.10.113 (script 46)
        // V.1.10.97 (script 43) : ses réponses aux concours (inscrit, désinscrit, commentaire)
        try { if (d) d.declarations = await rpc("archer_mes_declarations", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.declarations = null; }
        // V.1.10 (script 18) : matériel prêté par le club à l'archer
        try { if (d) d.materiel = await rpc("archer_materiel", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.materiel = null; }
        // V.1.10 (script 17) : retours (problèmes, idées) de l'archer testeur ou partenaire, avec les réponses de l'entraîneur
        try { const b = d?.archer?.espace?.badges || {}; if (d && (b.testeur === true || b.partenaire === true)) d.retours = await rpc("archer_mes_retours", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.retours = null; }
        // V.1.10 (script 19) : fil des partenaires
        try { if (d?.archer?.espace?.badges?.partenaire === true) d.fil = await rpc("archer_fil", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.fil = null; }
        try { if (d) d.docsArchives = await rpc("archer_docs_archives", { p_owner: a.owner, p_archer: a.archer_id }); } catch (e) { if (d) d.docsArchives = null; } // V.1.10.154 (script 55) : documents lus et archivés
        return d;
      },
      docArchiver: (a, id, version, on) => rpc("archer_doc_archiver", { p_owner: a.owner, p_archer: a.archer_id, p_doc: id, p_version: version || "", p_archive: !!on }),
      fil: (a) => rpc("archer_fil", { p_owner: a.owner, p_archer: a.archer_id }),
      filEcrire: (a, texte) => rpc("archer_fil_ecrire", { p_owner: a.owner, p_archer: a.archer_id, p_texte: texte }),
      retour: (a, type, texte) => rpc("archer_retour", { p_owner: a.owner, p_archer: a.archer_id, p_type: type, p_texte: texte }),
      mesRetours: (a) => rpc("archer_mes_retours", { p_owner: a.owner, p_archer: a.archer_id }),
      ecrire: (a, id, data) => rpc("archer_ecrire_entree", { p_owner: a.owner, p_archer: a.archer_id, p_id: id, p_data: data }),
      supprimer: (a, id) => rpc("archer_supprimer_entree", { p_owner: a.owner, p_archer: a.archer_id, p_id: id }),
      repondre: (a, seance, reponse) => rpc("archer_repondre", { p_owner: a.owner, p_archer: a.archer_id, p_seance: seance, p_reponse: reponse }),
      mot: (a, id, action, texte) => rpc("archer_mot", { p_owner: a.owner, p_archer: a.archer_id, p_id: id, p_action: action, p_texte: texte || "" }),
      animEssai: (a, anim, jeu, essai, cible, compte) => rpc("archer_anim_essai", { p_owner: a.owner, p_archer: a.archer_id, p_anim: anim, p_jeu: jeu, p_essai: essai, p_cible: cible, p_compte: compte }),
      avatar: (a, v) => rpc("archer_avatar", { p_owner: a.owner, p_archer: a.archer_id, p_avatar: v }),
      badgePerso: (a, img) => rpc("archer_badge_perso", { p_owner: a.owner, p_archer: a.archer_id, p_img: img }),
      demander: (a, quoi) => rpc("archer_demander", { p_owner: a.owner, p_archer: a.archer_id, p_quoi: quoi }),
      points: (a) => rpc("archer_points_tir", { p_owner: a.owner, p_archer: a.archer_id }),
      tels: (a) => rpc("archer_tels", { p_owner: a.owner, p_archer: a.archer_id }),
      rgpd: (a) => rpc("archer_rgpd", { p_owner: a.owner, p_archer: a.archer_id }),
      completer: (a, d) => rpc("archer_completer", { p_owner: a.owner, p_archer: a.archer_id, p_data: d }),
      proposerScore: (a, cid, p) => rpc("archer_proposer_score", { p_owner: a.owner, p_archer: a.archer_id, p_concours: cid, p }),
      mesScores: (a) => rpc("archer_mes_scores", { p_owner: a.owner, p_archer: a.archer_id }),
      declarer: (a, cid, statut, commentaire) => rpc("archer_declarer_concours", { p_owner: a.owner, p_archer: a.archer_id, p_concours: cid, p_statut: statut || "", p_commentaire: commentaire || "" }),
      noisettes: (a) => rpc("nz_archer_etat", { p_owner: a.owner, p_archer: a.archer_id }),
      merci: (a) => rpc("merci_archer", { p_owner: a.owner, p_archer: a.archer_id }), // V.1.10.178 (script 64)
      merciMaj: (a, lu, accord) => rpc("merci_archer_maj", { p_owner: a.owner, p_archer: a.archer_id, p_lu: !!lu, p_accord: accord ?? null }),
      noisetteAfficher: (a, v) => rpc("nz_archer_afficher", { p_owner: a.owner, p_archer: a.archer_id, p_visible: !!v }),
      porter: (a, type, acq) => rpc("nz_archer_porter", { p_owner: a.owner, p_archer: a.archer_id, p_type: type, p_acquisition: acq }),
      acheter: (a, article, cle) => rpc("nz_archer_acheter", { p_owner: a.owner, p_archer: a.archer_id, p_article: article, p_cle: cle }),
      rgpdAccord: (a, parent) => rpc("archer_rgpd_accord", { p_owner: a.owner, p_archer: a.archer_id, p_parent: !!parent }),
      rgpdSuppression: (a, msg) => rpc("archer_rgpd_suppression", { p_owner: a.owner, p_archer: a.archer_id, p_message: msg || "" }),
      telsEcrire: (a, t1, t2) => rpc("archer_tels_ecrire", { p_owner: a.owner, p_archer: a.archer_id, p_tel: t1, p_tel2: t2 }),
      pointsEcrire: (a, l) => rpc("archer_points_tir_ecrire", { p_owner: a.owner, p_archer: a.archer_id, p_points: l }),
      fichiers: (a) => { filesOwner = a.owner; tellSW(); },
      ajouterCode: async (code) => { await rpc("utiliser_invitation", { p_code: code }); return rpc("mes_acces"); },
      deconnexion: () => window.carnetLogout(),
      ...(coach ? { versCoach: () => { try { sessionStorage.removeItem("apercu-maint"); } catch (e) { /* rien */ } ls.set("mode", "coach"); location.reload(); } } : {}),
    };
    // V.1.7.1 : l'espace archer est gardé sur le téléphone pour être consulté sans réseau ; les envois disent clairement quand le réseau manque
    const API = window.carnetArcherAPI, envoi = (f) => async (...a) => { try { return await withTimeout(f(...a), 12000); } catch (e) { throw netErr(e) ? new Error("pas de réseau, réessaie quand tu auras internet") : e; } };
    const lire = API.charger;
    API.charger = async (a) => {
      const k = `ar-espace:${a.owner}:${a.archer_id}`;
      try { const d = await withTimeout(lire(a), net ? 8000 : 2500); ls.set(k, d); horsLigne(false); return d; }
      catch (e) { const d = ls.get(k, null); if (d) { horsLigne(true, "archer"); return d; } throw netErr(e) ? new Error("Pas de réseau. Ouvre ton espace une fois avec internet : il sera ensuite gardé sur ce téléphone.") : e; }
    };
    ["ecrire", "supprimer", "repondre", "avatar", "mot", "docArchiver", "ajouterCode"].forEach((n) => { if (API[n]) API[n] = envoi(API[n]); });
    // Hors connexion : une séance ou un tir noté sans réseau est gardé sur le téléphone, apparaît tout de suite dans le carnet, et part tout seul dès que le réseau revient
    const ecrireNet = API.ecrire, chargerNet = API.charger, kAtt = "ar-attente";
    const fusion = (a, d) => { if (!d || !Array.isArray(d.entrees)) return d; Object.values(ls.get(kAtt, {})).filter((w) => w.a.owner === a.owner && w.a.archer_id === a.archer_id).forEach((w) => { const i = d.entrees.findIndex((x) => x.id === w.id), e = { ...(i >= 0 ? d.entrees[i] : {}), ...w.data, id: w.id }; if (i >= 0) d.entrees[i] = e; else d.entrees.push(e); }); return d; };
    let envoiEnCours = false;
    async function viderAttente() {
      if (maint || envoiEnCours || !Object.keys(ls.get(kAtt, {})).length) return; envoiEnCours = true;
      try { for (const [cle, w] of Object.entries(ls.get(kAtt, {}))) { await ecrireNet(w.a, w.id, w.data); const r = ls.get(kAtt, {}); delete r[cle]; ls.set(kAtt, r); } }
      catch (e) { console.warn("envoi en attente : réessai au retour du réseau", e); } finally { envoiEnCours = false; }
    }
    const garder = (a, id, data) => {
      const att = ls.get(kAtt, {}); att[`${a.owner}:${a.archer_id}:${id}`] = { a: { owner: a.owner, archer_id: a.archer_id }, id, data, at: Date.now() }; ls.set(kAtt, att);
      const k = `ar-espace:${a.owner}:${a.archer_id}`, d = ls.get(k, null); if (d) ls.set(k, fusion(a, d));
      return { enAttente: true };
    };
    API.ecrire = async (a, id, data) => {
      if (maint) return garder(a, id, data);
      try { const r = await ecrireNet(a, id, data); viderAttente(); return r; }
      catch (e) {
        if (!/pas de réseau/.test(e.message)) throw e;
        horsLigne(true, "archer"); return garder(a, id, data);
      }
    };
    API.charger = async (a) => { const d = fusion(a, await chargerNet(a)); viderAttente(); return d; };
    API.enAttente = () => Object.keys(ls.get(kAtt, {})).length;
    addEventListener("online", () => viderAttente());
    if (maint) {
      // Mode maintenance : l'espace s'ouvre hors connexion sur la copie du téléphone ; l'appli regarde chaque minute si la mise à jour est finie
      API.charger = async (a) => { let d = ls.get(`ar-espace:${a.owner}:${a.archer_id}`, null); if (!d && coach) d = await chargerNet(a).catch(() => null); if (!d) return besoinReseau("Le carnet est en cours de mise à jour. Reviens dans un petit moment."); horsLigne(true, "maintenance"); return fusion(a, d); };
      // aperçu de l'entraîneur : on reste en maintenance jusqu'au retour en mode entraîneur
      if (coach) setTimeout(() => { const t = document.querySelector("#toast"); if (t) { t.textContent = "Aperçu : voici ce que voient tes archers pendant la maintenance"; t.hidden = false; setTimeout(() => (t.hidden = true), 4000); } }, 1500);
      else { const veille = setInterval(async () => { try { const e = await withTimeout(rpc("etat_maintenance"), 6000); if (!e?.actif) { clearInterval(veille); location.reload(); } } catch (err) { /* pas de réseau : on réessaie dans une minute */ } }, 60000); }
    }
    window.CarnetArcherUI(window.carnetArcherAPI);
    return new Promise(() => {}); // l'application de l'entraîneur ne démarre pas
  }

  // ---------- Démarrage ----------
  const ready = (async () => {
    session = await ensureSession();
    // ADMIN ouverte avec un autre compte : ne rien mélanger avec la copie du compte précédent
    // (ses changements pas encore envoyés sont mis de côté et lui reviennent à sa prochaine connexion)
    if (window.CARNET_ADMIN_APP) {
      const moi = session.user.id, avant = ls.get("uid", null);
      if (avant && avant !== moi) { if (Object.keys(pending).length) ls.set("attente:" + avant, { ...pending }); [cache, pending].forEach((o) => Object.keys(o).forEach((k) => delete o[k])); ls.set("coach", null); persist(); }
      const rendus = ls.get("attente:" + moi, null);
      if (rendus) { Object.entries(rendus).forEach(([k, v]) => { if (!(k in pending)) pending[k] = v; }); persist(); try { localStorage.removeItem(LSK("attente:" + moi)); } catch (e) { /* déjà repris */ } }
    }
    ls.set("uid", session.user.id);
    if (!session.offline) rpc("admin_uid").then((u) => { if (u && u !== adminUid) { adminUid = u; ls.set("adminUid", u); tellSW(); } }).catch(() => {});
    let coach = ls.get("coach", null), net = !session.offline;
    if (net) {
      try { coach = await withTimeout(rpc("est_coach"), 4000); ls.set("coach", coach); } catch (e) { console.warn(e); if (netErr(e)) net = false; }
    }
    if (coach === null && !net) return besoinReseau("Pas de réseau. La première ouverture du carnet a besoin d'internet.");
    // encadrant ou animateur (V.1.10) : il ouvre le carnet de son entraîneur, avec les droits choisis par celui-ci
    if (coach === false && net) { try { enc = await withTimeout(rpc("mon_encadrement"), 4000); ls.set("enc", enc); } catch (e) { if (!netErr(e)) { enc = null; ls.set("enc", null); } } }
    if (coach !== false) enc = null;
    if (SUP) {
      // accès support : seulement pour l'administrateur, et seulement si l'entraîneur a accepté (vérifié par Supabase)
      const fin = (msg) => { try { sessionStorage.removeItem("carnet-support"); } catch (e) {} document.body.innerHTML = `<div style="max-width:440px;margin:40px auto;padding:20px;font:1rem/1.5 system-ui,sans-serif;color:#E5E7EB;text-align:center"><p style="font-size:2rem;margin:0">🛟</p><p>${msg}</p><button type="button" onclick="location.href=location.pathname">Revenir à mon carnet</button></div>`; document.body.style.background = "#0B0F19"; return new Promise(() => {}); };
      if (coach !== true || !net) return fin("L'accès support a besoin d'internet et d'un compte administrateur.");
      try { const o = await withTimeout(rpc("admin_support_ouvrir", { p_owner: SUP }), 8000);
        enc = { owner: o.owner, nom: "Assistance Dumoulin Archery", entraineur: o.entraineur || "l'entraîneur", droits: { clubs: o.clubs || [], seances: "voir", archers: "voir", concours: "voir", materiel: "voir" }, support: true, expireLe: o.expireLe };
      } catch (e) { return fin("L'entraîneur n'a pas ouvert l'accès, ou l'accès est terminé."); }
    }
    if (enc) { window.CARNET_ENCADRANT = enc; filesOwner = enc.owner; }
    if (coach === false && !enc) { if (!session.offline) sb.auth.onAuthStateChange((_e, s) => { if (s) { session = s; tellSW(); } }); let maint = false; if (net) { try { maint = !!(await withTimeout(rpc("etat_maintenance"), 4000))?.actif; } catch (e) { /* script pas encore installé ou pas de réseau */ } } return archerMode(net, false, maint); }
    // entraîneur qui a choisi son espace archer (Paramètres › Général › Mon espace archer) ; adresse ?mode=coach = retour forcé en entraîneur
    if (/[?&]mode=coach\b/.test(location.search)) { ls.set("mode", "coach"); history.replaceState(null, "", location.pathname + location.hash); }
    if (ls.get("mode", "coach") === "archer") { if (!session.offline) sb.auth.onAuthStateChange((_e, s) => { if (s) { session = s; tellSW(); } }); let apercu = false; try { apercu = sessionStorage.getItem("apercu-maint") === "1"; } catch (e) { /* rien */ } return archerMode(net, true, apercu); }
    if (!session.offline) {
      sb.auth.onAuthStateChange((_e, s) => { if (s) { session = s; tellSW(); } });
      tellSW();
    }
    if (net) {
      // on attend la mise à jour quelques secondes au plus ; si elle traîne, elle continue en arrière-plan
      try { await withTimeout(flush(), 8000); await withTimeout(pull(), 8000); startRealtime(); }
      catch (e) { console.warn("hors connexion : copie locale", e); online = false; horsLigne(true); pull().then(() => { startRealtime(); horsLigne(false); }).catch(() => {}); }
    } else horsLigne(true);
  })();
  // déconnexion : ne bloque jamais (envoi en attente limité à 5 s, déconnexion locale même sans réseau)
  window.carnetLogout = async () => { try { await withTimeout(flush(), 5000); } catch (e) {} if (Object.keys(pending).length && !confirm("Des modifications ne sont pas encore envoyées (pas de réseau). Se déconnecter quand même ?")) return; try { await withTimeout(sb.auth.signOut({ scope: "local" }), 4000); } catch (e) { /* on efface quand même la session */ } try { Object.keys(localStorage).filter((k) => (window.CARNET_ADMIN_APP ? k === "carnet-admin-auth" : /^sb-.*-auth-token$/.test(k) || k === "essai19-auth")).forEach((k) => localStorage.removeItem(k)); } catch (e) {} ["cache", "uid", "coach", "pending", "mode", "ar-acces", "enc"].forEach((k) => localStorage.removeItem(LSK(k))); try { sessionStorage.clear(); } catch (e) {} location.reload(); };
  window.claude = {
    use: async (name) => {
      await ready;
      return { db, assets: session.offline || enc ? null : assets, downloads, user, sample: null }[name] ?? null;
    },
  };
})();

// Bouton retour du téléphone (V.1.7.10) : au lieu de quitter l'appli, il ferme la fenêtre ouverte (feuille, cible, chrono…),
// sinon revient à la page précédente (« ← … »), sinon à l'accueil. À l'accueil, il faut appuyer deux fois pour quitter.
(() => {
  if (window.__carnetRetour) return; window.__carnetRetour = true;
  const garde = () => { try { history.pushState({ carnetGarde: Date.now() }, ""); } catch (e) { /* rien */ } };
  const visible = (x) => !!x && x.getClientRects().length > 0;
  const msg = (t) => { const el = document.querySelector("#toast"); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(msg.h); msg.h = setTimeout(() => (el.hidden = true), 2400); };
  function reculer() {
    const ch = [...document.querySelectorAll(".chrono")].filter(visible).pop();
    if (ch) {
      const x = ch.querySelector('[data-ch="close"]'), arret = !!ch.querySelector('[data-ch="set"]');
      if (x && !arret) { msg("Chrono en cours : touche ✕ pour l'arrêter"); return true; }
      if (x) x.click(); else ch.remove(); return true;
    }
    const bg = [...document.querySelectorAll(".sheet-bg")].filter(visible).pop();
    if (bg) { const non = bg.querySelector("#tg-no") || [...bg.querySelectorAll(".acts [data-close]")].pop(); if (non) non.click(); else bg.remove(); return true; }
    const pv = [...document.querySelectorAll(".ar-preview")].filter(visible).pop();
    if (pv) { const b = [...pv.querySelectorAll("button")].find((x) => /Fermer|Quitter|Retour/i.test(x.textContent)); if (b) b.click(); else pv.remove(); return true; }
    const back = [...document.querySelectorAll('[data-act="back"]')].find(visible);
    if (back) { back.click(); return true; }
    const tabs = [...document.querySelectorAll("[data-atab], #tabs [data-tab]")].filter(visible);
    if (tabs.length && tabs[0].getAttribute("aria-selected") !== "true") { tabs[0].click(); scrollTo(0, 0); return true; }
    return false;
  }
  addEventListener("popstate", () => {
    if (reculer()) { garde(); return; }
    // à l'accueil : on laisse le prochain appui quitter l'appli, et on se remet en garde après quelques secondes
    msg("Appuie encore sur retour pour quitter l'appli");
    setTimeout(() => { if (!history.state?.carnetGarde) garde(); }, 2500);
  });
  if (!history.state?.carnetGarde) garde();
})();
