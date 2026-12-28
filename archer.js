// Espace archer : l'archer (ou son parent) voit uniquement ses propres informations,
// telles que les renvoie la base (fonction espace_archer), et remplit son carnet.
// window.CarnetArcherUI(API, { preview }) : preview = aperçu ouvert par l'entraîneur, en lecture seule.
// V.1.10 : tir en campagne (règlement FFTA, août 2026) — partagé par l'espace archer et le carnet de l'entraîneur.
// Un parcours = 12 ou 24 cibles, 3 flèches par cible, blasons de 20, 40, 60 ou 80 cm (zones 6 à 1), piquet selon la catégorie et l'arc.
// Le tir est rangé comme les autres (volees = une volée de 3 flèches par cible), avec en plus t.campagne = { piquet, connues, cibles: [{ b, d }] }.
window.CarnetCampagne = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const PIQUETS = [["rose", "Rose", "#ec4899"], ["blanc", "Blanc", "#f1f5f9"], ["orange", "Orange", "#f97316"], ["bleu", "Bleu", "#2563eb"], ["rouge", "Rouge", "#dc2626"]];
  // UFOLEP (règlement d'arbitrage 4.4) : zones 5 à 1, 24 buttes (ou 2 × 12) à distances connues, piquet selon l'âge
  const PIQUETS_UF = [["vert", "Vert", "#16a34a"], ["bleu", "Bleu", "#2563eb"], ["rouge", "Rouge", "#dc2626"], ["jaune", "Jaune", "#eab308"]];
  // exemple de parcours de 12 cibles du règlement UFOLEP : blason et distance par piquet (repris pour les cibles 13 à 24)
  const UF12 = [[80, 10, 20, 25, 30], [60, 6, 15, 20, 25], [40, 5, 10, 10, 15], [20, 3, 5, 5, 5], [80, 12, 22, 30, 35], [60, 8, 15, 25, 30],
    [40, 6, 10, 15, 20], [20, 4, 8, 15, 15], [80, 15, 25, 35, 40], [60, 10, 20, 25, 30], [40, 8, 15, 20, 20], [20, 5, 10, 10, 10]];
  const ufCible = (i, p) => { const r = UF12[i % 12], k = ["vert", "bleu", "rouge", "jaune"].indexOf(p); return { b: r[0], d: k >= 0 ? String(r[1 + k]) : "" }; };
  const piquetUf = (age) => (age == null ? "jaune" : age <= 12 ? "vert" : age <= 14 ? "bleu" : age <= 16 ? "rouge" : "jaune");
  const uf = (t) => (t?.federation || "FFTA") === "UFOLEP";
  const piquetsDe = (fed) => (fed === "UFOLEP" ? PIQUETS_UF : PIQUETS);
  const BLASONS = [20, 40, 60, 80];
  const keysDe = (t) => (uf(t) ? ["5", "4", "3", "2", "1", "M"] : ["6", "5", "4", "3", "2", "1", "M"]);
  const colsDe = (t) => (uf(t) ? ["5", "4"] : ["6", "5"]); // décompte affiché sur la feuille (FFTA : départage aux 6 puis aux 5)
  // A.7.4.2 : distances connues, 3 cibles par blason et par unité de 12 cibles
  const CONNUES = { rose: { 20: [5, 5, 10], 40: [10, 10, 15], 60: [15, 15, 20], 80: [20, 20, 20] }, blanc: { 20: [5, 10, 15], 40: [10, 15, 20], 60: [20, 25, 30], 80: [30, 35, 40] },
    orange: { 20: [5, 10, 15], 40: [10, 15, 20], 60: [20, 25, 30], 80: [30, 30, 30] }, bleu: { 20: [5, 10, 15], 40: [15, 20, 25], 60: [30, 35, 40], 80: [40, 45, 50] },
    rouge: { 20: [10, 15, 20], 40: [20, 25, 30], 60: [35, 40, 45], 80: [50, 55, 60] } };
  // A.7.4.1 : distances inconnues (mini - maxi)
  const INCONNUES = { rose: { 20: [5, 10], 40: [5, 15], 60: [10, 15], 80: [15, 20] }, blanc: { 20: [5, 10], 40: [10, 15], 60: [15, 25], 80: [20, 35] },
    orange: { 20: [5, 10], 40: [10, 15], 60: [15, 25], 80: [20, 30] }, bleu: { 20: [5, 10], 40: [10, 20], 60: [15, 30], 80: [30, 45] },
    rouge: { 20: [10, 15], 40: [15, 25], 60: [20, 35], 80: [35, 55] } };
  // A.5 : piquet selon la catégorie et l'arc (U13 classique, U13/U15 arc nu et arc droit : blanc, ou orange s'il est installé)
  function piquet(cat, arc) {
    const c = String(cat || ""), a = String(arc || "Classique");
    const k = ["U11", "U13", "U15", "U18", "U21"].find((x) => c.includes(x)) || (/senior/i.test(c) ? "S" : "");
    if (k === "U11") return "rose";
    if (/poulie|compound/i.test(a)) return k === "U13" || k === "U15" ? "blanc" : "rouge";
    if (/nu|bare/i.test(a)) return k === "U13" || k === "U15" ? "orange" : "bleu";
    if (/droit|long|chasse/i.test(a)) return k === "U13" || k === "U15" ? "orange" : "blanc";
    return k === "U13" ? "orange" : k === "U15" ? "blanc" : k === "U18" ? "bleu" : "rouge";
  }
  const val = (x) => (x === "M" ? 0 : Number(x) || 0);
  const kcls = (x) => (x === "M" ? "k-miss" : val(x) >= 5 ? "k-gold" : "k-black");
  const TOUS = [...PIQUETS, ...PIQUETS_UF];
  const pqNom = (p) => (TOUS.find(([k]) => k === p) || [, p || "—"])[1];
  const pqCoul = (p) => (TOUS.find(([k]) => k === p) || [, , "#94a3b8"])[2];
  const inconnue = (t, i) => { const c = t.campagne?.connues; return c === false || (c === "mixte" && !!(t.campagne.cibles[i] || {}).i); };
  const modeDist = (t) => (t.campagne?.connues === "mixte" ? "mixtes" : t.campagne?.connues === false ? "inconnues" : "connues");
  const est = (t) => !!(t && t.campagne);
  const ouvert = (a) => a?.espace?.campagne === true; // ouvert par l'entraîneur sur la fiche de l'archer
  // Blason de campagne : spot jaune (6 au centre, puis 5) et 4 zones noires de même largeur ; r normalisé (1 = bord du blason)
  const RAY = [[0.1, "6"], [0.2, "5"], [0.4, "4"], [0.6, "3"], [0.8, "2"], [1, "1"]];
  const valeurA = (r, ufo) => { if (r > 1) return "M"; const z = RAY.find(([x]) => r <= x)[1]; return ufo && z === "6" ? "5" : z; };
  const R0 = 200; // rayon du blason dans le dessin (marge autour pour les flèches hors cible)
  function blasonSvg(imps = [], o = {}) {
    const anneaux = RAY.slice().reverse().map(([x, z]) => `<circle cx="250" cy="250" r="${x * R0}" fill="${+z >= 5 ? "#FFD700" : "#1E293B"}" stroke="${+z >= 5 ? (z === "6" ? "#1E293B" : "#B45309") : "#F8FAFC"}" stroke-width="${z === "6" ? 1 : 2}"/>`).join("");
    const pts = imps.filter(Boolean).map(([x, y], k) => `<circle cx="${250 + x * R0}" cy="${250 + y * R0}" r="${o.petit ? 6 : 9}" fill="${o.couleur || "#06B6D4"}" stroke="#0B0F19" stroke-width="2"${o.dernier && k === imps.length - 1 ? ' stroke-width="3"' : ""}/>`).join("");
    const moy = o.moyenne && imps.length >= 3 ? (() => { const m = imps.filter(Boolean).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]).map((v) => v / imps.filter(Boolean).length); return `<path d="M${250 + m[0] * R0 - 12} ${250 + m[1] * R0}h24M${250 + m[0] * R0} ${250 + m[1] * R0 - 12}v24" stroke="#EF4444" stroke-width="4"/>`; })() : "";
    return `<svg viewBox="0 0 500 500" class="cp-blason" ${o.attr || ""} style="width:min(100%,${o.taille || 360}px);height:auto;display:block;margin:0 auto;touch-action:manipulation;${o.attr ? "cursor:crosshair" : ""}" role="img" aria-label="Blason de campagne"><rect width="500" height="500" fill="#F1F5F9" rx="16"/>${anneaux}<path d="M244 250h12M250 244v12" stroke="#1E293B" stroke-width="1.5"/>${pts}${moy}</svg>`;
  }
  // tendance du groupement (centre des impacts) en mots
  function tendance(imps) {
    const l = imps.filter(Boolean); if (l.length < 3) return "";
    const [mx, my] = l.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]).map((v) => v / l.length), seuil = 0.12;
    const v = my > seuil ? "bas" : my < -seuil ? "haut" : "", h = mx > seuil ? "droite" : mx < -seuil ? "gauche" : "";
    const mots = [v && `le ${v}`, h && `la ${h}`].filter(Boolean);
    return mots.length ? `Groupement décalé vers ${mots.join(" et vers ")}.` : "Groupement bien centré.";
  }
  const impactsDe = (t) => (t.campagne?.cibles || []).flatMap((c) => (c.imp || []).filter(Boolean));
  function ouVont(t) {
    const imps = impactsDe(t); if (!imps.length) return "";
    return `<div class="card" style="gap:8px"><b>Où vont les flèches</b>${blasonSvg(imps, { petit: true, moyenne: true, taille: 300 })}<span class="tirline">${imps.length} flèche${imps.length > 1 ? "s" : ""} placée${imps.length > 1 ? "s" : ""}, ramenées sur un même blason. ${tendance(imps)} La croix rouge montre le centre du groupement.</span></div>`;
  }
  function stats(t) {
    const fl = (t.volees || []).flat(), [ca, cb] = colsDe(t);
    return { total: fl.reduce((s, x) => s + val(x), 0), n: fl.length, n6: fl.filter((x) => x === "6").length, n5: fl.filter((x) => x === "5").length, n4: fl.filter((x) => x === "4").length,
      ca: fl.filter((x) => x === ca).length, cb: fl.filter((x) => x === cb).length, la: ca, lb: cb,
      cibles: (t.volees || []).filter((v) => v.length >= 3).length, prevues: Number(t.nbVolees) || (t.campagne?.cibles || []).length };
  }
  const libelle = (t) => `Campagne ${uf(t) ? "UFOLEP" : "FFTA"} · ${t.nbVolees || "?"} cibles ${modeDist(t)} · piquet ${pqNom(t.campagne?.piquet).toLowerCase()}`;
  const aide = (p, connues, b) => { const r = (connues ? CONNUES : INCONNUES)[p]?.[b]; return r ? (connues ? r : null) : null; };
  const plage = (p, b) => INCONNUES[p]?.[b] || null;
  // Feuille de marque FFTA (B.12) : cible, 3 flèches, volée, cumul, nombre de 6 et de 5 ; data-cc = cible à rouvrir
  function feuille(t, opts = {}) {
    const cb = t.campagne?.cibles || [], vs = t.volees || [], N = Math.max(Number(t.nbVolees) || 0, vs.length), [ca, cbb] = colsDe(t);
    let cum = 0, t6 = 0, t5 = 0;
    const rows = Array.from({ length: N }, (_, i) => {
      const v = vs[i] || [], s = v.reduce((a, x) => a + val(x), 0), n6 = v.filter((x) => x === ca).length, n5 = v.filter((x) => x === cbb).length, c = cb[i] || {};
      cum += s; t6 += n6; t5 += n5;
      const cur = opts.courante === i ? ' style="outline:2px solid var(--accent);outline-offset:-2px"' : "";
      return `<tr${opts.clic ? ` data-cc="${i}" class="sc-click"` : ""}${cur}><th>${i + 1}<small style="display:block;font-weight:500;font-size:.7rem">${c.b ? c.b + " cm" : ""}${c.d ? " · " + esc(c.d) + " m" : ""}${inconnue(t, i) && t.campagne?.connues === "mixte" ? " · inc." : ""}</small></th>${[0, 1, 2].map((k) => `<td class="${v[k] !== undefined ? kcls(v[k]) : ""}">${v[k] ?? ""}</td>`).join("")}<td class="vs">${v.length ? s : ""}</td><td class="cum">${v.length ? cum : ""}</td><td>${v.length ? n6 : ""}</td><td>${v.length ? n5 : ""}</td></tr>`;
    }).join("");
    return `<div class="scroll"><table class="vol cp-feuille"><thead><tr><th>Cible</th><th>1</th><th>2</th><th>3</th><th>Volée</th><th>Cumul</th><th>${ca}</th><th>${cbb}</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><th colspan="5" style="text-align:right">Totaux</th><td class="vs">${cum}</td><td class="vs">${t6}</td><td class="vs">${t5}</td></tr></tfoot></table></div>`;
  }
  function resume(t) { const st = stats(t); return `${st.total} pts · ${st.cibles}/${st.prevues} cibles · ${st.ca} × ${st.la} · ${st.cb} × ${st.lb}`; }
  // Saisie du parcours dans #sheet. o = { tir (à reprendre), cat, arc, federation, cle (brouillon), titre } ; fini(tir) à l'enregistrement
  function saisir(o, fini) {
    const el = document.querySelector("#sheet"), LSK = o.cle ? "carnet-campagne:" + o.cle : null;
    const lire = () => { try { return LSK ? JSON.parse(localStorage.getItem(LSK) || "null") : null; } catch (e) { return null; } };
    const garder = () => { try { if (LSK) localStorage.setItem(LSK, JSON.stringify(t)); } catch (e) { /* plein ou privé */ } };
    const oublier = () => { try { if (LSK) localStorage.removeItem(LSK); } catch (e) { /* rien */ } };
    let t = o.tir ? JSON.parse(JSON.stringify(o.tir)) : lire();
    let i = 0, vueFeuille = false;
    if (t && t.campagne) { const k = (t.volees || []).findIndex((v) => v.length < 3); i = Math.max(0, Math.min(k >= 0 ? k : (t.volees || []).length, (t.nbVolees || 1) - 1)); }
    let ferme = false;
    const fermer = () => { ferme = true; el.innerHTML = ""; };
    function reglage() {
      const fed0 = o.federation === "UFOLEP" ? "UFOLEP" : "FFTA";
      const pqHtml = (fed) => { const p0 = fed === "UFOLEP" ? piquetUf(o.age) : piquet(o.cat, o.arc); return piquetsDe(fed).map(([k, l, c]) => `<label><input type="radio" name="piquet" value="${k}" ${k === p0 ? "checked" : ""}> <span class="dot" style="background:${c}"></span> ${l}</label>`).join(""); };
      const aideP = (fed) => fed === "UFOLEP" ? `Proposé d'après l'âge${o.age != null ? " (" + o.age + " ans dans la saison)" : ""}, selon le règlement UFOLEP. Tu peux le changer.` : `Proposé d'après ${o.cat ? "la catégorie (" + esc(o.cat) + ")" : "la catégorie"} et l'arc${o.arc ? " (" + esc(o.arc) + ")" : ""}, selon le règlement FFTA. Tu peux le changer.`;
      el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="cp-set"><h3>${esc(o.titre || "Parcours campagne")}</h3>
        <div class="f">Fédération<div class="radio">${["FFTA", "UFOLEP"].map((f) => `<label><input type="radio" name="fed" value="${f}" ${f === fed0 ? "checked" : ""}> ${f}</label>`).join("")}</div></div>
        <div class="f">Nombre de cibles<div class="radio">${[12, 24].map((n) => `<label><input type="radio" name="nb" value="${n}" ${n === 24 ? "checked" : ""}> ${n} cibles</label>`).join("")}<label><input type="radio" name="nb" value="autre"> Autre</label></div>
          <input type="number" inputmode="numeric" min="1" max="48" name="nbAutre" placeholder="Nombre de cibles" hidden></div>
        <div class="f" id="cp-dist" ${fed0 === "UFOLEP" ? "hidden" : ""}>Distances<div class="radio"><label><input type="radio" name="connues" value="1" checked> Connues</label><label><input type="radio" name="connues" value="0"> Inconnues</label><label><input type="radio" name="connues" value="mixte"> Mixtes</label></div>
          <span class="tirline">Mixtes : tu indiques pour chaque cible si la distance est connue ou inconnue.</span></div>
        <div class="f">Piquet<div class="radio" id="cp-pq">${pqHtml(fed0)}</div><span class="tirline" id="cp-pqa">${aideP(fed0)}</span></div>
        <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Commencer le parcours</button></div></form></div>`;
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) fermer(); }));
      const f = el.querySelector("#cp-set");
      let fedV = fed0;
      f.addEventListener("change", (ev) => {
        f.nbAutre.hidden = f.nb.value !== "autre";
        if (ev.target.name === "fed" && f.fed.value !== fedV) { fedV = f.fed.value; el.querySelector("#cp-pq").innerHTML = pqHtml(fedV); el.querySelector("#cp-pqa").innerHTML = aideP(fedV); el.querySelector("#cp-dist").hidden = fedV === "UFOLEP"; }
      });
      f.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const nb = f.nb.value === "autre" ? Math.round(Number(f.nbAutre.value)) : Number(f.nb.value);
        if (!(nb >= 1 && nb <= 48)) { f.nbAutre.focus(); return; }
        const fed = f.fed.value, cn = fed === "UFOLEP" ? true : f.connues.value === "mixte" ? "mixte" : f.connues.value === "1";
        t = { id: o.id || "t" + Date.now().toString(36), type: "compte", discipline: "campagne", federation: fed, distance: "", blason: "Campagne", fpv: 3, nbVolees: nb, mode: "fleches", volees: [],
          campagne: { piquet: f.piquet.value, connues: cn, cibles: [] } };
        i = 0; garder(); parcours();
      });
    }
    function parcours() {
      const cb = t.campagne.cibles, p = t.campagne.piquet;
      const c = cb[i] || (cb[i] = uf(t) ? ufCible(i, p) : { b: (cb[i - 1] || {}).b || 40, d: "", ...(t.campagne.connues === "mixte" ? { i: !!(cb[i - 1] || {}).i } : {}) }), v = t.volees[i] || (t.volees[i] = []);
      const st = stats(t), N = t.nbVolees, cn = !inconnue(t, i), mx = t.campagne.connues === "mixte";
      const sug = cn && !uf(t) ? aide(p, true, c.b) : null, pl = !cn && !uf(t) ? plage(p, c.b) : null;
      el.innerHTML = `<div class="sheet-bg"><div class="sheet cp-sheet" role="dialog" aria-label="Parcours campagne">
        <div class="bar"><b style="font-size:1.2rem">Cible ${i + 1} / ${N}</b><span class="grow"></span><span class="dot" style="background:${pqCoul(p)}" title="Piquet ${pqNom(p)}"></span><span class="tirline">${uf(t) ? "UFOLEP" : "FFTA"} · piquet ${pqNom(p).toLowerCase()} · ${modeDist(t)}</span></div>
        <div class="score"><b>${st.total}</b><span>pts · ${st.cibles} cible${st.cibles > 1 ? "s" : ""} · ${st.ca} × ${st.la} · ${st.cb} × ${st.lb}</span></div>
        ${vueFeuille ? feuille(t, { clic: true, courante: i }) + `<span class="tirline">Touche une cible pour la corriger.</span>` : `
        <div class="f">Blason<div class="seg-mode" role="group">${BLASONS.map((b) => `<button type="button" data-cb="${b}" aria-pressed="${c.b === b}">${b} cm</button>`).join("")}</div></div>
        ${mx ? `<div class="f">Cette cible<div class="seg-mode" role="group"><button type="button" data-ci="0" aria-pressed="${cn}">Distance connue</button><button type="button" data-ci="1" aria-pressed="${!cn}">Distance inconnue</button></div></div>` : ""}
        <label class="f">Distance de la cible (m)${cn ? "" : " — estimée"}<input type="number" inputmode="decimal" min="0" max="80" step="0.5" id="cp-d" value="${esc(c.d)}" placeholder="${pl ? pl[0] + " à " + pl[1] : "facultatif"}"></label>
        ${sug && !uf(t) ? `<div class="chips">${[...new Set(sug)].map((d) => `<button type="button" class="chip" data-cd="${d}" aria-pressed="${String(c.d) === String(d)}">${d} m</button>`).join("")}</div><span class="tirline">Distances du piquet ${pqNom(p).toLowerCase()} pour un blason de ${c.b} cm (règlement FFTA).</span>` : pl ? `<span class="tirline">Piquet ${pqNom(p).toLowerCase()}, blason de ${c.b} cm : entre ${pl[0]} et ${pl[1]} m.</span>` : uf(t) ? `<span class="tirline">Blason et distance repris de l'exemple de parcours du règlement UFOLEP (cible ${(i % 12) + 1}) : corrige-les si ton parcours est différent.</span>` : ""}
        ${o.impacts !== false ? `<div class="seg-mode" role="group" aria-label="Façon de noter"><button type="button" data-cmode="touches" aria-pressed="${!t.campagne.surCible}">Touches</button><button type="button" data-cmode="cible" aria-pressed="${!!t.campagne.surCible}">Sur la cible</button></div>` : ""}
        ${t.campagne.surCible && o.impacts !== false ? `${blasonSvg(c.imp || [], { attr: 'data-cblason', dernier: true })}<span class="tirline">Touche le blason là où la flèche s'est plantée (en dehors = manquée).</span>` : ""}
        <div class="cp-fl" style="display:flex;gap:8px;justify-content:center">${[0, 1, 2].map((k) => `<span class="key ${v[k] !== undefined ? kcls(v[k]) : "k-miss"}" style="display:grid;place-items:center;width:64px;min-height:56px">${v[k] ?? "·"}</span>`).join("")}</div>
        <div class="pad" ${t.campagne.surCible && o.impacts !== false ? "hidden" : ""} style="grid-template-columns:repeat(${keysDe(t).length},minmax(0,1fr))">${keysDe(t).map((k) => `<button type="button" class="key ${kcls(k)}" data-ck="${k}" ${v.length >= 3 ? "disabled" : ""} aria-label="Flèche ${k === "M" ? "manquée" : k}">${k}</button>`).join("")}</div>`}
        <div style="display:grid;grid-template-columns:auto 1fr 1fr auto;gap:8px"><button type="button" class="btn" data-cnav="-1" ${i ? "" : "disabled"} aria-label="Cible précédente">‹</button><button type="button" class="btn" data-cundo ${v.length || i ? "" : "disabled"}>↶ Annuler</button>
          <button type="button" class="btn" data-cfeuille>${vueFeuille ? "Saisie" : "Feuille de marque"}</button><button type="button" class="btn" data-cnav="1" ${i < N - 1 ? "" : "disabled"} aria-label="Cible suivante">›</button></div>
        <div class="acts"><button type="button" class="btn danger left" data-cabandon>${o.tir ? "Annuler les modifications" : "Abandonner"}</button><button type="button" class="btn" data-cquit>Plus tard</button><button type="button" class="btn primary" data-cfin ${st.n ? "" : "disabled"}>${st.cibles >= N ? "Enregistrer le parcours" : "Terminer ici"}</button></div>
        <span class="tirline">« Terminer ici » enregistre le parcours avec les cibles déjà tirées. ${o.cle ? "« Plus tard » garde la saisie sur cet appareil pour la reprendre. " : ""}« ${o.tir ? "Annuler les modifications" : "Abandonner"} » ${o.tir ? "ferme sans rien changer" : "efface ce parcours"}.</span></div></div>`;
      const dIn = el.querySelector("#cp-d"); if (dIn) dIn.addEventListener("input", () => { c.d = dIn.value; garder(); });
      const avancer = () => { garder(); if (v.length >= 3 && i < N - 1) { parcours(); setTimeout(() => { if (!ferme && t.volees[i] === v) { i++; parcours(); } }, 450); return; } parcours(); };
      el.querySelector("[data-cblason]")?.addEventListener("click", (ev) => {
        if (v.length >= 3) return; const sv = ev.currentTarget, pt = sv.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const q = pt.matrixTransform(sv.getScreenCTM().inverse()), x = (q.x - 250) / R0, y = (q.y - 250) / R0;
        c.imp = c.imp || []; c.imp[v.length] = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]; v.push(valeurA(Math.hypot(x, y), uf(t))); avancer();
      });
      el.querySelector(".cp-sheet").addEventListener("click", (ev) => {
        const b = ev.target.closest("button,[data-cc]"); if (!b) return;
        if (b.dataset.cmode) { t.campagne.surCible = b.dataset.cmode === "cible"; garder(); return parcours(); }
        if (b.dataset.cb) { c.b = Number(b.dataset.cb); garder(); return parcours(); }
        if (b.dataset.ci) { c.i = b.dataset.ci === "1"; garder(); return parcours(); }
        if (b.dataset.cd) { c.d = b.dataset.cd; garder(); return parcours(); }
        if (b.dataset.cc != null) { i = Number(b.dataset.cc); vueFeuille = false; return parcours(); }
        if (b.dataset.ck) { if (v.length >= 3) return; if (c.imp) c.imp[v.length] = null; v.push(b.dataset.ck); return avancer(); }
        if (b.hasAttribute("data-cundo")) { const cut = (cc, vv) => { vv.pop(); if (cc.imp) cc.imp.length = vv.length; }; if (v.length) cut(c, v); else if (i) { i--; cut(cb[i] || {}, t.volees[i]); } garder(); return parcours(); }
        if (b.dataset.cnav) { i = Math.min(N - 1, Math.max(0, i + Number(b.dataset.cnav))); return parcours(); }
        if (b.hasAttribute("data-cfeuille")) { vueFeuille = !vueFeuille; return parcours(); }
        if (b.hasAttribute("data-cabandon")) {
          // deux appuis : le premier demande confirmation
          if (!b.dataset.sur) { b.dataset.sur = "1"; b.textContent = o.tir ? "Sûr ? Rien ne sera changé" : "Sûr ? Le parcours sera effacé"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sur; b.textContent = o.tir ? "Annuler les modifications" : "Abandonner"; } }, 4000); return; }
          oublier(); fermer(); if (o.surFermer) o.surFermer(); return;
        }
        if (b.hasAttribute("data-cquit")) { garder(); fermer(); if (o.surFermer) o.surFermer(); return; }
        if (b.hasAttribute("data-cfin")) {
          while (t.volees.length && !t.volees[t.volees.length - 1].length) { t.volees.pop(); t.campagne.cibles.length = Math.min(t.campagne.cibles.length, t.volees.length); }
          const r = JSON.parse(JSON.stringify(t)); oublier(); fermer(); fini(r);
        }
      });
    }
    if (t && t.campagne) parcours(); else reglage();
  }
  const enCours = (cle) => { try { return !!localStorage.getItem("carnet-campagne:" + cle); } catch (e) { return false; } };
  return { ouvert, blasonSvg, tendance, ouVont, piquet, piquetUf, piquetsDe, stats, feuille, resume, libelle, saisir, enCours, est, val, PIQUETS, PIQUETS_UF, CONNUES, INCONNUES };
})();
// V.1.10 : run-archery (guide FFTA) — course en boucles + tirs sur 4 cibles à 18 m ; chaque cible manquée = une boucle de pénalité.
// Ouvert archer par archer par l'entraîneur (fiche › espace.run) ; l'archer peut le demander (script 11).
// Le tir est rangé avec les autres : t.discipline = "run", t.run = { format, boucles, long, penal, dist, cibles, fleches, positions, tirs: [{ touchees, fleches }], segs: [ms…], manuel, temps }.
window.CarnetRun = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const FORMATS = {
    sprint: { nom: "Sprint", boucles: 3, long: 400, positions: ["debout", "genou"], cibles: 4, fleches: 6, penal: 60, dist: 18, aide: "3 boucles de 400 m, 2 tirs (debout puis à genou), 4 cibles avec 6 flèches au plus, pénalité de 60 m par cible manquée." },
    "4k": { nom: "4K", boucles: 4, long: 1000, positions: ["debout", "genou", "debout"], cibles: 4, fleches: 4, penal: 150, dist: 18, aide: "4 boucles de 1000 m, 3 tirs (debout, à genou, debout), 4 flèches sur 4 cibles, pénalité de 150 m par cible manquée." },
    kids: { nom: "Kids (moins de 15 ans)", boucles: 3, long: 250, positions: ["debout", "debout"], cibles: 4, fleches: 4, penal: 35, dist: 12, aide: "3 boucles de 250 m, 2 tirs debout à 12 m, 4 flèches sur 4 cibles, pénalité de 35 m par cible manquée." },
    libre: { nom: "Entraînement libre", boucles: 3, long: 400, positions: ["debout", "genou"], cibles: 4, fleches: 6, penal: 60, dist: 18, aide: "Tu choisis le nombre de boucles, la longueur, les tirs et la pénalité." },
  };
  const POS = { debout: "debout", genou: "à genou" };
  const est = (t) => !!(t && t.run);
  // Les 4 cibles à abattre (16 cm, centre de 3 cm) ; un impact = [cible 0..3, x, y] avec x, y rapportés au rayon de la cible
  const DR = 70, DX = (k) => 100 + k * 200;
  function disquesSvg(imps = [], n = 4, attr = "") {
    const touch = new Set(imps.filter((p) => p && Math.hypot(p[1], p[2]) <= 1).map((p) => p[0]));
    const d = Array.from({ length: n }, (_, k) => `<circle cx="${DX(k)}" cy="110" r="${DR}" fill="${touch.has(k) ? "#F8FAFC" : "#1E293B"}" stroke="${touch.has(k) ? "#22C55E" : "#475569"}" stroke-width="${touch.has(k) ? 6 : 2}"/><circle cx="${DX(k)}" cy="110" r="${DR * 3 / 16}" fill="${touch.has(k) ? "#CBD5E1" : "#334155"}"/><text x="${DX(k)}" y="205" text-anchor="middle" font-size="22" fill="#94A3B8">${k + 1}</text>`).join("");
    const pts = imps.filter(Boolean).map(([k, x, y], i) => `<circle cx="${DX(k) + x * DR}" cy="${110 + y * DR}" r="9" fill="#06B6D4" stroke="#0B0F19" stroke-width="2"/><text x="${DX(k) + x * DR}" y="${110 + y * DR + 5}" text-anchor="middle" font-size="12" font-weight="700" fill="#0B0F19">${i + 1}</text>`).join("");
    return `<svg viewBox="0 0 ${n * 200} 220" ${attr} style="width:100%;height:auto;display:block;touch-action:manipulation;${attr ? "cursor:crosshair" : ""}" role="img" aria-label="Les ${n} cibles"><rect width="${n * 200}" height="220" rx="14" fill="#0F172A"/>${d}${pts}</svg>`;
  }
  const touchees = (imps) => new Set(imps.filter((p) => p && Math.hypot(p[1], p[2]) <= 1).map((p) => p[0])).size;
  // placement dans un conteneur : une cible à la fois, en grand (comme le blason des autres tirs) ; ok({ imp, touchees, fleches })
  function placer(box, r, x0, ok) {
    let imps = (x0?.imp || []).slice(), cur = 0;
    const touche = (k) => imps.some((p) => p && p[0] === k && Math.hypot(p[1], p[2]) <= 1);
    const BR = 150;
    const dessiner = () => {
      const t = touche(cur), pts = imps.map((p, i) => (p && p[0] === cur ? `<circle cx="${200 + p[1] * BR}" cy="${200 + p[2] * BR}" r="14" fill="#06B6D4" stroke="#0B0F19" stroke-width="3"/><text x="${200 + p[1] * BR}" y="${200 + p[2] * BR + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="#0B0F19">${i + 1}</text>` : "")).join("");
      box.innerHTML = `<div class="card" style="gap:10px;padding:10px">
        <div class="f">Cible<div class="seg-mode" role="group" aria-label="Cible" style="width:100%;display:grid;grid-template-columns:repeat(${r.cibles},1fr)">${Array.from({ length: r.cibles }, (_, k) => `<button type="button" data-rpk="${k}" aria-pressed="${k === cur}" aria-label="Cible ${k + 1}${touche(k) ? ", touchée" : ""}" style="${touche(k) ? "box-shadow:inset 0 -4px 0 #22C55E" : ""}">${k + 1}${touche(k) ? " ✓" : ""}</button>`).join("")}</div></div>
        <svg viewBox="0 0 400 400" data-rdisq style="width:min(100%,420px);height:auto;display:block;margin:0 auto;touch-action:manipulation;cursor:crosshair" role="img" aria-label="Cible ${cur + 1}"><rect width="400" height="400" rx="18" fill="#0F172A"/>
          <circle cx="200" cy="200" r="${BR}" fill="${t ? "#F8FAFC" : "#1E293B"}" stroke="${t ? "#22C55E" : "#64748B"}" stroke-width="${t ? 8 : 3}"/><circle cx="200" cy="200" r="${(BR * 3) / 16}" fill="${t ? "#CBD5E1" : "#334155"}"/><path d="M192 200h16M200 192v16" stroke="#94A3B8" stroke-width="2"/>${pts}</svg>
        <div class="bar"><span class="tirline">${imps.length}/${r.fleches} flèche${imps.length > 1 ? "s" : ""} · ${touchees(imps)} cible${touchees(imps) > 1 ? "s" : ""} touchée${touchees(imps) > 1 ? "s" : ""}</span><span class="grow"></span>
          <button type="button" class="btn" data-rpundo ${imps.length ? "" : "disabled"}>↶ Annuler</button><button type="button" class="btn primary" data-rpok>OK</button></div>
        <span class="tirline">Choisis la cible visée (1 à ${r.cibles}), puis touche là où la flèche est passée : sur la cible (elle tombe) ou à côté.</span></div>`;
      box.querySelectorAll("[data-rpk]").forEach((b) => b.addEventListener("click", () => { cur = Number(b.dataset.rpk); dessiner(); }));
      box.querySelector("[data-rdisq]").addEventListener("click", (ev) => {
        if (imps.length >= r.fleches) return; const sv = ev.currentTarget, pt = sv.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const q = pt.matrixTransform(sv.getScreenCTM().inverse()), x = Math.round(((q.x - 200) / BR) * 100) / 100, y = Math.round(((q.y - 200) / BR) * 100) / 100;
        imps.push([cur, x, y]); dessiner();
      });
      box.querySelector("[data-rpundo]").addEventListener("click", () => { const p = imps.pop(); if (p) cur = p[0]; dessiner(); });
      box.querySelector("[data-rpok]").addEventListener("click", () => ok({ imp: imps, touchees: touchees(imps), fleches: Math.max(imps.length, 1) }));
    };
    dessiner();
  }
  function ouVont(t) {
    const imps = (t.run?.tirs || []).flatMap((x) => x.imp || []); if (!imps.length) return "";
    const rel = imps.map(([, x, y]) => [x, y]), tc = window.CarnetCampagne?.tendance(rel) || "";
    const pts = rel.map(([x, y]) => `<circle cx="${120 + x * 90}" cy="${120 + y * 90}" r="7" fill="${Math.hypot(x, y) <= 1 ? "#06B6D4" : "#EF4444"}" stroke="#0B0F19" stroke-width="2"/>`).join("");
    return `<div class="card" style="gap:8px"><b>Où vont les flèches</b><svg viewBox="0 0 240 240" style="width:min(100%,260px);height:auto;display:block;margin:0 auto" role="img" aria-label="Impacts ramenés sur une cible"><rect width="240" height="240" rx="14" fill="#0F172A"/><circle cx="120" cy="120" r="90" fill="#F8FAFC"/><circle cx="120" cy="120" r="17" fill="#CBD5E1"/>${pts}</svg>
      <span class="tirline">${imps.length} flèche${imps.length > 1 ? "s" : ""} placée${imps.length > 1 ? "s" : ""}, ramenées sur une seule cible (en rouge : à côté). ${tc}</span></div>`;
  }
  const ouvert = (a) => a?.espace?.run === true; // ouvert par l'entraîneur sur la fiche de l'archer
  // affichage d'un temps : centièmes s'il y en a (ex. 14:58,40), sinon dixièmes sous 10 min
  const mmss = (ms) => { if (ms == null || !isFinite(ms)) return "—"; const c = Math.round(Math.max(0, ms) / 10), m = Math.floor(c / 6000), sec = Math.floor((c % 6000) / 100), cc = c % 100;
    return `${m}:${String(sec).padStart(2, "0")}${cc % 10 ? "," + String(cc).padStart(2, "0") : c < 60000 || cc ? "," + Math.floor(cc / 10) : ""}`; };
  const vif = (ms) => mmss(Math.floor(ms / 100) * 100); // chrono qui tourne : au dixième
  // V.1.10 : « Mes points à vérifier avant de tirer » (ceux de l'entraîneur, puis ceux de l'archer)
  const pointsHtml = (p, ouvert, ctx) => (window.CarnetPoints ? window.CarnetPoints.html(p, ctx || { disc: "run", dist: 18 }, ouvert) : "");
  // accepte 12:45, 12.45, 12,45 ou 12 45 (minutes puis secondes : le clavier chiffres du téléphone n'a pas les deux-points), 45 ou 45,3 (secondes)
  const lireTemps = (x) => { const y = String(x || "").trim(), d = y.match(/^(\d+)[.,\s](\d{2})(?:[.,](\d{1,2}))?$/); if (d) return ((Number(d[1]) * 60) + Number(d[2])) * 1000 + Number((d[3] || "0").padEnd(2, "0")) * 10; const m = String(x || "").trim().match(/^(?:(\d+)[:h'])?(\d{1,2})(?:[,.](\d))?$/) || String(x || "").trim().match(/^(\d+)[:'](\d{1,2})(?:[:'"](\d{1,2}))?$/); if (!m) return null; return ((Number(m[1] || 0) * 60) + Number(m[2])) * 1000 + Number(m[3] || 0) * 100; };
  // étapes : course 1, tir 1, course 2, tir 2… dernière course jusqu'à l'arrivée
  const etapes = (r) => { const l = []; for (let k = 0; k < r.boucles; k++) { l.push({ k: "course", n: k }); if (k < r.positions.length) l.push({ k: "tir", n: k }); } return l; };
  function stats(t) {
    const r = t.run || {}, tirs = r.tirs || [], touchees = tirs.reduce((s, x) => s + (Number(x.touchees) || 0), 0), cibles = tirs.length * (r.cibles || 4);
    const segs = r.segs || [], et = etapes(r), tps = (k) => segs.reduce((s, ms, i) => s + (et[i]?.k === k ? ms : 0), 0), nTir = segs.filter((_, i) => et[i]?.k === "tir").length;
    return { temps: r.temps ?? (segs.length ? segs.reduce((s, x) => s + x, 0) : null), touchees, cibles, penal: cibles - touchees, fleches: tirs.reduce((s, x) => s + (Number(x.fleches) || 0), 0),
      course: tps("course") || null, tir: tps("tir") || null, tirMoyen: nTir ? tps("tir") / nTir : null, fini: !!r.fini };
  }
  const libelle = (t) => `Run-archery · ${FORMATS[t.run?.format]?.nom || "libre"} · ${t.run?.boucles} × ${t.run?.long} m${t.run?.cible ? ` · cible ${t.run.cible}` : ""}`;
  const resume = (t) => { const s = stats(t); return `${mmss(s.temps)} · ${s.touchees}/${s.cibles} cibles · ${s.penal} pénalité${s.penal > 1 ? "s" : ""}`; };
  function feuille(t) {
    const r = t.run || {}, segs = r.segs || [], et = etapes(r), s = stats(t);
    const rows = et.map((e, i) => {
      const tir = e.k === "tir" ? (r.tirs || [])[e.n] : null, prev = e.k === "course" && e.n > 0 ? (r.tirs || [])[e.n - 1] : null, pen = prev ? (r.cibles || 4) - (Number(prev.touchees) || 0) : 0;
      return `<tr><th style="text-align:left">${e.k === "course" ? `🏃 Boucle ${e.n + 1}${e.n === r.boucles - 1 ? " → arrivée" : ""}` : `🎯 Tir ${e.n + 1} (${POS[r.positions[e.n]] || ""})`}</th>
        <td>${segs[i] != null ? mmss(segs[i]) : r.manuel || !segs.length ? "" : "—"}</td>
        <td style="text-align:left">${tir ? `<b>${tir.touchees ?? "?"}/${r.cibles}</b> touchée${tir.touchees > 1 ? "s" : ""} · ${tir.fleches ?? "?"} flèche${tir.fleches > 1 ? "s" : ""}` : pen ? `dont ${pen} boucle${pen > 1 ? "s" : ""} de pénalité (${pen * r.penal} m)` : ""}</td></tr>`;
    }).join("");
    return `<div class="scroll"><table class="vol run-feuille"><thead><tr><th style="text-align:left">Étape</th><th>Temps</th><th style="text-align:left">Détail</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><th style="text-align:left">Total</th><td class="vs">${mmss(s.temps)}</td><td style="text-align:left"><b>${s.touchees}/${s.cibles}</b> cibles · ${s.penal} pénalité${s.penal > 1 ? "s" : ""}${s.tirMoyen ? ` · tir moyen ${mmss(s.tirMoyen)}` : ""}</td></tr></tfoot></table></div>`;
  }
  // o = { tir (à reprendre), cle (brouillon), titre, kids (proposer le format Kids), surFermer } ; fini(tir) à l'enregistrement
  function saisir(o, fini) {
    const el = document.querySelector("#sheet"), LSK = o.cle ? "carnet-run:" + o.cle : null;
    const lire = () => { try { return LSK ? JSON.parse(localStorage.getItem(LSK) || "null") : null; } catch (e) { return null; } };
    const garder = () => { try { if (LSK) localStorage.setItem(LSK, JSON.stringify(o.groupe ? { groupe: G } : t)); } catch (e) { /* rien */ } };
    const oublier = () => { try { if (LSK) localStorage.removeItem(LSK); } catch (e) { /* rien */ } };
    let t = o.tir ? JSON.parse(JSON.stringify(o.tir)) : lire(), tick = null, ferme = false, G = null;
    if (t && t.groupe) { G = o.groupe ? t.groupe : null; t = null; }
    const fermer = () => { ferme = true; clearInterval(tick); el.innerHTML = ""; };
    const quitter = () => { fermer(); if (o.surFermer) o.surFermer(); };
    const enregistrer = () => { const r = JSON.parse(JSON.stringify(t)); oublier(); fermer(); fini(r); };
    const sheet = (h) => { el.innerHTML = `<div class="sheet-bg"><div class="sheet run-sheet" role="dialog" aria-label="Run-archery">${h}</div></div>`; return el.querySelector(".run-sheet"); };
    function reglage() {
      const f0 = o.kids ? "kids" : "sprint";
      const box = sheet(`<h3>${esc(o.titre || "Run-archery")}</h3>${pointsHtml(o.points, true, { disc: "run", dist: o.kids ? 12 : 18 })}<form id="run-set" style="display:grid;gap:12px">
        <div class="f">Format<div class="radio">${Object.entries(FORMATS).map(([k, v]) => `<label><input type="radio" name="format" value="${k}" ${k === f0 ? "checked" : ""}> ${esc(v.nom)}</label>`).join("")}</div><span class="tirline" id="run-aide">${esc(FORMATS[f0].aide)}</span></div>
        <div class="grid3" id="run-libre" hidden><label class="f">Boucles<input type="number" name="boucles" min="1" max="10" value="3"></label><label class="f">Longueur (m)<input type="number" name="long" min="50" max="3000" step="50" value="400"></label>
          <label class="f">Tirs<input type="number" name="ntirs" min="1" max="6" value="2"></label><label class="f">Pénalité (m)<input type="number" name="penal" min="0" max="500" step="5" value="60"></label><label class="f">Flèches par tir<input type="number" name="fleches" min="1" max="8" value="6"></label></div>
        ${o.groupe ? `<div class="f">Archers<div class="checks">${o.groupe.map((a) => `<label><input type="checkbox" name="ar" value="${esc(a.id)}" checked>${esc(a.nom)}</label>`).join("")}</div></div>` : `<div class="f">Comment noter<div class="radio"><label><input type="radio" name="manuel" value="0" checked> ${o.simple ? "Chrono pendant le run, les tirs à l'arrivée" : "Avec le chrono de l'appli"}</label><label><input type="radio" name="manuel" value="1"> Saisir le temps après</label></div></div>`}
        <div class="acts"><button type="button" class="btn" data-rquit>Annuler</button><button class="btn primary">Continuer</button></div></form>`);
      const f = box.querySelector("#run-set");
      f.addEventListener("change", () => { box.querySelector("#run-aide").textContent = FORMATS[f.format.value].aide; box.querySelector("#run-libre").hidden = f.format.value !== "libre"; });
      box.querySelector("[data-rquit]").addEventListener("click", quitter);
      f.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const F = FORMATS[f.format.value], lib = f.format.value === "libre", nt = lib ? Math.max(1, Math.min(6, Number(f.ntirs.value) || 2)) : F.positions.length;
        const r = { format: f.format.value, boucles: lib ? Math.max(nt + 1, Math.min(10, Number(f.boucles.value) || 3)) : F.boucles, long: lib ? Number(f.long.value) || 400 : F.long, penal: lib ? Number(f.penal.value) || 0 : F.penal, dist: F.dist,
          cibles: F.cibles, fleches: lib ? Number(f.fleches.value) || 6 : F.fleches, positions: lib ? Array.from({ length: nt }, (_, k) => (k % 2 ? "genou" : "debout")) : [...F.positions], tirs: [], segs: [], manuel: !o.groupe && f.manuel.value === "1", simple: !!o.simple };
        if (o.groupe) { const ids = [...f.querySelectorAll("input[name=ar]:checked")].map((x) => x.value); if (!ids.length) return; G = { conf: r, depart: null, ordre: ids, a: Object.fromEntries(ids.map((id) => [id, { segs: [], tirs: [] }])) }; garder(); return groupe(); }
        t = { id: "r" + Date.now().toString(36), type: "compte", discipline: "run", federation: "FFTA", distance: String(r.dist), blason: "Run-archery", volees: [], run: r };
        garder(); r.manuel ? manuel() : r.simple ? simple() : chrono();
      });
    }
    // chrono : départ, puis un appui à chaque arrivée au pas de tir / départ du pas de tir
    function chrono() {
      const r = t.run, et = etapes(r), i = r.segs.length, e = et[i], fin = i >= et.length;
      const depuis = () => (r.depart ? Date.now() - r.depart - r.segs.reduce((s, x) => s + x, 0) : 0);
      const tirN = e?.k === "tir" ? r.tirs[e.n] || (r.tirs[e.n] = { touchees: null, fleches: r.fleches === 4 ? 4 : null }) : null;
      const penAvant = e?.k === "course" && e.n > 0 ? r.cibles - (Number(r.tirs[e.n - 1]?.touchees) || 0) : 0;
      const box = sheet(`<div class="bar"><b style="font-size:1.15rem">${esc(libelle(t))}</b></div>${pointsHtml(o.points, !t.run.depart, { disc: "run", dist: t.run.dist })}
        ${fin ? `<div class="ar-pts-big">${mmss(stats(t).temps)}<span>${esc(resume(t))}</span></div>${feuille(t)}` : `
        <div class="ar-pts-big"><span id="run-tot" style="font-size:3.2rem;font-weight:800;color:var(--accent)">${mmss(r.depart ? Date.now() - r.depart : 0)}</span><span>${!r.depart ? "Prêt ?" : e.k === "course" ? `🏃 Boucle ${e.n + 1} / ${r.boucles} · ${r.long} m${penAvant ? ` + ${penAvant} pénalité${penAvant > 1 ? "s" : ""} de ${r.penal} m` : ""}${e.n === r.boucles - 1 ? " → arrivée" : " → pas de tir"}` : `🎯 Tir ${e.n + 1} / ${r.positions.length} · ${POS[r.positions[e.n]]} · ${r.cibles} cibles à ${r.dist} m`}</span>
          ${r.depart ? `<small class="tirline">étape : <span id="run-seg">${vif(depuis())}</span></small>` : ""}</div>
        ${tirN ? `<div class="f">Cibles touchées<div class="seg-mode" role="group">${Array.from({ length: r.cibles + 1 }, (_, k) => `<button type="button" data-rt="${k}" aria-pressed="${tirN.touchees === k}">${k}</button>`).join("")}</div></div>
          <div class="f">Flèches tirées<div class="seg-mode" role="group">${Array.from({ length: r.fleches }, (_, k) => k + 1).map((k) => `<button type="button" data-rf="${k}" aria-pressed="${tirN.fleches === k}">${k}</button>`).join("")}</div></div>
          ${tirN.touchees != null && tirN.touchees < r.cibles ? `<p class="notice">${r.cibles - tirN.touchees} boucle${r.cibles - tirN.touchees > 1 ? "s" : ""} de pénalité de ${r.penal} m à faire en repartant.</p>` : ""}` : ""}
        <button type="button" class="btn primary" data-rgo style="min-height:72px;font-size:1.3rem" ${tirN && tirN.touchees == null ? "disabled" : ""}>${!r.depart ? "▶ Départ" : e.k === "course" ? (e.n === r.boucles - 1 ? "🏁 Arrivée" : "Arrivé au pas de tir") : "Repartir"}</button>`}
        <div class="bar">${i || r.depart ? `<button type="button" class="btn" data-rundo>↶ Annuler la dernière étape</button>` : ""}<span class="grow"></span></div>
        <div class="acts"><button type="button" class="btn danger left" data-rab>${o.tir ? "Annuler les modifications" : "Abandonner"}</button>${fin ? "" : `<button type="button" class="btn" data-rquit>Plus tard</button>`}<button type="button" class="btn ${fin ? "primary" : ""}" data-rfin ${r.segs.length || fin ? "" : "disabled"}>${fin ? "Enregistrer" : "Arrêter ici"}</button></div>
        <span class="tirline">${o.cle && !fin ? "Le chrono continue même si tu fermes : « Plus tard » le retrouve. " : ""}Une boucle de pénalité par cible manquée, comptée dans le temps de la boucle suivante.</span>`);
      clearInterval(tick);
      if (r.depart && !fin) tick = setInterval(() => { if (ferme) return clearInterval(tick); const a = box.querySelector("#run-tot"), b = box.querySelector("#run-seg"); if (a) a.textContent = vif(Date.now() - r.depart); if (b) b.textContent = vif(depuis()); }, 100);
      box.addEventListener("click", (ev) => {
        const b = ev.target.closest("button"); if (!b) return;
        if (b.dataset.rt) { tirN.touchees = Number(b.dataset.rt); if (tirN.fleches == null && r.fleches === r.cibles) tirN.fleches = r.cibles; garder(); return chrono(); }
        if (b.dataset.rf) { tirN.fleches = Number(b.dataset.rf); garder(); return chrono(); }
        if (b.hasAttribute("data-rgo")) { if (!r.depart) r.depart = Date.now(); else { r.segs.push(depuis()); if (r.segs.length >= et.length) { r.fini = true; r.temps = r.segs.reduce((s, x) => s + x, 0); } } garder(); return chrono(); }
        if (b.hasAttribute("data-rundo")) { if (r.segs.length) { const k = r.segs.length - 1; r.segs.pop(); r.fini = false; delete r.temps; if (et[k + 1]?.k === "tir") r.tirs.length = Math.min(r.tirs.length, et[k + 1].n); } else delete r.depart; garder(); return chrono(); }
        if (b.hasAttribute("data-rab")) return abandon(b);
        if (b.hasAttribute("data-rquit")) { garder(); return quitter(); }
        if (b.hasAttribute("data-rfin")) { if (!r.fini) r.temps = r.segs.reduce((s, x) => s + x, 0); r.tirs = r.tirs.filter((x) => x && x.touchees != null); enregistrer(); }
      });
    }
    function simple() {
      const r = t.run;
      const box = sheet(`<div class="bar"><b style="font-size:1.15rem">${esc(libelle(t))}</b></div>${pointsHtml(o.points, !t.run.depart, { disc: "run", dist: t.run.dist })}
        <div class="ar-pts-big"><span id="run-tot" style="font-size:3.6rem;font-weight:800;color:var(--accent)">${mmss(r.depart ? Date.now() - r.depart : 0)}</span><span>${r.depart ? "Bon run ! Le chrono tourne, tu noteras tes tirs à l'arrivée." : `${r.boucles} boucles de ${r.long} m · ${r.positions.length} tirs · ${r.penal} m de pénalité par cible manquée`}</span></div>
        <button type="button" class="btn primary" data-sgo style="min-height:96px;font-size:1.5rem">${r.depart ? "🏁 Arrivée" : "▶ Départ"}</button>
        <div class="acts"><button type="button" class="btn danger left" data-rab>Abandonner</button><button type="button" class="btn" data-rquit>Plus tard</button></div>
        <span class="tirline">${r.depart ? "Le chrono continue même si tu fermes l'appli ou éteins l'écran." : "Appuie sur Départ au moment de partir."}</span>`);
      clearInterval(tick);
      if (r.depart) tick = setInterval(() => { if (ferme) return clearInterval(tick); const a = box.querySelector("#run-tot"); if (a) a.textContent = vif(Date.now() - r.depart); }, 100);
      box.addEventListener("click", (ev) => {
        const b = ev.target.closest("button"); if (!b) return;
        if (b.hasAttribute("data-sgo")) { if (!r.depart) { r.depart = Date.now(); garder(); return simple(); } r.temps = Date.now() - r.depart; r.arrive = true; clearInterval(tick); garder(); return manuel(); }
        if (b.hasAttribute("data-rab")) return abandon(b);
        if (b.hasAttribute("data-rquit")) { garder(); return quitter(); }
      });
    }
    // 3) entraîneur : plusieurs archers en même temps, départ groupé, chacun avance à son rythme.
    //    Au pas de tir on ne touche que « Repartir » ; les cibles touchées se notent ensuite, cible (couloir) par cible.
    function groupe() {
      const r = G.conf, et = etapes(r), now = Date.now(), nom = (id) => (o.groupe.find((a) => a.id === id) || {}).nom || "?";
      G.cible = G.cible || Object.fromEntries(G.ordre.map((id, k) => [id, k + 1]));
      const aNoter = () => G.ordre.flatMap((id) => G.a[id].tirs.map((x, n) => (x && x.touchees == null ? { id, n } : null)).filter(Boolean));
      const finiA = (A) => A.segs.length >= et.length || A.stop;
      const carte = (id) => {
        const A = G.a[id], i = A.segs.length, e = et[i], fin = finiA(A), tot = fin ? A.segs.reduce((s, x) => s + x, 0) : G.depart ? now - G.depart : 0;
        const prev = e?.k === "course" && e.n > 0 ? A.tirs[e.n - 1] : null, pen = prev && prev.touchees != null ? r.cibles - prev.touchees : null;
        return `<div class="card run-g" data-g="${esc(id)}" style="gap:8px;${fin ? "opacity:.75" : ""}"><div class="bar"><b>${esc(nom(id))}</b>
            ${G.depart ? `<span class="tag">cible ${G.cible[id]}</span>` : `<label class="tirline" style="display:flex;gap:6px;align-items:center">cible <input type="number" min="1" max="40" data-gcible value="${G.cible[id]}" style="width:64px;padding:4px 6px"></label>`}
            <span class="grow"></span><b style="font-size:1.4rem;font-variant-numeric:tabular-nums" ${fin ? "" : `data-gt="${esc(id)}"`}>${mmss(tot)}</b></div>
          <span class="tirline">${fin ? "🏁 Arrivé" : !G.depart ? "Prêt" : e.k === "course" ? `🏃 Boucle ${e.n + 1}/${r.boucles}${prev ? pen == null ? " (pénalités : tir à noter)" : pen ? ` (+${pen} pénalité${pen > 1 ? "s" : ""})` : "" : ""}` : `🎯 Au pas de tir · tir ${e.n + 1} · ${POS[r.positions[e.n]]}`}</span>
          ${G.depart && !fin ? `<div class="bar"><button type="button" class="btn primary grow" data-gnext style="min-height:56px;font-size:1.1rem">${e.k === "course" ? (e.n === r.boucles - 1 ? "🏁 Arrivée" : "Au pas de tir") : "Repartir"}</button><button type="button" class="btn" data-gundo aria-label="Annuler la dernière étape de ${esc(nom(id))}">↶</button></div>` : G.depart && fin ? `<div class="bar"><span class="grow"></span><button type="button" class="btn" data-gundo>↶ Annuler l'arrivée</button></div>` : ""}</div>`;
      };
      const tous = G.depart && G.ordre.every((id) => finiA(G.a[id])), reste = aNoter();
      let corps;
      if (G.vue === "tirs") {
        // tirs à noter, rangés par cible
        const lignes = G.ordre.slice().sort((x, y) => G.cible[x] - G.cible[y] || nom(x).localeCompare(nom(y), "fr")).flatMap((id) => G.a[id].tirs.map((x, n) => (x ? { id, n, x } : null)).filter(Boolean));
        corps = `<div class="bar"><button type="button" class="btn ghost" data-gvue="chrono">← Chrono</button><span class="grow"></span><span class="tirline">${reste.length ? `${reste.length} tir${reste.length > 1 ? "s" : ""} à noter` : "Tous les tirs sont notés"}</span></div>
          ${G.fin && reste.length ? `<p class="notice">Il reste ${reste.length} tir${reste.length > 1 ? "s" : ""} à noter. Tu peux les noter maintenant ou enregistrer quand même (ils compteront comme non notés).</p>` : ""}
          ${lignes.length ? lignes.map(({ id, n, x }) => `<div class="card" data-g="${esc(id)}" data-gtir="${n}" style="gap:6px;${x.touchees != null ? "opacity:.8" : ""}"><div class="bar"><span class="tag">cible ${G.cible[id]}</span><b>${esc(nom(id))}</b><span class="grow"></span><span class="tirline">tir ${n + 1} · ${POS[r.positions[n]]}</span></div>
            <div class="seg-mode" role="group" aria-label="Cibles touchées">${Array.from({ length: r.cibles + 1 }, (_, k) => `<button type="button" data-gtc="${k}" aria-pressed="${x.touchees === k}">${k}</button>`).join("")}</div>
            ${r.fleches > r.cibles ? `<div class="seg-mode" role="group" aria-label="Flèches tirées"><small style="align-self:center;padding:0 6px">flèches</small>${Array.from({ length: r.fleches - r.cibles + 1 }, (_, k) => k + r.cibles).map((k) => `<button type="button" data-gfl="${k}" aria-pressed="${(x.fleches ?? r.cibles) === k}">${k}</button>`).join("")}</div>` : ""}
            <div class="bar"><button type="button" class="btn" data-gplace>🎯 ${x.imp?.length ? "Revoir les flèches" : "Placer les flèches"}</button></div><div data-gpbox></div></div>`).join("") : `<p class="notice">Aucun archer n'est encore reparti du pas de tir.</p>`}`;
      } else {
        corps = `${G.depart ? `<button type="button" class="btn" data-gvue="tirs" ${G.ordre.some((id) => G.a[id].tirs.length) ? "" : "disabled"}>🎯 Noter les tirs${reste.length ? ` (${reste.length} à noter)` : ""}</button>` : `<button type="button" class="btn primary" data-gdep style="min-height:72px;font-size:1.3rem">▶ Départ groupé (${G.ordre.length} archers)</button><span class="tirline">Indique la cible de chaque archer : tu noteras ses tirs cible par cible.</span>`}
          <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${G.ordre.map(carte).join("")}</div>`;
      }
      const box = sheet(`<div class="bar"><b style="font-size:1.15rem">${esc(o.titre || "Run-archery")} · ${esc(FORMATS[r.format]?.nom || "")}</b><span class="grow"></span>${G.depart ? `<b id="run-tot" style="font-variant-numeric:tabular-nums">${mmss(tous ? Math.max(...G.ordre.map((id) => G.a[id].segs.reduce((s, x) => s + x, 0))) : now - G.depart)}</b>` : ""}</div>
        ${corps}
        <div class="acts"><button type="button" class="btn danger left" data-rab>Abandonner</button><button type="button" class="btn" data-rquit>Plus tard</button><button type="button" class="btn ${tous && !reste.length ? "primary" : ""}" data-gfin ${G.ordre.some((id) => G.a[id].segs.length) ? "" : "disabled"}>${G.fin && reste.length ? "Enregistrer quand même" : tous ? "Enregistrer pour chacun" : "Arrêter et enregistrer"}</button></div>
        <span class="tirline">Au pas de tir, touche seulement « Repartir » : les cibles touchées se notent dans « Noter les tirs », quand tu as le temps. Le chrono continue si tu fermes : « Plus tard » le retrouve.</span>`);
      clearInterval(tick);
      if (G.depart && !tous) tick = setInterval(() => {
        if (ferme) return clearInterval(tick); const n = Date.now(), a = box.querySelector("#run-tot"); if (a) a.textContent = vif(n - G.depart);
        box.querySelectorAll("[data-gt]").forEach((x) => { x.textContent = vif(n - G.depart); });
      }, 100);
      box.addEventListener("change", (ev) => { const x = ev.target.closest("[data-gcible]"); if (!x) return; const g = x.closest("[data-g]"); G.cible[g.dataset.g] = Math.max(1, Number(x.value) || 1); garder(); });
      box.addEventListener("click", (ev) => {
        const b = ev.target.closest("button"); if (!b) return;
        if (b.hasAttribute("data-gdep")) { G.depart = Date.now(); garder(); return groupe(); }
        if (b.dataset.gvue) { G.vue = b.dataset.gvue; garder(); return groupe(); }
        if (b.hasAttribute("data-rab")) return abandon(b);
        if (b.hasAttribute("data-rquit")) { garder(); return quitter(); }
        if (b.hasAttribute("data-gfin")) {
          if (aNoter().length && !G.fin) { G.fin = true; G.vue = "tirs"; garder(); return groupe(); }
          const res = G.ordre.filter((id) => G.a[id].segs.length).map((id) => { const A = G.a[id], fini = A.segs.length >= et.length;
            return { id, tir: { id: "r" + Date.now().toString(36) + id.slice(-3), type: "compte", discipline: "run", federation: "FFTA", distance: String(r.dist), blason: "Run-archery", volees: [],
              run: { ...JSON.parse(JSON.stringify(r)), cible: G.cible[id], segs: A.segs, tirs: A.tirs.filter((x) => x && x.touchees != null), fini, temps: A.segs.reduce((s, x) => s + x, 0) } } }; });
          oublier(); fermer(); fini(res); return;
        }
        const g = b.closest("[data-g]"); if (!g) return; const A = G.a[g.dataset.g];
        if (g.dataset.gtir != null && b.hasAttribute("data-gplace")) { const x = A.tirs[Number(g.dataset.gtir)]; placer(g.querySelector("[data-gpbox]"), r, x, (res) => { Object.assign(x, res, { fleches: Math.max(Math.min(r.fleches, res.fleches), r.cibles) }); garder(); groupe(); }); return; }
        if (g.dataset.gtir != null && (b.dataset.gtc || b.dataset.gfl)) { const x = A.tirs[Number(g.dataset.gtir)]; if (b.dataset.gtc) { x.touchees = Number(b.dataset.gtc); if (x.fleches == null) x.fleches = r.cibles; } if (b.dataset.gfl) x.fleches = Number(b.dataset.gfl); garder(); return groupe(); }
        const i = A.segs.length, e = et[i];
        if (b.hasAttribute("data-gnext")) { if (e?.k === "tir") A.tirs[e.n] = A.tirs[e.n] || { touchees: null, fleches: null }; A.segs.push(Date.now() - G.depart - A.segs.reduce((s, x) => s + x, 0)); G.fin = false; garder(); return groupe(); }
        if (b.hasAttribute("data-gundo")) { if (A.stop) delete A.stop; else if (A.segs.length) { const k = A.segs.length - 1; A.segs.pop(); if (et[k]?.k === "tir" && A.tirs[et[k].n]?.touchees == null) A.tirs.length = et[k].n; } garder(); return groupe(); }
      });
    }
    function abandon(b) {
      if (!b.dataset.sur) { b.dataset.sur = "1"; b.textContent = o.tir ? "Sûr ? Rien ne sera changé" : "Sûr ? Ce run sera effacé"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sur; b.textContent = o.tir ? "Annuler les modifications" : "Abandonner"; } }, 4000); return; }
      oublier(); quitter();
    }
    // saisie après coup : temps total (et temps par étape si on les a), cibles touchées à chaque tir
    function manuel() {
      const r = t.run, et = etapes(r), pris = r.simple && r.arrive && !o.tir, imps = r.positions.map((_, k) => r.tirs[k]?.imp || null);
      const box = sheet(`<h3>${esc(libelle(t))}</h3><form id="run-man" style="display:grid;gap:12px">
        ${pris ? `<div class="ar-pts-big">${mmss(r.temps)}<span>Ton temps au chrono. Note maintenant tes tirs.</span></div>` : ""}
        <div class="f" ${pris ? "hidden" : ""}>Temps total<div style="display:flex;gap:8px;align-items:center"><input type="number" inputmode="numeric" name="tmin" min="0" max="599" value="${r.temps != null ? Math.floor(r.temps / 60000) : ""}" placeholder="min" aria-label="Minutes" style="width:6em"><b>min</b>
          <input type="text" inputmode="decimal" name="tsec" value="${r.temps != null ? String(Math.round((r.temps % 60000) / 10) / 100).replace(".", ",") : ""}" placeholder="ex. 58,40" aria-label="Secondes" style="width:6em"><b>s</b></div>
          <span class="tirline">Secondes avec les centièmes si tu les as (ex. 14 min et 58,40 s). Tu peux le remplir avant ou après tes tirs.</span></div>
        ${r.positions.map((p, k) => `<div class="grid3"><label class="f">Tir ${k + 1} (${POS[p]}) : cibles touchées<select name="t${k}">${Array.from({ length: r.cibles + 1 }, (_, n) => `<option ${Number(r.tirs[k]?.touchees ?? r.cibles) === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          <label class="f">Flèches tirées<select name="f${k}">${Array.from({ length: r.fleches }, (_, n) => n + 1).map((n) => `<option ${Number(r.tirs[k]?.fleches ?? Math.min(r.cibles, r.fleches)) === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          ${o.impacts !== false ? `<button type="button" class="btn" data-rplace="${k}" style="align-self:end">🎯 ${imps[k]?.length ? "Revoir mes flèches" : "Placer mes flèches"}</button>` : ""}</div><div data-rpbox="${k}"></div>`).join("")}
        <details ${r.simple ? "hidden" : ""}><summary>Temps de chaque étape (facultatif)</summary><div class="grid3">${et.map((e, i) => `<label class="f">${e.k === "course" ? `Boucle ${e.n + 1}` : `Tir ${e.n + 1}`}<input type="text" inputmode="decimal" name="s${i}" value="${r.segs[i] != null ? mmss(r.segs[i]).replace(":", ".") : ""}" placeholder="ex. 3.25"></label>`).join("")}</div></details>
        <div class="acts"><button type="button" class="btn danger left" data-rab>${o.tir ? "Annuler les modifications" : "Abandonner"}</button><button class="btn primary">Enregistrer</button></div></form>`);
      box.querySelector("[data-rab]").addEventListener("click", (ev) => abandon(ev.currentTarget));
      const f = box.querySelector("#run-man");
      box.querySelectorAll("[data-rplace]").forEach((b) => b.addEventListener("click", () => {
        const k = Number(b.dataset.rplace), pb = box.querySelector(`[data-rpbox="${k}"]`);
        placer(pb, r, { imp: imps[k] || [] }, (res) => { imps[k] = res.imp; f["t" + k].value = String(res.touchees); f["f" + k].value = String(Math.min(r.fleches, res.fleches)); pb.innerHTML = ""; b.textContent = "🎯 Revoir mes flèches"; });
      }));
      f.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const mi = f.tmin.value.trim(), se = f.tsec.value.trim().replace(",", "."), sec = se === "" ? 0 : Number(se);
        const tot = pris ? r.temps : (mi === "" && se === "") || !isFinite(sec) || sec < 0 || sec >= 60 || !(Number(mi || 0) >= 0) ? null : Math.round((Number(mi || 0) * 60 + sec) * 100) * 10;
        if (tot == null || (!pris && tot <= 0)) { const c = mi === "" ? f.tmin : f.tsec; c.setCustomValidity("Note ton temps : les minutes dans la première case, les secondes (moins de 60) dans la deuxième"); c.reportValidity(); c.setCustomValidity(""); return; }
        r.temps = tot; r.fini = true; r.manuel = !r.simple; delete r.depart;
        r.tirs = r.positions.map((_, k) => ({ touchees: Number(f["t" + k].value), fleches: Number(f["f" + k].value), ...(imps[k]?.length ? { imp: imps[k] } : {}) }));
        const segs = et.map((_, i) => lireTemps(f["s" + i].value)); r.segs = segs.every((x) => x != null) ? segs : [];
        enregistrer();
      });
    }
    if (o.groupe) { if (G) groupe(); else reglage(); return; }
    if (t && t.run) (t.run.manuel ? manuel : t.run.simple && !t.run.arrive ? simple : t.run.simple ? manuel : chrono)(); else reglage();
  }
  const enCours = (cle) => { try { return !!localStorage.getItem("carnet-run:" + cle); } catch (e) { return false; } };
  return { FORMATS, est, ouvert, stats, libelle, resume, feuille, saisir, enCours, mmss, etapes, ouVont, pointsHtml };
})();
// V.1.10 : fléchettes (discipline de test) — cible classique (20 secteurs, doubles, triples, bull 25 et 50), à 2,37 m.
// Réservé aux archers Testeur (ou Partenaire) à qui l'entraîneur a ouvert la discipline sur la fiche (espace.flechettes).
// Le tir est rangé avec les autres : t.discipline = "flechettes", t.volees = [["T20", "S5", "M"], …],
// t.fl = { jeu: "libre" | "501" | "301" | "cricket", nbVolees, visee: "bull" | "t20" | "", doubleSortie, imp: [[[x, y] | null, …], …] }
// (x, y : point d'impact, 1 = bord extérieur du double ; null = fléchette notée au clavier).
window.CarnetFlechettes = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ORDRE = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const MM = 170; // rayon extérieur du double, en mm
  const RB = 6.35, RO = 15.9, T1 = 99, T2 = 107, D1 = 162; // bull 50, bull 25, anneau triple, anneau double (mm)
  const JEUX = { libre: "Entraînement libre", 501: "501", 301: "301", cricket: "Cricket" };
  const VISEES = { bull: "le centre (bull)", t20: "le triple 20", "": "" };
  const CRICKET = [20, 19, 18, 17, 16, 15, 25];
  const est = (t) => !!(t && t.discipline === "flechettes" && t.fl);
  const badge = (a) => (window.CarnetBadges?.niveau ? window.CarnetBadges.niveau(a) > 0 : a?.espace?.badges?.testeur === true || a?.espace?.badges?.partenaire === true);
  const ouvert = (a) => a?.espace?.flechettes === true && badge(a); // ouvert par l'entraîneur, et seulement aux testeurs
  // valeur d'une fléchette : "S20", "D20", "T20", "25", "50", "M"
  const val = (c) => { if (!c || c === "M") return 0; if (c === "25") return 25; if (c === "50") return 50; const n = Number(c.slice(1)) || 0; return c[0] === "T" ? 3 * n : c[0] === "D" ? 2 * n : n; };
  const estDouble = (c) => c === "50" || (c || "")[0] === "D";
  const lib = (c) => (c === "M" ? "—" : c === "50" ? "Bull" : c === "25" ? "25" : c[0] === "S" ? c.slice(1) : c);
  const kcls = (c) => (!c || c === "M" ? "k-miss" : c === "50" || c[0] === "T" ? "k-gold" : c[0] === "D" || c === "25" ? "k-red" : "k-black");
  // point (x, y) normalisé → fléchette
  function code(x, y) {
    const r = Math.hypot(x, y) * MM; if (r <= RB) return "50"; if (r <= RO) return "25"; if (r > MM) return "M";
    const th = (Math.atan2(x, -y) * 180) / Math.PI, n = ORDRE[Math.floor((((th + 360) % 360) + 9) % 360 / 18)];
    return (r >= T1 && r <= T2 ? "T" : r >= D1 ? "D" : "S") + n;
  }
  // ---------- dessin de la cible ----------
  const C = 250, K = 200 / MM; // centre et échelle du SVG (le double extérieur fait 200 de rayon)
  const pt = (r, a) => [C + r * K * Math.sin((a * Math.PI) / 180), C - r * K * Math.cos((a * Math.PI) / 180)];
  const secteur = (r1, r2, a1, a2, fill) => {
    const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A${(r2 * K).toFixed(1)} ${(r2 * K).toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}A${(r1 * K).toFixed(1)} ${(r1 * K).toFixed(1)} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)}Z" fill="${fill}" stroke="#9CA3AF" stroke-width=".6"/>`;
  };
  let FOND = "";
  function fond() {
    if (FOND) return FOND;
    let s = `<circle cx="${C}" cy="${C}" r="248" fill="#111827"/>`;
    ORDRE.forEach((n, i) => {
      const a1 = i * 18 - 9, a2 = a1 + 18, pair = i % 2 === 0, simple = pair ? "#1F2937" : "#F3E9D2", fort = pair ? "#DC2626" : "#16A34A";
      s += secteur(RO, T1, a1, a2, simple) + secteur(T1, T2, a1, a2, fort) + secteur(T2, D1, a1, a2, simple) + secteur(D1, MM, a1, a2, fort);
      const [tx, ty] = pt(MM + 21, i * 18);
      s += `<text x="${tx.toFixed(1)}" y="${(ty + 7).toFixed(1)}" text-anchor="middle" font-size="20" font-weight="700" fill="#F9FAFB" font-family="system-ui,sans-serif">${n}</text>`;
    });
    s += `<circle cx="${C}" cy="${C}" r="${(RO * K).toFixed(1)}" fill="#16A34A" stroke="#9CA3AF" stroke-width=".6"/><circle cx="${C}" cy="${C}" r="${(RB * K).toFixed(1)}" fill="#DC2626" stroke="#9CA3AF" stroke-width=".6"/>`;
    return (FOND = s);
  }
  // o : { attr, zoom: [cx, cy], moyenne, taille, dernier, petit }
  function cibleSvg(imps, o = {}) {
    const l = (imps || []).filter(Boolean), z = o.zoom, vb = z ? `${(z[0] - 80).toFixed(1)} ${(z[1] - 80).toFixed(1)} 160 160` : "0 0 500 500", rr = (o.petit ? 5 : 8) * (z ? 0.4 : 1);
    const pts = l.map(([x, y], k) => `<circle cx="${(C + x * 200).toFixed(1)}" cy="${(C + y * 200).toFixed(1)}" r="${rr}" fill="${o.dernier && k === l.length - 1 ? "#FACC15" : "#06B6D4"}" stroke="#0B0F19" stroke-width="${z ? 0.8 : 2}"/>`).join("");
    let moy = "";
    if (o.moyenne && l.length >= 2) {
      const [mx, my] = l.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]).map((v) => v / l.length), cx = C + mx * 200, cy = C + my * 200, d = disp(l) * 200;
      moy = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(4, d).toFixed(1)}" fill="none" stroke="#FACC15" stroke-width="3" stroke-dasharray="8 6"/><path d="M${cx - 10} ${cy}h20M${cx} ${cy - 10}v20" stroke="#FACC15" stroke-width="4"/>`;
    }
    return `<svg viewBox="${vb}" class="fl-cible" ${o.attr || ""} style="width:min(100%,${o.taille || 380}px);height:auto;display:block;margin:0 auto;touch-action:manipulation;${o.attr ? "cursor:crosshair" : ""}" role="img" aria-label="Cible de fléchettes">${fond()}${moy}${pts}</svg>`;
  }
  // dispersion : distance moyenne au centre du groupement (normalisée)
  function disp(l) {
    if (l.length < 2) return 0;
    const [mx, my] = l.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]).map((v) => v / l.length);
    return l.reduce((s, [x, y]) => s + Math.hypot(x - mx, y - my), 0) / l.length;
  }
  const cm = (v) => ((v * MM) / 10).toFixed(1).replace(".", ",");
  // ---------- calcul des parties ----------
  function stats(t) {
    const f = t.fl || {}, vs = t.volees || [], darts = vs.flat(), n = darts.length;
    const r = { n, volees: vs.filter((v) => v.length).length, total: darts.reduce((s, c) => s + val(c), 0), lignes: [], fini: false };
    if (f.jeu === "501" || f.jeu === "301") {
      let reste = Number(f.jeu), marque = 0;
      vs.forEach((v) => {
        let cur = reste, bust = false, sortie = false;
        for (const c of v) { const nv = cur - val(c); if (nv < 0 || (f.doubleSortie && nv === 1) || (nv === 0 && f.doubleSortie && !estDouble(c))) { bust = true; break; } cur = nv; if (nv === 0) { sortie = true; break; } }
        const pts = bust ? 0 : reste - cur; marque += pts; reste = bust ? reste : cur;
        r.lignes.push({ pts, bust, reste, sortie });
      });
      Object.assign(r, { reste, fini: reste === 0, marque, moy3: n ? (marque / n) * 3 : 0 });
    } else if (f.jeu === "cricket") {
      const m = Object.fromEntries(CRICKET.map((k) => [k, 0])); let marques = 0;
      vs.forEach((v) => {
        let mv = 0;
        v.forEach((c) => { const k = c === "50" || c === "25" ? 25 : Number(String(c).slice(1)); if (!(k in m) || c === "M") return; const q = c === "50" ? 2 : c === "25" ? 1 : c[0] === "T" ? 3 : c[0] === "D" ? 2 : 1, u = Math.min(q, 3 - m[k]); m[k] += u; mv += u; });
        marques += mv; r.lignes.push({ pts: mv, fermes: CRICKET.filter((k) => m[k] >= 3).length });
      });
      Object.assign(r, { marques: m, fermes: CRICKET.filter((k) => m[k] >= 3).length, fini: CRICKET.every((k) => m[k] >= 3), mpr: r.volees ? marques / r.volees : 0 });
    } else {
      vs.forEach((v) => r.lignes.push({ pts: v.reduce((s, c) => s + val(c), 0) }));
      Object.assign(r, { fini: r.volees >= (Number(f.nbVolees) || 10) && vs.slice(0, Number(f.nbVolees) || 10).every((v) => v.length >= 3), moy3: n ? (r.total / n) * 3 : 0 });
    }
    return r;
  }
  // la volée en cours est-elle close (3 fléchettes, ou bust / sortie en 501, ou cricket fermé) ?
  function voleeClose(t, i) {
    const v = t.volees[i] || []; if (v.length >= 3) return true;
    const l = stats({ ...t, volees: t.volees.slice(0, i + 1) }).lignes[i]; return !!(l && (l.bust || l.sortie)) || (t.fl.jeu === "cricket" && stats({ ...t, volees: t.volees.slice(0, i + 1) }).fini);
  }
  const f1 = (x) => (Math.round(x * 10) / 10).toString().replace(".", ",");
  const libelle = (t) => `Fléchettes · ${JEUX[t.fl?.jeu] || "Partie"}${t.fl?.jeu === "libre" ? ` · ${Number(t.fl.nbVolees) || 10} volées` : ""}${(t.fl?.jeu === "501" || t.fl?.jeu === "301") ? (t.fl.doubleSortie ? " · sortie double" : " · sortie simple") : ""}`;
  function resume(t) {
    const s = stats(t), j = t.fl?.jeu;
    if (j === "501" || j === "301") return s.fini ? `fini en ${s.n} fléchettes · ${f1(s.moy3)} de moyenne par volée` : `reste ${s.reste} · ${s.n} fléchettes · ${f1(s.moy3)} par volée`;
    if (j === "cricket") return s.fini ? `fermé en ${s.volees} volées · ${f1(s.mpr)} marques par volée` : `${s.fermes}/7 fermés · ${s.volees} volées · ${f1(s.mpr)} marques par volée`;
    return `${s.total} pts · ${s.volees} volée${s.volees > 1 ? "s" : ""} · ${f1(s.moy3)} par volée`;
  }
  function feuille(t, o = {}) {
    const s = stats(t), j = t.fl?.jeu, x01 = j === "501" || j === "301";
    const col = x01 ? "Reste" : j === "cricket" ? "Marques" : "Points";
    const rows = (t.volees || []).map((v, i) => {
      const l = s.lignes[i] || {}, droite = x01 ? (l.bust ? `<span style="color:var(--danger)">Trop</span> · ${l.reste}` : l.reste) : j === "cricket" ? `${l.pts} · ${l.fermes}/7` : l.pts;
      return `<tr${o.clic ? ` data-fv="${i}" class="sc-click"` : ""}${o.courante === i ? ' style="outline:2px solid var(--accent)"' : ""}><th>${i + 1}</th>${[0, 1, 2].map((k) => `<td>${v[k] != null ? esc(lib(v[k])) : ""}</td>`).join("")}<td><b>${droite}</b></td></tr>`;
    }).join("");
    return rows ? `<div class="scroll"><table class="vol cp-feuille"><thead><tr><th>Volée</th><th>1</th><th>2</th><th>3</th><th>${col}</th></tr></thead><tbody>${rows}</tbody></table></div>` : "";
  }
  // où vont les fléchettes : groupement, taille en cm, décalage par rapport au point visé (entraînement libre)
  function ouVont(t) {
    const imps = (t.fl?.imp || []).flat().filter(Boolean); if (!imps.length) return "";
    const vis = t.fl?.jeu === "libre" ? t.fl.visee || "" : "", ref = vis === "t20" ? [0, -((T1 + T2) / 2) / MM] : [0, 0];
    const tc = vis && window.CarnetCampagne ? window.CarnetCampagne.tendance(imps.map(([x, y]) => [(x - ref[0]) * 3, (y - ref[1]) * 3])) : "";
    return `<div class="card" style="gap:8px"><b>Où vont les fléchettes</b>${cibleSvg(imps, { petit: true, moyenne: true, taille: 300 })}<span class="tirline">${imps.length} fléchette${imps.length > 1 ? "s" : ""} placée${imps.length > 1 ? "s" : ""}.${imps.length >= 2 ? ` Groupement : ${cm(disp(imps))} cm en moyenne autour de son centre (cercle jaune).` : ""}${vis ? ` Visée : ${VISEES[vis]}. ${tc}` : ""}</span></div>`;
  }
  // ---------- saisie ----------
  // o : { tir, cle, titre, impacts (false : clavier seul), surFermer } ; fini(t) reçoit la partie
  function saisir(o, fini) {
    const el = document.querySelector("#sheet"), LSK = o.cle ? "carnet-flechettes:" + o.cle : null;
    const lire = () => { try { return LSK ? JSON.parse(localStorage.getItem(LSK) || "null") : null; } catch (e) { return null; } };
    const garder = () => { try { if (LSK) localStorage.setItem(LSK, JSON.stringify(t)); } catch (e) { /* plein ou privé */ } };
    const oublier = () => { try { if (LSK) localStorage.removeItem(LSK); } catch (e) { /* rien */ } };
    let t = o.tir ? JSON.parse(JSON.stringify(o.tir)) : lire();
    let i = 0, vueFeuille = false, zoom = null, mult = "S", ferme = false;
    const derniere = () => { const k = (t.volees || []).findIndex((v, j) => !voleeClose(t, j)); return k >= 0 ? k : Math.max(0, t.volees.length - 1); };
    if (est(t)) i = derniere();
    const fermer = () => { ferme = true; el.innerHTML = ""; };
    function reglage() {
      el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="fl-set"><h3>${esc(o.titre || "Fléchettes")}</h3>
        <div class="f">Partie<div class="radio">${Object.entries(JEUX).map(([k, l]) => `<label><input type="radio" name="jeu" value="${k}" ${k === "libre" ? "checked" : ""}> ${l}</label>`).join("")}</div>
          <span class="tirline">501 et 301 : tu pars de 501 (ou 301) et tu descends à 0. Cricket : ferme le 15 au 20 et le bull, 3 marques chacun (double = 2, triple = 3).</span></div>
        <div id="fl-libre"><div class="f">Nombre de volées (3 fléchettes)<div class="radio">${[5, 10, 20].map((n) => `<label><input type="radio" name="nb" value="${n}" ${n === 10 ? "checked" : ""}> ${n}</label>`).join("")}</div></div>
          <div class="f">Ce que tu vises<div class="radio"><label><input type="radio" name="visee" value="bull" checked> Le centre</label><label><input type="radio" name="visee" value="t20"> Le triple 20</label><label><input type="radio" name="visee" value=""> Libre</label></div>
          <span class="tirline">L'appli te dira vers où part ton groupement par rapport à ce point.</span></div></div>
        <label class="f" id="fl-dbl" hidden><span><input type="checkbox" name="dbl" checked> Finir sur un double (ou le bull)</span></label>
        <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Commencer</button></div></form></div>`;
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) fermer(); }));
      const f = el.querySelector("#fl-set");
      f.addEventListener("change", () => { const j = f.jeu.value; el.querySelector("#fl-libre").hidden = j !== "libre"; el.querySelector("#fl-dbl").hidden = !(j === "501" || j === "301"); });
      f.addEventListener("submit", (ev) => {
        ev.preventDefault(); const j = f.jeu.value;
        t = { id: o.id || "f" + Date.now().toString(36), type: "compte", discipline: "flechettes", distance: "2.37", blason: "Fléchettes", volees: [[]],
          fl: { jeu: j, nbVolees: j === "libre" ? Number(f.nb.value) : null, visee: j === "libre" ? f.visee.value : "", doubleSortie: (j === "501" || j === "301") && f.dbl.checked, imp: [[]] } };
        i = 0; garder(); jeu();
      });
    }
    function poser(c, xy) {
      const v = t.volees[i] || (t.volees[i] = []), im = t.fl.imp[i] || (t.fl.imp[i] = []);
      if (voleeClose(t, i) || stats(t).fini) return;
      im[v.length] = xy; v.push(c); zoom = null; garder();
      const s = stats(t);
      if (voleeClose(t, i) && !s.fini && !(t.fl.jeu === "libre" && i + 1 >= (t.fl.nbVolees || 10))) {
        jeu(); setTimeout(() => { if (!ferme && voleeClose(t, i) && t.volees[i] === v) { i++; t.volees[i] = t.volees[i] || []; t.fl.imp[i] = t.fl.imp[i] || []; garder(); jeu(); } }, 600); return;
      }
      jeu();
    }
    function jeu() {
      const v = t.volees[i] || (t.volees[i] = []), im = t.fl.imp[i] || (t.fl.imp[i] = []), s = stats(t), j = t.fl.jeu, x01 = j === "501" || j === "301";
      const l = s.lignes[i] || {}, clos = voleeClose(t, i) || s.fini, surCible = o.impacts !== false && t.fl.surCible !== false;
      const tete = x01 ? `<b>${s.reste}</b><span>reste · ${f1(s.moy3)} par volée${l.bust ? ` · <b style="color:var(--danger)">trop : volée annulée</b>` : ""}</span>`
        : j === "cricket" ? `<b>${s.fermes}/7</b><span>fermés · ${f1(s.mpr)} marques par volée</span>`
        : `<b>${s.total}</b><span>pts · ${f1(s.moy3)} par volée</span>`;
      const cri = j === "cricket" ? `<div class="chips" style="justify-content:center">${CRICKET.map((k) => `<span class="chip" aria-pressed="${s.marques[k] >= 3}">${k === 25 ? "Bull" : k} ${"✕".repeat(Math.min(3, s.marques[k])) || "·"}</span>`).join("")}</div>` : "";
      el.innerHTML = `<div class="sheet-bg"><div class="sheet fl-sheet" role="dialog" aria-label="Fléchettes">
        <div class="bar"><b style="font-size:1.2rem">Volée ${i + 1}${j === "libre" ? " / " + (t.fl.nbVolees || 10) : ""}</b><span class="grow"></span><span class="tirline">${esc(libelle(t))}</span></div>
        <div class="score">${tete}</div>${cri}
        ${s.fini ? `<p class="notice">🎉 ${j === "libre" ? "Toutes les volées sont tirées." : j === "cricket" ? "Tout est fermé !" : "Partie finie !"} ${esc(resume(t))}</p>` : ""}
        ${vueFeuille ? feuille(t, { clic: true, courante: i }) + `<span class="tirline">Touche une volée pour y revenir.</span>` : `
        ${o.impacts !== false ? `<div class="seg-mode" role="group" aria-label="Façon de noter"><button type="button" data-fmode="cible" aria-pressed="${surCible}">Sur la cible</button><button type="button" data-fmode="touches" aria-pressed="${!surCible}">Touches</button></div>` : ""}
        ${surCible ? `${cibleSvg(im, { attr: "data-fcible", zoom, dernier: true })}<span class="tirline">${zoom ? "Touche l'endroit exact de la fléchette." : "Touche la cible pour zoomer, puis place ta fléchette. En dehors du double = manquée."}</span>${zoom ? `<button type="button" class="btn" data-fdezoom>Dézoomer</button>` : ""}` : `
          <div class="seg-mode" role="group" aria-label="Simple, double ou triple">${[["S", "Simple"], ["D", "Double"], ["T", "Triple"]].map(([k, lb]) => `<button type="button" data-fm="${k}" aria-pressed="${mult === k}">${lb}</button>`).join("")}</div>
          <div class="pad" style="grid-template-columns:repeat(5,minmax(0,1fr))">${[...Array(20)].map((_, k) => `<button type="button" class="key k-black" data-fk="${mult}${k + 1}" ${clos ? "disabled" : ""}>${k + 1}</button>`).join("")}
            <button type="button" class="key k-red" data-fk="25" ${clos ? "disabled" : ""}>25</button><button type="button" class="key k-gold" data-fk="50" ${clos ? "disabled" : ""} style="grid-column:span 2">Bull 50</button><button type="button" class="key k-miss" data-fk="M" ${clos ? "disabled" : ""} style="grid-column:span 2">Manquée</button></div>`}
        <div class="cp-fl" style="display:flex;gap:8px;justify-content:center">${[0, 1, 2].map((k) => `<span class="key ${v[k] !== undefined ? kcls(v[k]) : "k-miss"}" style="display:grid;place-items:center;width:64px;min-height:56px">${v[k] !== undefined ? esc(lib(v[k])) : "·"}</span>`).join("")}<span class="key" style="display:grid;place-items:center;min-width:64px;min-height:56px">${x01 ? (l.bust ? "0" : l.pts || 0) : j === "cricket" ? (l.pts || 0) + " m" : v.reduce((a, c) => a + val(c), 0)}</span></div>`}
        <div style="display:grid;grid-template-columns:auto 1fr 1fr auto;gap:8px"><button type="button" class="btn" data-fnav="-1" ${i ? "" : "disabled"} aria-label="Volée précédente">‹</button><button type="button" class="btn" data-fundo ${v.length || i ? "" : "disabled"}>↶ Annuler</button>
          <button type="button" class="btn" data-ffeuille>${vueFeuille ? "Saisie" : "Feuille de marque"}</button><button type="button" class="btn" data-fnav="1" ${i < t.volees.length - 1 ? "" : "disabled"} aria-label="Volée suivante">›</button></div>
        <div class="acts"><button type="button" class="btn danger left" data-fabandon>${o.tir ? "Annuler les modifications" : "Abandonner"}</button>${o.cle ? `<button type="button" class="btn" data-fquit>Plus tard</button>` : ""}<button type="button" class="btn primary" data-ffin ${s.n ? "" : "disabled"}>${s.fini ? "Enregistrer la partie" : "Terminer ici"}</button></div>
        <span class="tirline">« Terminer ici » enregistre ce qui est déjà tiré. ${o.cle ? "« Plus tard » garde la partie sur cet appareil. " : ""}« ${o.tir ? "Annuler les modifications" : "Abandonner"} » ${o.tir ? "ferme sans rien changer" : "efface la partie"}.</span></div></div>`;
      el.querySelector("[data-fcible]")?.addEventListener("click", (ev) => {
        if (clos) return; const sv = ev.currentTarget, p = sv.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
        const q = p.matrixTransform(sv.getScreenCTM().inverse());
        if (!zoom) { zoom = [Math.min(420, Math.max(80, q.x)), Math.min(420, Math.max(80, q.y))]; return jeu(); }
        const x = Math.round(((q.x - C) / 200) * 1000) / 1000, y = Math.round(((q.y - C) / 200) * 1000) / 1000;
        poser(code(x, y), [x, y]);
      });
      el.querySelector(".fl-sheet").addEventListener("click", (ev) => {
        const b = ev.target.closest("button,[data-fv]"); if (!b) return;
        if (b.dataset.fmode) { t.fl.surCible = b.dataset.fmode === "cible"; zoom = null; garder(); return jeu(); }
        if (b.hasAttribute("data-fdezoom")) { zoom = null; return jeu(); }
        if (b.dataset.fm) { mult = b.dataset.fm; return jeu(); }
        if (b.dataset.fk) { let c = b.dataset.fk; if (c === "D25" || c === "T25") c = "50"; return poser(c, null); }
        if (b.dataset.fv != null) { i = Number(b.dataset.fv); vueFeuille = false; return jeu(); }
        if (b.hasAttribute("data-fundo")) {
          zoom = null;
          if (!v.length && i) { t.volees.splice(i, 1); t.fl.imp.splice(i, 1); i--; }
          const vv = t.volees[i], ii = t.fl.imp[i] || []; if (vv.length) { vv.pop(); ii.length = vv.length; }
          garder(); return jeu();
        }
        if (b.dataset.fnav) { i = Math.min(t.volees.length - 1, Math.max(0, i + Number(b.dataset.fnav))); zoom = null; return jeu(); }
        if (b.hasAttribute("data-ffeuille")) { vueFeuille = !vueFeuille; return jeu(); }
        if (b.hasAttribute("data-fabandon")) {
          if (!b.dataset.sur) { b.dataset.sur = "1"; b.textContent = o.tir ? "Sûr ? Rien ne sera changé" : "Sûr ? La partie sera effacée"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sur; b.textContent = o.tir ? "Annuler les modifications" : "Abandonner"; } }, 4000); return; }
          oublier(); fermer(); if (o.surFermer) o.surFermer(); return;
        }
        if (b.hasAttribute("data-fquit")) { garder(); fermer(); if (o.surFermer) o.surFermer(); return; }
        if (b.hasAttribute("data-ffin")) {
          while (t.volees.length && !t.volees[t.volees.length - 1].length) { t.volees.pop(); t.fl.imp.length = Math.min(t.fl.imp.length, t.volees.length); }
          const r = JSON.parse(JSON.stringify(t)); oublier(); fermer(); fini(r);
        }
      });
    }
    if (est(t)) jeu(); else reglage();
  }
  const enCours = (cle) => { try { return !!localStorage.getItem("carnet-flechettes:" + cle); } catch (e) { return false; } };
  return { est, ouvert, badge, code, val, stats, resume, libelle, feuille, ouVont, cibleSvg, saisir, enCours, JEUX };
})();
// V.1.10 (option de test) : points à vérifier avant de tirer, rangés par bloc — général, par discipline, par distance.
// Forme : { general: ["…"], blocs: [{ k: "disc:campagne" | "dist:18", points: ["…"] }] } (une ancienne liste simple = bloc général).
window.CarnetPoints = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const DISC = [["salle", "Salle"], ["exterieur", "Extérieur"], ["campagne", "Parcours campagne"], ["run", "Run-archery"], ["flechettes", "Fléchettes"], ["3d", "3D"], ["nature", "Nature"]];
  const DIST = [5, 10, 12, 15, 18, 20, 25, 30, 40, 50, 60, 70, 90];
  const ORDRE = [...DISC.map(([k]) => "disc:" + k), ...DIST.map((d) => "dist:" + d)];
  const lib = (k) => { if (k === "general") return "Général"; const [t, v] = String(k).split(":"); return t === "disc" ? (DISC.find(([x]) => x === v)?.[1] || v) : `À ${v} m`; };
  const liste = (x) => (Array.isArray(x) ? x.map((s) => String(s ?? "").trim()).filter(Boolean) : []);
  const norm = (p) => (Array.isArray(p) ? { general: liste(p), blocs: [] } : p && typeof p === "object"
    ? { general: liste(p.general), blocs: (Array.isArray(p.blocs) ? p.blocs : []).filter((b) => b && /^(disc|dist):[a-z0-9]{1,12}$/.test(b.k)).map((b) => ({ k: b.k, points: liste(b.points) })) } : { general: [], blocs: [] });
  const de = (n, k) => (k === "general" ? n.general : n.blocs.find((b) => b.k === k)?.points || []);
  const total = (p) => { const n = norm(p); return n.general.length + n.blocs.reduce((s, b) => s + b.points.length, 0); };
  // contexte du tir : { disc: "run", dist: 18 } → les blocs de ce tir passent en premier, ouverts ; les autres repliés
  function html(p, ctx = {}, ouvert = true, titre = "📋 Mes points à vérifier avant de tirer") {
    const c = norm(p?.coach), a = norm(p?.archer); if (!total(c) && !total(a)) return "";
    const ici = [ctx.disc ? "disc:" + ctx.disc : "", ctx.dist ? "dist:" + String(ctx.dist).replace(/[^0-9]/g, "") : ""].filter(Boolean);
    const cles = [...new Set(["general", ...ici, ...ORDRE, ...c.blocs.map((b) => b.k), ...a.blocs.map((b) => b.k)])].filter((k) => de(c, k).length || de(a, k).length);
    const li = (l) => `<ul style="margin:0;padding-left:20px">${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const bloc = (k) => { const lc = de(c, k), la = de(a, k), deux = lc.length && la.length;
      return `<details ${k === "general" || ici.includes(k) ? "open" : ""} style="margin:2px 0"><summary><b>${esc(lib(k))}</b>${ici.includes(k) ? ' <span class="tag">ce tir</span>' : ""}</summary>
        ${lc.length ? (deux ? `<span class="tirline" style="margin:2px 0 0">De ton entraîneur</span>` : "") + li(lc) : ""}${la.length ? (deux ? `<span class="tirline" style="margin:2px 0 0">Les tiens</span>` : "") + li(la) : ""}</details>`; };
    return `<details class="card pts-tir" ${ouvert ? "open" : ""} style="gap:4px"><summary><b>${esc(titre)}</b></summary>${cles.map(bloc).join("")}</details>`;
  }
  // éditeur : bloc général + blocs ajoutés (discipline, distance)
  const zone = (k, l) => `<div class="pt-b" data-ptb="${esc(k)}" style="display:grid;gap:4px"><div class="bar" style="align-items:center"><b>${esc(lib(k))}</b><span class="grow"></span>${k === "general" ? "" : `<button type="button" class="btn ghost" data-ptdel>Retirer</button>`}</div>
    <textarea rows="3" maxlength="4000" aria-label="${esc(lib(k))} : un point par ligne" placeholder="Un point par ligne">${esc(l.join("\n"))}</textarea></div>`;
  function options(pris) {
    const opt = (k) => (pris.has(k) ? "" : `<option value="${k}">${esc(lib(k))}</option>`);
    return `<option value="">Ajouter un bloc…</option><optgroup label="Discipline">${DISC.map(([k]) => opt("disc:" + k)).join("")}</optgroup><optgroup label="Distance">${DIST.map((d) => opt("dist:" + d)).join("")}</optgroup>`;
  }
  function editeur(p) {
    const n = norm(p), pris = new Set(n.blocs.map((b) => b.k));
    return `<div class="pt-ed" style="display:grid;gap:10px">${zone("general", n.general)}${n.blocs.map((b) => zone(b.k, b.points)).join("")}
      <div class="bar pt-add"><select data-ptadd aria-label="Ajouter un bloc">${options(pris)}</select><span class="tirline" style="margin:0">par discipline ou par distance</span></div></div>`;
  }
  // boutons de l'éditeur (Retirer, Ajouter un bloc), où qu'il soit affiché
  const majOpt = (ed) => { const pris = new Set([...ed.querySelectorAll("[data-ptb]")].map((x) => x.dataset.ptb)); ed.querySelector("[data-ptadd]").innerHTML = options(pris); };
  document.addEventListener("click", (e) => { const b = e.target.closest?.(".pt-ed [data-ptdel]"); if (!b) return; const ed = b.closest(".pt-ed"); b.closest(".pt-b").remove(); majOpt(ed); });
  document.addEventListener("change", (e) => { const s = e.target.closest?.(".pt-ed [data-ptadd]"); if (!s || !s.value) return; const ed = s.closest(".pt-ed"), k = s.value;
    ed.querySelector(".pt-add").insertAdjacentHTML("beforebegin", zone(k, [])); majOpt(ed); ed.querySelector(`[data-ptb="${k}"] textarea`)?.focus(); });
  function lire(root) {
    const zones = [...root.querySelectorAll(".pt-ed [data-ptb]")], l = (z) => z.querySelector("textarea").value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20).map((x) => x.slice(0, 200));
    const g = zones.find((z) => z.dataset.ptb === "general");
    return { general: g ? l(g) : [], blocs: zones.filter((z) => z.dataset.ptb !== "general").slice(0, 15).map((z) => ({ k: z.dataset.ptb, points: l(z) })) };
  }
  return { html, editeur, lire, norm, total, lib, DISC, DIST };
})();
window.CarnetArcherUI = (API, opts = {}) => {
  const API0 = API;
  const PREVIEW = !!opts.preview && !opts.testWrite, TESTW = !!opts.testWrite, BLOB = window.CARNET_BLOB_BASE || "/_blob/";
  const VOL = [["paille", "Paille"], ["visuel", "Visuel"], ["blason", "Blason"], ["compte", "Tir compté"], ["compet", "Compét"], ["autre", "Autre"]];
  const EMOTIONS = ["Fierté", "Satisfaction", "Soulagement", "Espoir", "Tristesse", "Déception", "Honte", "Colère"];
  const TYPES = { salle: "Salle", exterieur: "Extérieur", ufolarc_court: "Ufolarc court", ufolarc_long: "Ufolarc long", safari: "Safari", campagne: "Campagne", "3d": "3D", nature: "Nature" };
  // Grille d'évaluation technique (identique à celle de l'entraîneur)
  const GRILLE = [
    ["Posture", [
      ["Pieds", ["Écartement dans l'alignement du bassin", "Parallèles à la ligne"]],
      ["Jambes", ["Tendues et relâchées"]],
      ["Bassin", ["Perpendiculaire à la ligne de tir"]],
      ["Tronc", ["Gainé avec abaissement du sternum"]],
      ["Épaules", ["Position basse, horizontales"]],
      ["Tête", ["Dans le prolongement de la colonne, rotation sans inclinaison"]],
      ["Axe vertical", ["Pieds, hanches, épaules alignés verticalement", "Le regard reste sur la cible du début à la fin", "Chercher à se grandir"]],
      ["Bloc avant", ["Stable"]],
    ]],
    ["Placement avant", [
      ["Prise d'arc", ["45°", "Gras du pouce qui épouse le grip", "Relâchement du poignet sur la main", "Utilisation d'une dragonne"]],
      ["Bras d'arc", ["Tendu et relâché", "Coude tourné vers l'extérieur"]],
    ]],
    ["Placement arrière", [
      ["Prise de corde", ["Franche à 3 doigts", "Dans le pli de la première phalange", "Main relâchée", "Dos de la main de corde plat", "Utilisation d'une palette"]],
      ["Alignement", ["Main de corde / poignée / avant-bras", "Coude de corde dans le plan de l'arc"]],
      ["Contact", ["Sous la mâchoire", "Corde sur le nez", "Contre le cou", "Tir régulier (6″ : 3″/3″)"]],
    ]],
    ["Mouvement", [
      ["Orientation", ["Axe vertical", "Plan d'arc vertical"]],
      ["Mise en tension", ["Du haut vers le bas, proche de la ligne des épaules", "Traction continue vers le visage", "Viseur dans le visuel à l'arrivée du contact visage", "Omoplate de l'épaule de corde en position basse", "Équilibre des forces"]],
      ["Libération", ["Relâchement des fléchisseurs", "Dans le plan de l'arc", "Par une augmentation de l'effort des muscles du dos", "Maintien 2″ après le lâcher"]],
      ["Timing", ["Rythme de tir soutenu et régulier : 2 min 30 / 6 flèches, 1 min 15 / 3 flèches"]],
    ]],
  ];
  const PRIO = {
    s0e0c0: "v", s0e0c1: "v", s0e1c0: "v", s0e2c0: "v", s0e3c0: "v", s0e4c0: "v", s0e5c0: "b", s0e6c0: "v", s0e6c1: "b", s0e6c2: "b", s0e7c0: "r",
    s1e0c2: "r", s1e1c0: "r", s1e1c1: "r",
    s2e0c0: "b", s2e0c1: "b", s2e0c2: "r", s2e1c1: "b", s2e2c3: "v",
    s3e1c0: "b", s3e1c1: "b", s3e1c2: "v", s3e1c3: "r", s3e1c4: "r", s3e2c2: "v", s3e3c0: "b",
  };
  const NIV = ["À travailler", "En cours", "Acquis"];
  // V.1.10.160 : une évaluation faite avec la grille personnalisée de l'entraîneur en garde une copie (e.grille)
  const GRILLE_BASE = { niveaux: NIV, rubriques: GRILLE.map(([nom, els], i) => ({ nom, elements: els.map(([en, cs], j) => ({ nom: en, criteres: cs.map((t, k) => ({ id: `s${i}e${j}c${k}`, t, p: PRIO[`s${i}e${j}c${k}`] || "n" })) })) })) };
  const grilleDe = (e) => { const g = e?.grille; if (!g || !Array.isArray(g.niveaux) || !Array.isArray(g.rubriques)) return GRILLE_BASE; return { ...g, niveaux: g.niveaux.join("|") === "Non acquis|En cours|Acquis" ? NIV : g.niveaux }; };
  const grCrits = (g) => g.rubriques.flatMap((r) => (r.elements || []).flatMap((e) => e.criteres || []));
  // nombre de critères à chaque niveau
  const grCompte = (e) => { const g = grilleDe(e), n = e.notes || {}, par = g.niveaux.map(() => 0); grCrits(g).forEach((c) => { if (par[n[c.id]] != null) par[n[c.id]]++; }); return par; };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dObj = (iso) => new Date(iso + "T12:00:00");
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const fmtLong = (iso) => dObj(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const saisonOf = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 9 ? y + 1 : y; };
  const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
  const volOf = (e, k) => (Number(e[k]) || 0) + (Number(e.auto?.[k]) || 0);
  const vol = (e) => VOL.reduce((n, [k]) => n + volOf(e, k), 0);
  const $ = (q) => document.querySelector(q);
  const toast = (m) => { const t = $("#toast"); if (!t) return; t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 2400); };

  const St = { list: API.list, cur: 0, data: null, tab: "accueil", saison: saisonOf(today()), err: "" };
  // Saisons archivées par l'entraîneur : consultables, plus modifiables (la base refuse aussi)
  const archivee = (end) => ((St.data?.reglagesEspace || {}).archives || []).includes(`${end - 1}-${end}`);
  const saisonDeLigne = (id, data = {}) => { const d = data.date || (St.data?.entrees || []).find((x) => x.id === id)?.date || (String(id).startsWith("s_") ? (St.data?.seances || []).find((x) => String(id) === `s_${x.id}_${who().archer_id}`)?.date : ""); return d ? saisonOf(d) : null; };
  const MSG_ARCH = "cette saison est archivée par ton entraîneur, tu peux la consulter mais plus la modifier";
  API = { ...API, ecrire: async (w, id, data) => { const end = saisonDeLigne(id, data); if (end && archivee(end)) throw new Error(MSG_ARCH); return API0.ecrire(w, id, data); },
    supprimer: async (w, id) => { const end = saisonDeLigne(id); if (end && archivee(end)) throw new Error(MSG_ARCH); return API0.supprimer(w, id); } };
  const who = () => St.list[St.cur];
  const name = (a) => `${a.prenom || ""} ${a.nom || ""}`.trim() || "Archer";

  // Espace archer : remplace l'interface de l'entraîneur ; aperçu : s'ouvre par-dessus, en plein écran
  const root = document.createElement("div"); root.className = "ar-root" + (PREVIEW || TESTW ? " ar-preview" : "");
  root.innerHTML = `${PREVIEW ? `<div class="test-band ar-band" role="note">Aperçu : voici exactement ce que voit l'archer dans son espace (lecture seule) <button class="btn" data-act="close-preview">Fermer l'aperçu</button></div>`
    : TESTW ? `<div class="test-band ar-band" role="note">Archer de test : tu agis comme l'archer, ce que tu enregistres va dans la version de test <button class="btn" data-act="close-preview">Revenir à l'entraîneur</button></div>` : ""}<header class="top"></header><main><div class="wrap"></div></main>`;
  if (!PREVIEW && !TESTW) { document.querySelector("header.top")?.setAttribute("hidden", ""); document.querySelector("#fab")?.setAttribute("hidden", ""); document.querySelector("main")?.setAttribute("hidden", ""); }
  document.body.appendChild(root);
  const top = root.querySelector("header.top"), view = root.querySelector(".wrap");

  async function load() {
    St.err = ""; St.data = null; render();
    try { API.fichiers(who()); St.data = await API.charger(who());
      St.rgpd = null; if (API.rgpd) API.rgpd(who()).then((x) => { St.rgpd = x; render(); /* V.1.10.165 : plus de fenêtre qui s'ouvre toute seule ; l'accord et la fiche à compléter sont dans Paramètres (point sur l'onglet) */ }).catch(() => { /* script 32 pas encore lancé */ });
      St.tels = null; if (API.tels) API.tels(who()).then((x) => { St.tels = x; if (St.tab === "parametres") render(); }).catch(() => { /* script 30 pas encore lancé */ });
      St.scores = null; if (API.mesScores && !PREVIEW && !TESTW) API.mesScores(who()).then((x) => { St.scores = x || []; if (St.tab === "concours") render(); }).catch(() => { /* script 35 pas encore lancé */ });
      St.nz = null; if (API.noisettes && !PREVIEW && !TESTW) API.noisettes(who()).then((x) => { nzRecu(x); header(); if (["boutique", "parametres"].includes(St.tab) || (St.tab === "accueil" && (x.campagne || x.remise))) render(); }).catch(() => { /* script 34 pas encore lancé */ });
      St.points = null; if (API.points) API.points(who()).then((p) => { St.points = p; if (["accueil", "parametres"].includes(St.tab)) render(); }).catch(() => { /* script 26 pas encore lancé */ });
      // thème de fête choisi par l'entraîneur (dans l'aperçu côté entraîneur, la page garde le sien)
      if (!PREVIEW && !TESTW && window.CarnetFete) window.CarnetFete.appliquer(window.CarnetFete.jour((St.data.reglagesEspace || {}).fetes), (St.data.reglagesEspace || {}).fetesAnim !== false, (St.data.reglagesEspace || {}).fetes || null);
    }
    catch (e) { console.error(e); St.err = "Impossible de charger ton espace. Vérifie ta connexion."; }
    render();
  }
  function header() {
    const tabs = [["accueil", "Accueil"], ["entrainement", "Entraînement"], ["concours", "Mes concours"], ["documents", "Documents"], ["animations", "Animations"], ["retours", "Mes retours"], ["boutique", NZA() ? "🌰 Boutique" : "🌰 Noisettes"], ["parametres", "Paramètres"]];
    const m = M(), vis = { retours: !!St.data && TEST() && !PREVIEW, entrainement: ["seances", "carnet", "tir", "impacts", "evals"].some((k) => m.has(k)), concours: m.has("concours"), documents: m.has("documents"), animations: anVisibles(m).length > 0, boutique: (NZA() || nzGagne()) && !PREVIEW };
    const shownTabs = tabs.filter(([k]) => vis[k] !== false);
    if (!shownTabs.some(([k]) => k === St.tab) && !["carnet", "evaluations"].includes(St.tab)) St.tab = "accueil";
    top.innerHTML = `<div class="top-in"><div class="brand">${window.CarnetAvatar && St.data?.archer ? "" : `<span class="logo" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/></svg></span>`}
      ${window.CarnetAvatar && St.data?.archer ? window.CarnetAvatar.svg(St.data.archer, 40) : ""}
      <div class="ar-nom"><h1>Espace <em>${esc(St.data?.archer ? name(St.data.archer) : name(who()))}</em></h1>${window.CarnetBadges && St.data?.archer ? window.CarnetBadges.html(St.data.archer) : ""}${St.data?.archer ? nzBadgeAr() : ""}</div><span class="sub">${PREVIEW || TESTW ? "" : API.versCoach ? `<button class="btn" id="ar-coach">↩ Mode entraîneur</button>` : `<button class="btn ghost" id="ar-out">Se déconnecter</button>`}</span></div>
      <nav class="tabs" role="tablist"${TC() ? ' data-tc="1"' : ""}>${shownTabs.map(([k, l]) => { const nb = k === "retours" && St.tab !== "retours" ? rtNonVus().length + filNonLus().length : 0;
      return `<button class="tab" role="tab" aria-selected="${St.tab === k}" data-atab="${k}">${k === "retours" ? (PART() ? "🥇 Partenaire" : CONTRIB() ? "🥈 Contributeur" : l) : l}${nb ? `<span class="bulle" title="Réponses et messages pas encore lus">${nb}</span>` : ""}${k === "parametres" && St.rgpd && !PREVIEW && (!St.rgpd.accord || manque().length) ? `<span class="bulle" title="Tes données : à compléter">!</span>` : ""}</button>`; }).join("")}</nav></div>`; // V.1.10.176 : pastille visible aussi dans la barre du bas
    // V.1.10.77 : sur téléphone, la barre d'onglets défile jusqu'à l'onglet ouvert (Documents, Paramètres… n'étaient plus coupés)
    const act = top.querySelector('.tabs .tab[aria-selected="true"]'), nav = act?.parentElement;
    if (act && nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, act.offsetLeft - nav.offsetLeft - (nav.clientWidth - act.offsetWidth) / 2);
  }
  // V.1.10 : avantages des badges (testeur, partenaire)
  const BDG = () => St.data?.archer?.espace?.badges || {};
  // V.1.10.78 : trois niveaux qui s'empilent — 🥉 testeur < 🥈 contributeur < 🥇 partenaire
  // V.1.10.78 : badge importé par un partenaire → image carrée 160 px (JPEG), envoyée pour validation
  const badgeReduit = (file) => new Promise((ok, ko) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { ko(new Error("choisis une image PNG ou JPEG")); return; }
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const c = document.createElement("canvas"), n = 160, k = Math.min(im.width, im.height); c.width = c.height = n;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, n, n); g.drawImage(im, (im.width - k) / 2, (im.height - k) / 2, k, k, 0, 0, n, n); URL.revokeObjectURL(u);
      let q = 0.86, d = c.toDataURL("image/jpeg", q); while (d.length > 60000 && q > 0.4) { q -= 0.1; d = c.toDataURL("image/jpeg", q); } ok(d); };
    im.onerror = () => { URL.revokeObjectURL(u); ko(new Error("image illisible")); }; im.src = u;
  });
  // V.1.10.78 : réponse de l'entraîneur au badge proposé (validé ou refusé), affichée une fois sur l'accueil
  const bpKey = () => "carnet-badge-vu-" + (who()?.archer_id || "");
  const bpEtat = () => { const e = St.data?.archer?.espace || {}, ok = Number(e.badgeImgLe) || 0, ko = Number(e.badgeRefusLe) || 0, vu = Number(lsGet(bpKey(), 0)) || 0, env = Number(lsGet(bpKey() + "-envoi", 0)) || 0;
    if (Math.max(ok, ko) > vu && Math.max(ok, ko) >= env - 5000) return ok >= ko ? "valide" : "refuse";
    if (env > Math.max(ok, ko)) return "attente"; return ""; };
  function badgeNotif() {
    if (!PART()) return ""; const et = bpEtat();
    if (et === "valide") return `<div class="card rt-notif"><div class="bar" style="align-items:center;flex-wrap:wrap;gap:8px">${window.CarnetAvatar ? window.CarnetAvatar.svg({ ...St.data.archer, tenue: null, avatar: { id: "img", fond: St.data.archer.avatar?.fond || "#13294B" } }, 44) : ""}<span style="flex:1;min-width:160px">🎉 <b>Ton entraîneur a validé ton badge !</b><br><small>Tu peux le mettre comme avatar.</small></span>
      ${St.data.archer.avatar?.id === "img" ? "" : `<button class="btn primary" data-act="badge-mettre">Le mettre en avatar</button>`}<button class="btn" data-act="badge-vu">OK</button></div></div>`;
    if (et === "refuse") return `<div class="card rt-notif"><div class="bar" style="align-items:center;flex-wrap:wrap;gap:8px"><span style="flex:1;min-width:160px"><b>Ton badge n'a pas été retenu par ton entraîneur.</b><br><small>Tu peux en proposer un autre dans tes Paramètres.</small></span><button class="btn" data-act="badge-vu">OK</button></div></div>`;
    return "";
  }
  const PART = () => BDG().partenaire === true, CONTRIB = () => !PART() && BDG().contributeur === true, TEST = () => BDG().testeur === true || BDG().contributeur === true || PART();
  // ---------- V.1.10.79 : Noisette de Platine, noisettes et boutique fictive (script 34) ----------
  // Lu et vérifié côté serveur ; l'onglet n'apparaît qu'aux détenteurs. Masquer le badge garde l'accès à la boutique.
  const NZA = () => !!St.nz?.actif;
  const nzIco = (sz = 18) => St.nz?.badge_img ? `<img src="${esc(St.nz.badge_img)}" alt="" style="width:${sz}px;height:${sz}px;border-radius:50%;object-fit:cover;vertical-align:-4px">` : "🌰";
  const nzBadgeAr = () => NZA() && St.nz.visible ? `<span class="badges"><span class="badge b-noisette">${nzIco()} Noisette de Platine</span></span>` : "";
  const nzN = (n) => `${Number(n || 0).toLocaleString("fr-FR")} 🌰`;
  const nzD = (d) => d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "";
  const NZ_LIB = { credit: "Reçu", debit: "Retiré", dotation: "Dotation", achat: "Achat", remboursement: "Remboursement" };
  const nzMsg = (e) => { const m = String(e?.message || "");
    return /solde/.test(m) ? "Solde insuffisant" : /rupture/.test(m) ? "Cet article est épuisé" : /limite/.test(m) ? "Tu as atteint la limite pour cet article"
      : /fermee/.test(m) ? "La boutique est fermée" : /indisponible/.test(m) ? "Cet article n'est plus disponible" : /reserve/.test(m) ? "Réservé à la Noisette de Platine"
      : /fetch|network|Failed/i.test(m) ? "Pas de connexion : la boutique a besoin d'internet" : "Impossible pour l'instant, réessaie"; };
  const nzBloque = (a) => a.stock != null && a.stock <= 0 ? "Épuisé" : a.limite_par_archer && a.deja >= a.limite_par_archer ? "Déjà acquis" : Number(St.nz.solde) < a.prix ? "Solde insuffisant" : "";
  // V.1.10.167 : avatar et cadre portés (script 59) ; seuls les dessins de la boutique se portent
  const nzRecu = (x) => { St.nz = x; if (St.data?.archer && x && "tenue" in x) St.data.archer.tenue = x.tenue; };
  const nzPort = (q) => { const m = String(q.image || "").match(/\/boutique\/(avatar|cadre)-([a-z]{2,20})\.svg$/); return m ? { type: m[1], cle: m[2] } : null; };
  const nzPorte = (q) => { const p = nzPort(q); return !!p && St.data?.archer?.tenue?.[p.type] === p.cle; };
  async function nzPorter(type, acq) { const t = await API.porter(who(), type, acq); St.data.archer.tenue = t; if (St.nz) St.nz.tenue = t; }
  // choisir un avatar habituel retire celui de la boutique (le cadre reste)
  const nzOterAvatar = async () => { if (St.data.archer.tenue?.avatar && API.porter) await nzPorter("avatar", null); };
  const nzBtnPorter = (q) => { const p = nzPort(q); if (!p || !API.porter) return ""; const on = nzPorte(q);
    return `<div class="bar" style="gap:6px">${on ? `<span class="tirline" style="margin:0">✓ Tu le portes</span>` : ""}<span class="grow"></span><button class="btn${on ? "" : " primary"}" data-act="nz-porter" data-t="${p.type}" data-q="${on ? "" : esc(q.id)}">${on ? "Retirer" : "Porter"}</button></div>`; };
  // V.1.10.168 : trier et filtrer la boutique (catégorie, prix, nom, à ma portée, pas encore acquis)
  const NZ_TRIS = [["", "Boutique"], ["prix", "Prix croissant"], ["prix-", "Prix décroissant"], ["nom", "Nom"]];
  const NZ_VUES = [["", "Tous les articles"], ["portee", "À ma portée"], ["reste", "Pas encore acquis"]];
  const nzTrier = (l, tri) => [...l].sort(tri === "prix" ? (a, b) => a.prix - b.prix : tri === "prix-" ? (a, b) => b.prix - a.prix : tri === "nom" ? (a, b) => String(a.nom).localeCompare(String(b.nom), "fr") : () => 0);
  const nzGarde = (a) => St.nzVue === "portee" ? !nzBloque(a) : St.nzVue === "reste" ? !(a.deja > 0) : true;
  const nzChoix = (id, lib, l, v) => `<label class="f" for="${id}" style="flex:1;min-width:150px">${lib}<select id="${id}" data-nzchoix="${id}">${l.map(([k, t]) => `<option value="${k}" ${(v || "") === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  function nzOutils(arts, cats) {
    const l = cats.filter((c) => arts.some((a) => a.categorie_id === c.id)), cur = l.some((c) => String(c.id) === St.nzCat) ? St.nzCat : "";
    return `${l.length > 1 ? `<div class="chips" role="group" aria-label="Catégorie">${[["", "Tout"], ...l.map((c) => [String(c.id), c.nom])].map(([k, n]) => `<button class="chip" data-act="nz-cat" data-k="${esc(k)}" aria-pressed="${cur === k}">${esc(n)} (${k ? arts.filter((a) => String(a.categorie_id) === k).length : arts.length})</button>`).join("")}</div>` : ""}
      <div class="bar" style="gap:10px;flex-wrap:wrap;align-items:flex-end">${nzChoix("nzTri", "Trier par", NZ_TRIS, St.nzTri)}${nzChoix("nzVue", "Afficher", NZ_VUES, St.nzVue)}</div>`;
  }
  async function nzRecharger() { try { nzRecu(await API.noisettes(who())); } catch (e) { /* garde l'état connu */ } header(); render(); }
  // V.1.10.169 (script 60) : tous les archers gagnent des noisettes ; la boutique reste réservée à la Noisette de Platine
  const nzGagne = () => St.nz?.solde != null;
  const nzVuKey = (r) => `carnet-nz-remise-${who()?.archer_id || ""}-${r.id}`;
  const nzComment = () => `<details class="card" ${NZA() ? "" : "open"}><summary><b>Comment gagner des noisettes ?</b></summary><div class="list">${[["🏆 Podium en concours officiel", "200, 150 ou 100, quand ton entraîneur valide les résultats"], ["🤝 Aide ou bonne action à l'entraînement", "10, données par ton entraîneur"],
      ["🥉 Badge testeur, contributeur ou partenaire", "10, 25 ou 50 chaque mois"], ["🏅 Bénévolat", "une fois par an, sur proposition de ton entraîneur"]].map(([t, m]) => `<div class="row"><span class="main"><span class="t">${t}</span><span class="m">${m}</span></span></div>`).join("")}</div></details>`;
  const nzHisto = (m) => `<h2 class="sec">Historique</h2>${m.length ? `<div class="list">${m.map((x) => `<div class="row"><span class="main"><span class="t">${esc(NZ_LIB[x.type] || x.type)} : ${x.montant > 0 ? "+" : ""}${x.montant} 🌰</span><span class="m">${nzD(x.created_at)}${x.motif ? " · " + esc(x.motif) : ""} · solde ${x.solde_apres} 🌰</span></span></div>`).join("")}</div>` : `<p class="notice">Aucune opération pour l'instant.</p>`}`;
  function nzNotif() {
    const c = St.nz?.campagne, r = St.nz?.remise;
    if (c) return `<div class="card"><h3 class="hub-h">🏅 ${esc(c.titre)}</h3>${c.message ? `<p style="margin:0;white-space:pre-line">${esc(c.message)}</p>` : ""}<span class="tirline" style="margin:0">Les entraîneurs proposent des personnes jusqu'au ${nzD(c.fin + "T12:00:00")}. Surprise à la remise !</span></div>`;
    if (!r || (!r.montant && !(r.laureats || []).length) || lsGet(nzVuKey(r), 0)) return "";
    return `<div class="card rt-notif"><h3 class="hub-h">${r.montant ? "🎉 Bravo, tu es récompensé·e !" : `🏅 ${esc(r.titre)}`}</h3>${r.montant ? `<p style="margin:0"><b>${esc(r.titre)}</b> : +${r.montant} 🌰<br>« ${esc(r.raison)} »</p>` : ""}
      ${(r.laureats || []).length ? `<span class="tirline" style="margin:0">Récompensés cette année : ${r.laureats.map(esc).join(", ")}</span>` : ""}<div class="bar"><span class="grow"></span><button class="btn" data-act="nz-remise-vu">OK</button></div></div>`;
  }
  function vNoisettes() {
    return `<div class="card"><div class="bar" style="align-items:center;gap:10px;flex-wrap:wrap"><span style="font-size:2.2rem;line-height:1">🌰</span><div style="flex:1;min-width:160px"><b style="font-size:1.15rem">Mes noisettes</b><br><span class="tirline" style="margin:0">Elles n'ont aucune valeur réelle</span></div>
      <div class="score"><b>${Number(St.nz.solde || 0).toLocaleString("fr-FR")}</b><span>🌰 noisettes</span></div></div></div>
      <p class="notice">🔒 La boutique (avatars, cadres…) s'ouvre avec la <b>Noisette de Platine</b>. En attendant, tes noisettes s'additionnent et restent à toi.</p>${nzComment()}${nzHisto(St.nz.mouvements || [])}`;
  }
  function vBoutique() {
    if (!NZA()) return nzGagne() ? vNoisettes() : `<p class="notice">La boutique est réservée aux détenteurs de la Noisette de Platine.</p>`;
    const z = St.nz, b = z.boutique || {}, sub = St.nzSub || "boutique", subs = [["boutique", "Boutique"], ["mes", "Mes articles"], ["noisettes", "Mes noisettes"]];
    let h = `<div class="card"><div class="bar" style="align-items:center;gap:10px;flex-wrap:wrap"><span style="font-size:2.2rem;line-height:1">${nzIco(44)}</span>
      <div style="flex:1;min-width:160px"><b style="font-size:1.15rem">${esc(b.nom || "Boutique des noisettes")}</b><br><span class="tirline" style="margin:0">Boutique fictive Dumoulin Archery · les noisettes n'ont aucune valeur réelle</span></div>
      <div class="score"><b>${Number(z.solde || 0).toLocaleString("fr-FR")}</b><span>🌰 noisettes</span></div></div>${b.presentation ? `<p style="margin:8px 0 0;white-space:pre-line">${esc(b.presentation)}</p>` : ""}</div>
      <div class="chips" role="tablist" aria-label="Boutique">${subs.map(([k, l]) => `<button class="chip" role="tab" data-act="nz-sub" data-k="${k}" aria-pressed="${sub === k}" aria-selected="${sub === k}">${l}</button>`).join("")}</div>`;
    if (sub === "boutique") {
      const arts = z.articles || [], cats = z.categories || [];
      if (b.active === false) h += `<p class="notice">La boutique est fermée pour le moment. Ton solde et tes articles sont conservés.</p>`;
      else if (!arts.length) h += `<p class="notice">${esc(b.message_vide || "De nouvelles surprises arriveront prochainement dans la boutique des noisettes !")}</p>`;
      else {
        const carte = (a) => { const bl = nzBloque(a);
          return `<div class="card nz-art">${a.image ? `<img class="nz-img" src="${esc(a.image)}" alt="">` : ""}<b>${esc(a.nom)}</b>${a.desc_courte ? `<span>${esc(a.desc_courte)}</span>` : ""}
            <span class="tirline" style="margin:0">${nzN(a.prix)} · ${a.stock == null ? "disponible" : a.stock > 0 ? `plus que ${a.stock}` : "épuisé"}${a.limite_par_archer ? ` · ${a.limite_par_archer} max par archer` : ""}${a.fin ? ` · jusqu'au ${nzD(a.fin)}` : ""}</span>
            <div class="bar" style="gap:6px"><button class="btn ghost" data-act="nz-detail" data-id="${a.id}">Détails</button><span class="grow"></span><button class="btn primary" data-act="nz-acheter" data-id="${a.id}" ${bl ? "disabled" : ""}>${bl || "Acquérir"}</button></div></div>`; };
        const cat = cats.some((c) => String(c.id) === St.nzCat && arts.some((a) => a.categorie_id === c.id)) ? St.nzCat : "";
        const groupes = [...cats.filter((c) => !cat || String(c.id) === cat).map((c) => [c.nom, arts.filter((a) => a.categorie_id === c.id)]), ...(cat ? [] : [[cats.length ? "Autres" : "", arts.filter((a) => !cats.some((c) => c.id === a.categorie_id))]])].map(([nom, l]) => [nom, nzTrier(l.filter(nzGarde), St.nzTri)]).filter(([, l]) => l.length);
        h += nzOutils(arts, cats) + (groupes.length ? "" : `<p class="notice">Aucun article ne correspond à ton choix.</p>`);
        h += groupes.map(([nom, l]) => `${nom ? `<h2 class="sec">${esc(nom)}</h2>` : ""}<div class="nz-grid">${l.map(carte).join("")}</div>`).join("");
      }
    }
    if (sub === "mes") {
      const l = (z.acquisitions || []).filter((q) => q.statut === "active"), an = (z.acquisitions || []).filter((q) => q.statut !== "active");
      h += l.length ? `<div class="nz-grid">${l.map((q) => `<div class="card nz-art">${q.image ? `<img class="nz-img" src="${esc(q.image)}" alt="">` : `<span style="font-size:2rem">🎁</span>`}<b>${esc(q.nom)}</b><span class="tirline" style="margin:0">Acquis le ${nzD(q.created_at)} · ${nzN(q.prix)}</span>${nzBtnPorter(q)}</div>`).join("")}</div>`
        : `<p class="notice">Tu n'as encore rien acquis. Les articles que tu choisis dans la boutique se rangent ici.</p>`;
      if (an.length) h += `<h2 class="sec">Annulés</h2><div class="list">${an.map((q) => `<div class="row"><span class="main"><span class="t">${esc(q.nom)}</span><span class="m">${nzD(q.created_at)} · annulé${q.rembourse ? `, ${nzN(q.prix)} remboursées` : ""}</span></span></div>`).join("")}</div>`;
    }
    if (sub === "noisettes") {
      const m = z.mouvements || [], somme = (f) => m.filter(f).reduce((s, x) => s + Math.abs(x.montant), 0);
      h += `<div class="hub-stats"><div class="hub-stat"><div class="hub-stat-top"><span>Reçues</span></div><b>${nzN(somme((x) => x.montant > 0 && x.type !== "remboursement"))}</b><small>dotation et ajouts</small></div>
        <div class="hub-stat"><div class="hub-stat-top"><span>Dépensées</span></div><b>${nzN(somme((x) => x.montant < 0))}</b><small>achats et retraits</small></div></div>
        ${somme((x) => x.type === "remboursement") ? `<p class="tirline">Remboursements : ${nzN(somme((x) => x.type === "remboursement"))}</p>` : ""}
        ${St.nz.gains ? nzComment() : ""}${nzHisto(m)}`;
    }
    return h;
  }
  function nzParamsCard() {
    if (!NZA()) return "";
    return `<section class="card"><h3 class="hub-h">${nzIco(22)} Noisette de Platine</h3>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-act="nz-vis" ${St.nz.visible ? "checked" : ""} ${PREVIEW ? "disabled" : ""}> Afficher la Noisette de Platine sur mon profil</label>
      <span class="tirline">Si tu la masques, tu gardes ton solde et l'accès à la boutique.</span></section>`;
  }
  function nzFiche(a, achat) {
    const el = $("#sheet"), z = St.nz, apres = Number(z.solde) - a.prix, bl = nzBloque(a);
    el.innerHTML = `<div class="sheet-bg"><form class="sheet" id="nz-f" role="dialog" aria-label="${esc(a.nom)}"><h3>${esc(a.nom)}</h3>
      ${a.image ? `<img src="${esc(a.image)}" alt="" style="max-width:100%;border-radius:12px">` : ""}
      ${a.desc_longue || a.desc_courte ? `<p style="white-space:pre-line;margin:0">${esc(a.desc_longue || a.desc_courte)}</p>` : ""}
      <p style="margin:0"><b>${nzN(a.prix)}</b>${achat && !bl ? ` · ton solde : ${nzN(z.solde)} → ${nzN(apres)}` : ""}</p>
      ${achat && !bl ? `<span class="tirline">Confirmes-tu l'acquisition ? Les noisettes sont fictives : aucun argent réel.</span>` : bl ? `<span class="tirline">${esc(bl)}</span>` : ""}
      <div class="acts"><button type="button" class="btn" id="nz-x">${achat && !bl ? "Annuler" : "Fermer"}</button>${!bl && !PREVIEW ? `<button class="btn primary">${achat ? "Confirmer" : "Acquérir…"}</button>` : ""}</div></form></div>`;
    $("#nz-x").addEventListener("click", () => { el.innerHTML = ""; });
    const cle = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); // même clé si on valide deux fois : un seul achat
    $("#nz-f").addEventListener("submit", async (ev) => {
      ev.preventDefault(); if (!achat) { nzFiche(a, true); return; }
      const b = ev.target.querySelector(".primary"); if (!b || b.disabled) return; b.disabled = true; b.textContent = "…";
      try { await API.acheter(who(), a.id, cle); el.innerHTML = ""; toast(`🎉 « ${a.nom} » est dans tes articles !`); St.nzSub = "mes"; await nzRecharger(); }
      catch (e) { b.disabled = false; b.textContent = "Confirmer"; toast(nzMsg(e)); el.innerHTML = ""; await nzRecharger(); }
    });
  }
  function nzAct(t) {
    const k = t.dataset.act;
    if (k === "nz-sub") { St.nzSub = t.dataset.k; render(); return; }
    if (k === "nz-remise-vu") { lsSet(nzVuKey(St.nz.remise), 1); render(); return; }
    if (k === "nz-cat") { St.nzCat = t.dataset.k; render(); return; }
    if (k === "nz-porter") { if (t.disabled) return; t.disabled = true; const ty = t.dataset.t, q = t.dataset.q ? Number(t.dataset.q) : null, nom = ty === "cadre" ? "Cadre" : "Avatar";
      nzPorter(ty, q).then(() => { toast(q ? `${nom} porté : il s'affiche sur ton profil` : `${nom} retiré`); header(); render(); })
        .catch((e) => { toast(nzMsg(e)); render(); }); return; }
    if (k === "nz-vis") { if (PREVIEW || !API.noisetteAfficher) return; const v = t.checked;
      API.noisetteAfficher(who(), v).then(() => { St.nz.visible = v; toast(v ? "La Noisette de Platine s'affiche sur ton profil" : "Noisette masquée : tu gardes l'accès à la boutique"); header(); render(); })
        .catch((e) => { toast(nzMsg(e)); render(); }); return; }
    const a = (St.nz?.articles || []).find((x) => String(x.id) === t.dataset.id);
    if (a && (k === "nz-detail" || k === "nz-acheter")) nzFiche(a, k === "nz-acheter");
  }
  const THEMES_AR = () => (PART() ? [["", "Normal"], ["or", "Or et marine"], ["argent", "Argent"]] : [["", "Normal"], ["argent", "Argent"]]);
  // avantage ouvert par l'entraîneur pour cet archer (onglet ★ Partenaires › Membres)
  const AVT = (k) => !!St.data?.archer && (window.CarnetBadges?.avantage ? window.CarnetBadges.avantage(St.data.archer, k) : TEST());
  const RT = () => window.CarnetRetours || { statuts: [], lib: (k) => k, type: {}, clos: [], parcours: "" };
  function applyArTheme() {
    if (PREVIEW || TESTW) return;
    let v = AVT("perso") ? prefs().themeAr || "" : ""; if (!THEMES_AR().some(([k]) => k === v)) v = ""; const r = document.documentElement;
    if (v) r.setAttribute("data-ar-theme", v); else r.removeAttribute("data-ar-theme");
  }
  // réponses de l'entraîneur pas encore lues (gardé sur cet appareil)
  const rtVuKey = () => "carnet-rt-vu-" + (who()?.archer_id || "");
  const rtCle = (r) => r.id + ":" + (r.reponse || "").length + ":" + (r.statut || "");
  const rtNonVus = () => { const v = new Set(lsGet(rtVuKey(), [])); return (St.data?.retours || []).filter((r) => r.reponse && !v.has(rtCle(r))); };
  const rtMarquerVus = () => lsSet(rtVuKey(), (St.data?.retours || []).map(rtCle));
  // ---------- V.1.10 : espace partenaire (fil, carte, bilan de saison, stage personnalisé) ----------
  const filVuKey = () => "carnet-fil-vu-" + (who()?.archer_id || "");
  const filNonLus = () => { if (!PART() || !AVT("fil")) return []; const v = Number(lsGet(filVuKey(), 0)) || 0, me = who()?.archer_id; return (St.data?.fil || []).filter((m) => m.auteur !== me && (m.createdAt || 0) > v); };
  function vFilAr() {
    const msgs = St.data.fil, me = who()?.archer_id, vu = Number(lsGet(filVuKey(), 0)) || 0;
    if (msgs == null) return `<p class="notice">Le fil n'est pas disponible pour l'instant (ton entraîneur doit mettre l'appli à jour).</p>`;
    setTimeout(() => { lsSet(filVuKey(), Date.now()); header(); const l = $("#ar-fil-l"); if (l) l.scrollTop = l.scrollHeight; }, 0);
    return `<div class="card"><span class="tirline" style="margin:0">Le fil entre ton entraîneur et tous les archers partenaires : tout le monde lit tout.</span>
      <div class="fil-l" id="ar-fil-l">${msgs.length ? msgs.map((m) => `<div class="fil-m${m.auteur === me ? " moi" : ""}${m.auteur !== me && (m.createdAt || 0) > vu ? " nv" : ""}"><span class="fil-n">${esc(m.auteur === me ? "Toi" : m.auteur === "coach" ? "Ton entraîneur" : m.nom || "Partenaire")} · ${esc(new Date(m.createdAt || 0).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</span><span class="fil-t">${esc(m.texte)}</span></div>`).join("") : `<p class="tirline">Aucun message pour l'instant.</p>`}</div>
      ${API.filEcrire ? `<div class="bar" style="align-items:flex-end"><textarea id="ar-fil-txt" maxlength="1500" rows="2" style="flex:1;min-height:44px" placeholder="Écris au groupe…" aria-label="Message au fil des partenaires"></textarea><button class="btn primary" data-act="fil-ar-send">Envoyer</button></div>` : ""}
      <div class="bar"><span class="grow"></span><button class="btn ghost" data-act="fil-ar-maj">↻ Actualiser</button></div></div>`;
  }
  function vCarte() {
    const a = St.data.archer, end = saisonOf(today()), clubs = (St.data.clubs || []).map((c) => c.nom).filter(Boolean).join(" · "), logo = window.CARNET_AUTEUR?.logo;
    return `<div class="pcard"><div class="pcard-top">${logo ? `<img src="${logo}" alt="" width="54" height="54">` : ""}<div><b>Dumoulin Archery</b><small>Saison ${end - 1}-${end}</small></div></div>
      <div class="pcard-mid">${window.CarnetAvatar ? window.CarnetAvatar.svg(a, 76) : ""}<div><span class="pcard-nom">${esc(name(a))}</span><span class="pcard-titre">🥇 Archer partenaire</span>${clubs ? `<small>${esc(clubs)}</small>` : ""}</div></div>
      <div class="pcard-bas">Carte de partenaire · Carnet d'entraînement</div></div>
      <div class="bar"><button class="btn" data-act="print-pcard">🖨 Imprimer / PDF</button><span class="tirline" style="margin:0">À montrer, ou à imprimer.</span></div>`;
  }
  function vBilan() {
    const end = St.saison, key = `${end - 1}-${end}`, ok = (d) => d && saisonOf(d) === end;
    const ent = (St.data.entrees || []).filter((e) => ok(e.date)), tot = ent.reduce((n, e) => n + vol(e), 0);
    const mois = {}; ent.forEach((e) => { const k = e.date.slice(0, 7); mois[k] = (mois[k] || 0) + vol(e); });
    const ms = Object.keys(mois).filter((k) => mois[k] > 0).sort(), max = Math.max(1, ...Object.values(mois));
    const tc = {}; ent.filter((e) => !e.concoursId).forEach((e) => { const p = num(e.scoreCompte ?? e.auto?.scoreCompte); if (p == null) return; const d = e.tcDistance ? e.tcDistance + " m" : "tir compté"; if (!tc[d] || p > tc[d].p) tc[d] = { p, date: e.date }; });
    const co = (St.data.concours || []).filter((c) => ok(c.date) && num(c.resultat?.score) != null).sort((p, q) => p.date.localeCompare(q.date));
    const ev = (St.data.evaluations || []).filter((x) => ok(x.date)).sort((p, q) => p.date.localeCompare(q.date)), acq = (x) => { const p = grCompte(x), n = p[p.length - 1]; return ev.some((y) => y.grille) ? `${n} / ${grCrits(grilleDe(x)).length}` : n; };
    const o = (St.data.carnets || []).find((x) => x.saison === key)?.objectifs || {};
    const sec = (t, h) => h ? `<div class="bl-sec"><h4>${t}</h4>${h}</div>` : "";
    return `<div class="bar"><button class="btn" data-saison="-1" aria-label="Saison précédente">‹</button><b>Saison ${end - 1}-${end}</b><button class="btn" data-saison="1" aria-label="Saison suivante">›</button><span class="grow"></span><button class="btn" data-act="print-bilan">🖨 Imprimer / PDF</button></div>
      <div class="bilan-page card"><div class="bl-head"><div>${window.CarnetAvatar ? window.CarnetAvatar.svg(St.data.archer, 56) : ""}</div><div><span class="bl-t">Bilan de saison ${end - 1}-${end}</span><b class="bl-nom">${esc(name(St.data.archer))}</b><small>${PART() ? "🥇 Archer partenaire" : "🥈 Contributeur"} · Dumoulin Archery</small></div></div>
        <div class="hub-stats"><div class="hub-stat"><div class="hub-stat-top"><span>Flèches tirées</span></div><b class="c-gold">${tot.toLocaleString("fr-FR")}</b><small>notées dans ton carnet</small></div>
          <div class="hub-stat"><div class="hub-stat-top"><span>Concours avec score</span></div><b class="c-cyan">${co.length}</b><small>${co.length ? "meilleur : " + Math.max(...co.map((c) => num(c.resultat.score))) + " pts" : "—"}</small></div></div>
        ${sec("Volume mois par mois", ms.length ? `<div class="bl-mois">${ms.map((k) => `<div class="bl-m"><span>${esc(dObj(k + "-15").toLocaleDateString("fr-FR", { month: "short" }))}</span><i style="width:${Math.round((mois[k] / max) * 100)}%"></i><b>${mois[k]}</b></div>`).join("")}</div>` : "")}
        ${sec("Meilleurs tirs comptés", Object.keys(tc).length ? Object.entries(tc).map(([d, x]) => `<div class="eq-l"><span>${esc(d)}</span><b>${x.p} pts</b></div>`).join("") : "")}
        ${sec("Concours", co.map((c) => `<div class="eq-l"><span>${esc(dObj(c.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))} · ${esc(c.nom || c.lieu || "Concours")}</span><b>${esc(c.resultat.score)} pts</b></div>`).join(""))}
        ${sec("Évaluations techniques", ev.length >= 2 ? `<div class="eq-l"><span>Critères acquis</span><b>${acq(ev[0])} → ${acq(ev[ev.length - 1])}</b></div>` : ev.length === 1 ? `<div class="eq-l"><span>Critères acquis</span><b>${acq(ev[0])}</b></div>` : "")}
        ${sec("Mes objectifs", [["processus", "Processus"], ["classement", "Classement"], ["score", "Score"]].filter(([k]) => o[k]).map(([k, l]) => `<div class="eq-l"><span>${l}</span><b>${esc(o[k])}</b></div>`).join(""))}
        ${!tot && !co.length && !ev.length ? `<p class="tirline">Rien de noté pour cette saison.</p>` : ""}</div>`;
  }
  function vStagePerso() {
    const dem = (St.data.retours || []).filter((r) => r.type === "stage");
    return `<div class="card ar-avant"><h3 class="hub-h">🎯 Stage personnalisé</h3><span class="tirline" style="margin:0">Demande à ton entraîneur un stage rien que pour toi : ce que tu veux travailler, tes disponibilités. Quand il l'organise, le stage apparaît dans tes entraînements.</span>
      ${API.retour ? `<div><button class="btn primary" data-act="stage-dem">Demander un stage</button></div>` : ""}</div>
      ${dem.map((r) => `<div class="card" style="gap:4px"><div class="bar" style="align-items:center"><b>🎯 Ma demande</b><span class="grow"></span><span class="rt-st s-${esc(r.statut)}">${esc(RT().lib(r.statut))}</span></div><span class="tirline" style="margin:0">${esc(dObj(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}</span><span style="white-space:pre-wrap">${esc(r.texte)}</span>${r.reponse ? `<div class="rt-rep"><b>Ton entraîneur :</b> <span style="white-space:pre-wrap">${esc(r.reponse)}</span></div>` : ""}</div>`).join("")}`;
  }
  function stageForm() {
    const el = $("#sheet");
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="st-form"><h3>🎯 Demander un stage personnalisé</h3>
      <label class="f">Ce que tu veux travailler<textarea name="obj" required maxlength="800" rows="4" placeholder="Ex. préparer le championnat, mental en finale, réglage de mon arc…"></textarea></label>
      <label class="f">Tes disponibilités<input name="dispo" maxlength="300" placeholder="Ex. week-ends de février, vacances de printemps"></label>
      <label class="f">Durée souhaitée<select name="duree"><option>Une demi-journée</option><option selected>Une journée</option><option>Deux jours</option><option>À voir ensemble</option></select></label>
      <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Envoyer</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    $("#st-form").addEventListener("submit", async (ev) => {
      ev.preventDefault(); const f = new FormData(ev.target), t = `${String(f.get("obj")).trim()}\nDisponibilités : ${String(f.get("dispo") || "à voir").trim() || "à voir"}\nDurée : ${f.get("duree")}`;
      const btn = ev.target.querySelector(".primary"); btn.disabled = true;
      try { await API.retour(who(), "stage", t); el.innerHTML = ""; toast("Demande de stage envoyée à ton entraîneur"); try { St.data.retours = await API.mesRetours(who()); } catch (e) { /* rien */ } render(); }
      catch (err) { btn.disabled = false; toast(/type inconnu|function/i.test(err.message) ? "Ton entraîneur doit d'abord mettre l'appli à jour (script 19)." : "Non envoyé : " + err.message); }
    });
  }
  function vPartenaire() {
    let pt = St.ptab || "fil"; const nf = filNonLus().length, nr = rtNonVus().length;
    const tabs = [["fil", `💬 Fil${nf ? ` (${nf})` : ""}`], ["carte", "Ma carte"], ["bilan", "Mon bilan"], ["stage", "Stage perso"], ["retours", `Mes retours${nr ? ` (${nr})` : ""}`]].filter(([k]) => k === "retours" || AVT(k));
    if (!tabs.some(([k]) => k === pt)) pt = St.ptab = tabs[0][0];
    const body = { fil: vFilAr, carte: vCarte, bilan: vBilan, stage: vStagePerso, retours: () => vRetours(true) }[pt] || vFilAr;
    return `<div class="chips" role="tablist" aria-label="${PART() ? "Espace partenaire" : "Espace contributeur"}">${tabs.map(([k, l]) => `<button class="chip" role="tab" data-ptab="${k}" aria-pressed="${pt === k}">${l}</button>`).join("")}</div>${body()}`;
  }
  function vRetours(dansPart) {
    if ((PART() || (CONTRIB() && AVT("bilan"))) && !dansPart) return vPartenaire();
    const rts = St.data.retours || [];
    const h = `<div class="card ar-avant"><h3 class="hub-h">${PART() ? "🥇 Mes retours de partenaire" : CONTRIB() ? "🥈 Mes retours de contributeur" : "🥉 Mes retours de testeur"}</h3>
      <span class="tirline" style="margin:0">Envoie à ton entraîneur un problème rencontré dans l'appli ou une idée. Tu suis ici où ça en est et ses réponses.</span>
      ${API.retour && AVT("retours") ? `<div class="acts-w"><button class="btn" data-act="retour-bug">🐞 Signaler un problème</button><button class="btn" data-act="retour-idee">💡 Proposer une idée</button></div>` : ""}</div>
      ${rts.length ? rts.map((r) => `<div class="card" style="gap:4px"><div class="bar" style="align-items:center"><b>${RT().type[r.type] || "Retour"}</b><span class="grow"></span><span class="rt-st s-${esc(r.statut)}">${esc(RT().lib(r.statut))}</span></div>
        <span class="tirline" style="margin:0">${esc(dObj(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }))}</span>
        <span style="white-space:pre-wrap">${esc(r.texte)}</span>${r.reponse ? `<div class="rt-rep"><b>Ton entraîneur :</b> <span style="white-space:pre-wrap">${esc(r.reponse)}</span></div>` : ""}</div>`).join("") : `<p class="notice">Tu n'as encore rien envoyé.</p>`}`;
    rtMarquerVus();
    return h;
  }
  function vAvantages() {
    const rts = St.data.retours || [];
    const nv = rtNonVus().length, nf = filNonLus().length;
    return `${nv ? `<div class="card rt-notif"><div class="bar" style="align-items:center"><span>🔔 <b>Ton entraîneur a répondu à ${nv > 1 ? nv + " de tes retours" : "un de tes retours"}</b></span><span class="grow"></span><button class="btn primary" data-atab="retours" data-ptab-go="retours">Voir</button></div></div>` : ""}
      ${nf ? `<div class="card rt-notif"><div class="bar" style="align-items:center"><span>💬 <b>${nf} nouveau${nf > 1 ? "x" : ""} message${nf > 1 ? "s" : ""}</b> dans le fil des partenaires</span><span class="grow"></span><button class="btn primary" data-atab="retours" data-ptab-go="fil">Voir</button></div></div>` : ""}
      <div class="card ar-avant"><h3 class="hub-h">${PART() ? "🥇 Ton espace partenaire" : CONTRIB() ? "🥈 Ton espace contributeur" : "🥉 Ton espace testeur"}</h3>
      <span class="tirline" style="margin:0">${PART() ? "Merci pour ton partenariat ! Tes idées de terrain font avancer l'appli." : CONTRIB() ? "Merci pour ta contribution ! Tu aides l'appli à grandir." : "Merci de tester les nouveautés !"} Un problème, une idée ? Envoie-les directement à ton entraîneur.</span>
      <div class="acts-w">${API.retour && !PREVIEW && AVT("retours") ? `<button class="btn" data-act="retour-bug">🐞 Signaler un problème</button><button class="btn" data-act="retour-idee">💡 Proposer une idée</button>` : ""}
        ${rts.length ? `<button class="btn ghost" data-atab="retours">Mes retours (${rts.length})</button>` : ""}
        ${RT().parcours && AVT("parcours") ? `<a class="btn ghost" href="${RT().parcours}" target="_blank" rel="noopener">🌲 Appli Tir Parcours</a>` : ""}</div>
      ${AVT("perso") ? `<span class="tirline" style="margin:0">Thèmes et avatars réservés à ton badge : dans tes Paramètres.</span>` : ""}
      ${CONTRIB() && AVT("bilan") ? `<div class="acts-w"><button class="btn ghost" data-atab="retours" data-ptab-go="bilan">📊 Mon bilan de saison</button></div>` : ""}</div>`;
  }
  function retourForm(type) {
    const el = $("#sheet"), bug = type === "bug";
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="rt-form"><h3>${bug ? "🐞 Signaler un problème" : "💡 Proposer une idée"}</h3>
      <label class="f">${bug ? "Qu'est-ce qui ne va pas ?" : "Ton idée"}<textarea name="t" required minlength="3" maxlength="1800" rows="6" placeholder="${bug ? "Ex. Sur l'onglet Concours, quand je touche « Ajouter », rien ne se passe." : "Ex. Pouvoir noter la météo sur un tir compté."}"></textarea></label>
      <span class="tirline">${bug ? "Dis sur quel écran tu étais et ce que tu faisais. La version de l'appli et ton appareil sont ajoutés tout seuls." : "Ton entraîneur la verra tout de suite et te dira ce qu'il en pense."}</span>
      <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Envoyer</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    $("#rt-form").addEventListener("submit", async (ev) => {
      ev.preventDefault(); let t = new FormData(ev.target).get("t").trim(); if (t.length < 3) return;
      if (bug) { const ua = navigator.userAgent, app = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone/iPad" : /Windows/i.test(ua) ? "Windows" : /Mac/i.test(ua) ? "Mac" : "autre";
        t += `\n\n— ${window.CARNET_VERSION ? "V." + window.CARNET_VERSION.v : "version ?"} · ${app}${window.matchMedia?.("(display-mode: standalone)").matches ? " · appli installée" : " · navigateur"} · écran ${innerWidth}×${innerHeight}`; }
      const btn = ev.target.querySelector(".primary"); btn.disabled = true;
      try { await API.retour(who(), type, t); el.innerHTML = ""; toast(bug ? "Merci ! Problème envoyé à ton entraîneur" : "Merci ! Idée envoyée à ton entraîneur");
        try { St.data.retours = await API.mesRetours(who()); } catch (e) { /* liste rechargée plus tard */ } render(); }
      catch (err) { btn.disabled = false; toast(/archer_retour|function/i.test(err.message) ? "Ton entraîneur doit d'abord mettre l'appli à jour (script 17)." : /trop de retours/.test(err.message) ? "Beaucoup d'envois aujourd'hui : réessaie demain." : "Non envoyé : " + err.message); }
    });
  }
  function retoursListe() {
    const el = $("#sheet"), rts = St.data.retours || [];
    el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet"><h3>Mes retours</h3>
      ${rts.length ? rts.map((r) => `<div class="card" style="gap:4px"><div class="bar" style="align-items:center"><b>${RT().type[r.type] || "Retour"}</b><span class="grow"></span><span class="rt-st s-${esc(r.statut)}">${esc(RT().lib(r.statut))}</span></div>
        <span class="tirline" style="margin:0">${esc(dObj(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}</span>
        <span style="white-space:pre-wrap">${esc(r.texte)}</span>${r.reponse ? `<div class="rt-rep"><b>Ton entraîneur :</b> <span style="white-space:pre-wrap">${esc(r.reponse)}</span></div>` : ""}</div>`).join("") : `<p class="tirline">Rien d'envoyé pour l'instant.</p>`}
      <div class="acts"><button type="button" class="btn" data-close>Fermer</button></div></div></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
  }
  function render() {
    header(); applyArTheme();
    let h = "";
    if (PREVIEW || TESTW) h += "";
    else if (St.list.length > 1) h += `<div class="chips" role="group" aria-label="Archer">${St.list.map((a, i) => `<button class="chip" data-who="${i}" aria-pressed="${i === St.cur}">${esc(name(a))}</button>`).join("")}</div>`; // V.1.10.165 : « J'ai un autre code » seulement dans Paramètres › Mon compte
    if (St.err) h += `<p class="notice">${esc(St.err)}</p><button class="btn" data-act="reload">Réessayer</button>`;
    else if (!St.data) h += `<p class="notice">Chargement…</p>`;
    else h += ({ accueil: vAccueil, entrainement: vEntrainement, carnet: vEntrainement, evaluations: vEntrainement, concours: vConcours, documents: vDocs, animations: vAnimations, retours: vRetours, boutique: vBoutique, parametres: vParams }[St.tab] || vAccueil)();
    view.innerHTML = h;
  }
  // Réglages du chrono de l'archer : gardés sur son appareil
  const LSK = "carnet-chronos";
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } };
  // Préférences de l'archer, gardées sur cet appareil (une par archer suivi : frère, sœur…)
  const prefKey = () => "carnet-ar-prefs-" + (who()?.archer_id || "");
  const prefs = () => lsGet(prefKey(), {});
  const setPref = (k, v) => { const p = prefs(); if (v === "" || v == null) delete p[k]; else p[k] = v; lsSet(prefKey(), p); };
  // Nouveautés depuis la dernière visite : évaluations partagées, mots de l'entraîneur, documents, infos du club
  const vuKey = () => "carnet-ar-vu-" + (who()?.archer_id || "");
  // Messages de l'entraîneur : mots libres (collection mots) et mots laissés sur une séance ou un tir du carnet
  function motsListe() {
    const libres = (St.data.mots || []).map((x) => ({ kind: "libre", id: x.id, date: x.date, texte: x.texte, reponse: x.reponse, archive: !!x.archive }));
    const seances = St.data.entrees.filter((e) => String(e.commentaireCoach || "").trim() && !(e.date && archivee(saisonOf(e.date))))
      .map((e) => ({ kind: "seance", id: e.id, date: e.date, texte: e.commentaireCoach, reponse: e.reponseMot, archive: !!e.motArchive, e }));
    return [...libres, ...seances].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }
  function motHtml(x) {
    const d = x.date ? dObj(x.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";
    return `<div class="ar-mot-it${x.archive ? " arch" : ""}"><span class="tirline">${esc(d)}${x.kind === "seance" ? ` · sur <button class="lnk" data-entry="${esc(x.id)}">${esc(x.e.objectif || (x.e.concoursId ? "ton concours" : "ta séance"))}</button>` : ""}</span>
      <p>${esc(x.texte).replace(/\n/g, "<br>")}</p>
      ${x.reponse ? `<span class="ar-mot-rep">↩︎ Ta réponse : ${esc(x.reponse)}</span>` : ""}
      <span class="bar">${x.reponse ? "" : `<button class="btn" data-mot-rep="${x.kind}|${esc(x.id)}">↩︎ Répondre</button>`}<button class="btn ghost" data-mot-arch="${x.kind}|${esc(x.id)}|${x.archive ? "0" : "1"}">${x.archive ? "Remettre sur l'accueil" : "Archiver ✓"}</button></span></div>`;
  }
  async function motAction(kind, id, action, texte = "") {
    if (PREVIEW) { toast("Aperçu : l'archer pourra répondre ou archiver ici"); return; }
    try {
      if (kind === "libre") { await API.mot(who(), id, action, texte); const x = (St.data.mots || []).find((y) => y.id === id); if (x) Object.assign(x, action === "repondre" ? { reponse: texte, archive: true } : { archive: action === "archiver" }); }
      else { const v = action === "repondre" ? { reponseMot: texte, reponseMotLe: Date.now(), motArchive: true } : { motArchive: action === "archiver" }; await API.ecrire(who(), id, v); const e = St.data.entrees.find((y) => y.id === id); if (e) Object.assign(e, v); }
      toast(action === "repondre" ? "Réponse envoyée à ton entraîneur" : action === "archiver" ? "Message archivé" : "Message remis sur l'accueil"); render();
    } catch (err) { toast("Impossible : " + err.message); }
  }
  function motRepondre(kind, id) {
    const el = $("#sheet");
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="mot-form"><h3>Répondre à ton entraîneur</h3>
      <label class="f">Ta réponse<textarea name="t" required maxlength="1000" placeholder="Ex. Merci ! Je vais y penser samedi."></textarea></label>
      <span class="tirline">Ton entraîneur la verra sur ta fiche. Le message passera dans tes messages archivés.</span>
      <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Envoyer</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    $("#mot-form").addEventListener("submit", async (ev) => { ev.preventDefault(); const t = new FormData(ev.target).get("t").trim(); if (!t) return; el.innerHTML = ""; await motAction(kind, id, "repondre", t); });
  }
  function nouvItems() {
    const m = M(), it = [];
    (St.data.evaluations || []).forEach((x) => it.push({ k: "e:" + x.id, txt: `Une évaluation partagée (${dObj(x.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })})`, go: `data-eval="${esc(x.id)}" data-asub-go="evaluations"` }));
    (St.data.mots || []).filter((x) => !x.archive).forEach((x) => it.push({ k: "w:" + x.id + ":" + String(x.texte || "").length, txt: `Un message de ton entraîneur (${dObj(x.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })})`, go: `data-atab="accueil"` }));
    St.data.entrees.filter((x) => x.commentaireCoach && !x.motArchive).forEach((x) => it.push({ k: "m:" + x.id + ":" + x.commentaireCoach.length, txt: `Un mot de ton entraîneur (${dObj(x.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })})`, go: `data-entry="${esc(x.id)}"` }));
    if (m.has("documents")) (St.data.documents || []).forEach((x) => it.push({ k: "d:" + x.id, txt: `Document : ${x.titre || x.nomFichier || "nouveau document"}`, go: `data-atab="documents"` }));
    (St.data.annonces || []).forEach((x) => it.push({ k: "a:" + x.id, txt: `Info du club : ${x.titre || ""}`, go: `data-act="vu-info"` }));
    (St.data.infosAdmin || []).forEach((x) => it.push({ k: "ia:" + x.id + ":" + String(x.texte || "").length, txt: `Info Dumoulin Archery : ${x.titre || ""}`, go: `data-act="vu-info"` }));
    return it;
  }
  function nouveautes() {
    const it = nouvItems(), seen = lsGet(vuKey(), null);
    if (!seen) { lsSet(vuKey(), it.map((x) => x.k)); return []; } // première visite : rien de « nouveau »
    const s = new Set(seen); return it.filter((x) => !s.has(x.k));
  }
  const chronoStore = { list: () => lsGet(LSK, []), save: (l) => lsSet(LSK, l), last: () => lsGet(LSK + "-dernier", ""), setLast: (n) => lsSet(LSK + "-dernier", n) };
  // ---------- Accueil : infos du club et entraînements proposés ----------
  // Parties visibles, choisies par l'entraîneur (profil Découverte, Loisir, Compétiteur ou personnalisé)
  const M = () => (window.CarnetModules && St.data ? window.CarnetModules(St.data.archer, (St.data.concours || []).filter((c) => num(c.resultat?.score) != null).length, St.data.reglagesEspace || {}, (St.data.evaluations || []).length) : new Set(["seances", "carnet", "tir", "evals", "concours", "documents", "chrono"]));
  const TC = () => M().has("tir") || M().has("impacts"); // noter un tir compté (score) ; la cible seulement avec « impacts »
  const ENC = () => ["encadrant", "les-deux"].includes(St.data.archer?.role);
  const clubNom = (id) => (St.data.clubs || []).find((c) => c.id === id)?.nom || "";
  function vAccueil() {
    const ann = (St.data.annonces || []).slice().sort((a, b) => (b.important ? 1 : 0) - (a.important ? 1 : 0) || (b.date || "").localeCompare(a.date || ""));
    const ent = St.data.entrainements, prenom = St.data.archer?.prenom || "";
    const tousMots = motsListe(), mots = tousMots.filter((x) => !x.archive), motsArch = tousMots.filter((x) => x.archive);
    const nouv = nouveautes();
    const m = M(), q = [TC() ? `<button class="btn primary ar-big" data-act="tc-new">${tirEnCours() ? "🎯 Reprendre mon tir en cours" : "🎯 Nouveau tir compté"}</button>` : "", CAMP() ? `<button class="btn ar-big" data-act="cp-new">${window.CarnetCampagne?.enCours(cpCle()) ? "⛰ Reprendre mon parcours campagne" : "⛰ Parcours campagne"}</button>` : "", RUN() ? `<button class="btn ar-big" data-act="run-new">${window.CarnetRun.enCours(runCle()) ? "🏃 Reprendre mon run-archery" : "🏃 Run-archery"}</button>` : "", FLE() ? `<button class="btn ar-big" data-act="fl-new">${window.CarnetFlechettes.enCours(flCle()) ? "🎯 Reprendre ma partie de fléchettes" : "🎯 Fléchettes"}</button>` : "", window.CarnetChrono && m.has("chrono") ? `<button class="btn ar-big" data-act="chrono">⏱ Chrono</button>` : ""].filter(Boolean);
    const RE = St.data.reglagesEspace || {}, fk = window.CarnetFete ? window.CarnetFete.jour(RE.fetes) : "";
    let h = fk ? `<div class="ar-fete">${window.CarnetFete.banniere(fk, RE.fetes, BLOB, RE.fetesMessage !== false)}</div>` : "";
    h += q.length ? `<div class="ar-quick${q.length === 1 ? " one" : ""}">${q.join("")}</div>` : "";
    // V.1.10.119 : sur téléphone, à la place du gros bouton « tir compté » (déjà au milieu de la barre du bas) : le tir en cours, sinon le dernier tir compté
    if (TC()) {
      const sc = (e) => num(e.scoreCompte ?? e.auto?.scoreCompte);
      const der = (St.data.entrees || []).filter((e) => !e.concoursId && e.date && sc(e) != null).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (tirEnCours()) h += `<div class="card ar-dernier"><div class="bar" style="align-items:center"><b>🎯 Tu as un tir compté en cours</b><span class="grow"></span><button class="btn primary" data-act="tc-new">Reprendre</button></div></div>`;
      else if (der) h += `<div class="card ar-dernier"><span class="tirline" style="margin:0">🎯 Mon dernier tir compté</span><div class="bar" style="align-items:baseline;gap:8px"><b style="font-size:1.4rem">${sc(der)} pts</b>${der.tcDistance ? `<span>${esc(der.tcDistance)} m</span>` : ""}<span class="grow"></span><span class="tirline" style="margin:0">${esc(dObj(der.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }))}</span></div></div>`;
      else h += `<div class="card ar-dernier"><span class="tirline" style="margin:0">🎯 Pas encore de tir compté : appuie sur le rond « Tir compté » en bas de l'écran pour commencer.</span></div>`;
    }
    h += badgeNotif() + nzNotif();
    if (nouv.length) h += `<div class="card ar-new"><div class="bar"><b>✨ Du nouveau depuis ta dernière visite</b><span class="grow"></span><button class="btn" data-act="vu">Vu ✓</button></div>
      <ul class="ar-new-l">${nouv.map((n) => `<li><button class="lnk" ${n.go}>${esc(n.txt)}</button></li>`).join("")}</ul></div>`;
    // V.1.10 : matériel prêté par le club
    const mats = St.data.materiel || [];
    if (mats.length && window.CarnetMat) h += `<div class="card ar-mat"><h3 class="hub-h">🏹 Matériel prêté par le club</h3>${mats.map((x) => `<div class="eq-l"><span>${esc(window.CarnetMat.ligne(x))}</span>${x.pretLe ? `<b class="tirline" style="margin:0;white-space:nowrap">depuis le ${esc(dObj(x.pretLe).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))}</b>` : ""}</div>`).join("")}
      <span class="tirline" style="margin:0">Prends-en soin : signale à ton entraîneur tout souci (corde, branche, repose-flèche…).</span></div>`;
    if (TEST()) h += vAvantages();
    if (mots.length || motsArch.length) h += `<div class="card ar-mots"><h3 class="hub-h">💬 Messages de ton entraîneur</h3>
      ${mots.length ? mots.map(motHtml).join("") : `<p class="tirline" style="margin:0">Tu as tout lu ✓</p>`}
      ${motsArch.length ? `<details class="ar-mots-arch" ${St.motsArchOpen ? "open" : ""}><summary class="tirline">Messages archivés (${motsArch.length})</summary>${motsArch.map(motHtml).join("")}</details>` : ""}</div>`;
    const ia = (St.data.infosAdmin || []).slice().sort((a, b) => (b.important ? 1 : 0) - (a.important ? 1 : 0) || (b.date || "").localeCompare(a.date || ""));
    if (ia.length) h += `<div class="card ar-infos ar-infos-da"><h3 class="hub-h">Infos Dumoulin Archery</h3>${ia.map((n) => `<div class="ar-info${n.important ? " imp" : ""}">
      <b>${n.important ? '<span class="tag imp">Important</span> ' : ""}${esc(n.titre || "Info")}</b>${n.texte ? `<p>${esc(n.texte).replace(/\n/g, "<br>")}</p>` : ""}
      <span class="tirline">${n.date ? "Publiée le " + esc(dObj(n.date).toLocaleDateString("fr-FR")) : ""}</span></div>`).join("")}</div>`;
    h += `<div class="card ar-infos"><h3 class="hub-h">Infos du club</h3>${ann.length ? ann.map((n) => `<div class="ar-info${n.important ? " imp" : ""}">
      <b>${n.important ? '<span class="tag imp">Important</span> ' : ""}${esc(n.titre || "Info")}</b>${n.texte ? `<p>${esc(n.texte).replace(/\n/g, "<br>")}</p>` : ""}
      <span class="tirline">${[n.date ? "Publiée le " + dObj(n.date).toLocaleDateString("fr-FR") : "", (n.clubIds || []).length ? n.clubIds.map(clubNom).filter(Boolean).join(", ") : ""].filter(Boolean).map(esc).join(" · ")}</span></div>`).join("")
      : `<p class="tirline">Pas d'info particulière en ce moment.</p>`}</div>`;
    if (!ent) return h;
    h += `<h2 class="sec">Prochains entraînements</h2>`;
    if (!ent.length) return h + `<p class="notice">Aucun entraînement proposé pour l'instant. Ton entraîneur les ajoute au fil de la saison.</p>`;
    h += `<span class="tirline">${ENC() ? "Dis si tu seras là. Comme encadrant, tu vois aussi qui a prévu de venir." : `Dis à ton entraîneur si ${St.list.length > 1 || PREVIEW || TESTW ? esc(prenom) + " sera là" : "tu seras là"} : ça l'aide à préparer la séance.`}</span>`;
    const nb = Number(prefs().nbEnt ?? 3), shown = St.allEnt || !nb ? ent : ent.slice(0, nb);
    h += `<div class="list">${shown.map((e) => `<div class="card ar-ent"><div class="bar"><span class="date"><span class="d">${dObj(e.date).getDate()}</span><span class="mo">${dObj(e.date).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}</span></span>
      <span class="main" style="flex:1;min-width:0"><b>${esc(dObj(e.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}${e.heure ? " · " + esc(e.heure) : ""}</b>
        <span class="tirline" style="display:block">${[clubNom(e.clubId), e.groupe, e.theme, e.lieu].filter(Boolean).map(esc).join(" · ")}</span></span></div>
      <div class="ar-rep" role="group" aria-label="Ma réponse"><button class="btn${e.reponse === "present" ? " primary" : ""}" data-rep="${esc(e.id)}|present" aria-pressed="${e.reponse === "present"}">✓ Présent</button>
        <button class="btn${e.reponse === "absent" ? " on-abs" : ""}" data-rep="${esc(e.id)}|absent" aria-pressed="${e.reponse === "absent"}">✗ Absent</button>
        <span class="tirline">${e.reponse === "present" ? "Réponse envoyée : présent" : e.reponse === "absent" ? "Réponse envoyée : absent" : "Pas encore répondu"}</span></div>
      ${ENC() && e.presents ? (() => { const enc = new Set(e.presentsEnc || []), pres = e.presents.filter((n) => !enc.has(n)), encs = e.presents.filter((n) => enc.has(n));
        return `<div class="ar-who"><b>Liste des présents · ${e.presents.length} personne${e.presents.length > 1 ? "s" : ""}</b>
        ${e.presents.length ? `<ol class="ar-plist">${pres.map((n) => `<li>${esc(n)}</li>`).join("")}${encs.map((n) => `<li>${esc(n)} <span class="tag">encadrant</span></li>`).join("")}</ol>` : `<span class="tirline">Personne n'a encore dit qu'il venait.</span>`}
        <span class="tirline">${[(e.absents || []).length ? `Absents : ${e.absents.map(esc).join(", ")}` : "", e.sansReponse ? `${e.sansReponse} sans réponse` : ""].filter(Boolean).join(" · ")}</span></div>`; })() : ""}
    </div>`).join("")}</div>`;
    if (shown.length < ent.length) h += `<button class="btn ghost" data-act="all-ent">${ent.length - shown.length > 1 ? `Voir les ${ent.length - shown.length} autres entraînements proposés` : "Voir l'autre entraînement proposé"}</button>`;
    else if (St.allEnt && nb && ent.length > nb) h += `<button class="btn ghost" data-act="all-ent">${nb > 1 ? `N'afficher que les ${nb} prochains` : "N'afficher que le prochain"}</button>`;
    return h;
  }
  // ---------- Entraînement : mes séances au club, mon carnet, mes évaluations ----------
  function vEntrainement() {
    if (St.tab === "carnet" || St.tab === "evaluations") { St.sub = St.tab; St.tab = "entrainement"; }
    const m = M(), subs = [["seances", "Mes séances"], ["carnet", "Mon carnet"], ["evaluations", "Évaluations"]].filter(([k]) => m.has(k === "evaluations" ? "evals" : k) || (k === "carnet" && (m.has("tir") || m.has("impacts"))));
    const sub = subs.some(([k]) => k === St.sub) ? St.sub : subs[0]?.[0] || "seances";
    return `${subs.length > 1 ? `<div class="chips ar-subs" role="tablist" aria-label="Entraînement">${subs.map(([k, l]) => `<button class="chip" role="tab" data-asub="${k}" aria-selected="${sub === k}" aria-pressed="${sub === k}">${l}</button>`).join("")}</div>` : ""}`
      + ({ seances: vSeances, carnet: vCarnet, evaluations: vEvals }[sub] || vSeances)();
  }
  // Journal des séances du club où l'archer a été pointé présent (sans compteur ni taux de présence)
  function vSeances() {
    const end = St.saison, all = St.data.seances;
    let h = `<div class="bar"><button class="btn" data-saison="-1" aria-label="Saison précédente">‹</button><b>Saison ${end - 1}-${end}</b><button class="btn" data-saison="1" aria-label="Saison suivante">›</button></div>`;
    if (!all) return h + `<p class="notice">Ton journal des séances arrivera avec la prochaine mise à jour de ton club.</p>`;
    const list = all.filter((x) => x.date && x.date <= today() && saisonOf(x.date) === end).sort((a, b) => b.date.localeCompare(a.date));
    if (!list.length) return h + `<p class="notice">Aucune séance du club pour cette saison. Les séances où ton entraîneur te pointe présent apparaissent ici.</p>`;
    const aid = who().archer_id;
    return h + `<span class="tirline">Les séances du club où tu étais présent. Touche une séance pour noter ton ressenti, tes flèches ou ton tir compté.</span>
      <div class="list">${list.map((x) => { const e = St.data.entrees.find((y) => y.seanceId === x.id), clubN = clubNom(x.clubId);
        const info = e ? [vol(e) ? vol(e) + " flèches" : "", num(e.scoreCompte ?? e.auto?.scoreCompte) != null ? `tir compté ${e.scoreCompte || e.auto?.scoreCompte} pts` : "", num(e.note) != null ? `ressenti ${e.note}/10` : "", e.commentaireCoach ? "💬 mot de l'entraîneur" : ""].filter(Boolean).join(" · ") : "";
        return `<button class="row" data-seance-ar="${esc(x.id)}"><span class="date"><span class="d">${dObj(x.date).getDate()}</span><span class="mo">${dObj(x.date).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}</span></span>
          <span class="main"><span class="t">${esc(x.theme || "Entraînement")}</span><span class="m">${[clubN, x.heure, x.groupe, x.lieu].filter(Boolean).map(esc).join(" · ")}</span>
          ${(x.exercices || []).length ? `<span class="m">Exercices : ${x.exercices.map(esc).join(", ")}</span>` : ""}
          <span class="m ${info ? "" : "ar-hint"}">${esc(info || "Touche pour noter ton ressenti")}</span></span><span class="count" aria-hidden="true">›</span></button>`; }).join("")}</div>`;
  }
  // ---------- Carnet ----------
  function vCarnet() {
    const end = St.saison, key = `${end - 1}-${end}`;
    const list = St.data.entrees.filter((e) => e.date && saisonOf(e.date) === end).sort((a, b) => b.date.localeCompare(a.date));
    const tot = VOL.map(([k, l]) => [l, list.reduce((n, e) => n + volOf(e, k), 0)]), all = tot.reduce((n, [, v]) => n + v, 0);
    const notes = list.map((e) => num(e.note)).filter((v) => v != null), moy = notes.length ? (notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1).replace(".", ",") : "—";
    const c = St.data.carnets.find((x) => x.saison === key), o = c?.objectifs || {};
    let h = `<div class="bar"><button class="btn" data-saison="-1" aria-label="Saison précédente">‹</button><b>Saison ${end - 1}-${end}</b><button class="btn" data-saison="1" aria-label="Saison suivante">›</button><span class="grow"></span>${TC() ? `<button class="btn" data-act="tc-new">${tirEnCours() ? "🎯 Reprendre mon tir" : "🎯 Tir compté"}</button>${CAMP() ? `<button class="btn" data-act="cp-new">${window.CarnetCampagne?.enCours(cpCle()) ? "⛰ Reprendre mon parcours" : "⛰ Parcours campagne"}</button>` : ""}${RUN() ? `<button class="btn" data-act="run-new">${window.CarnetRun.enCours(runCle()) ? "🏃 Reprendre mon run" : "🏃 Run-archery"}</button>` : ""}` : ""}${M().has("carnet") ? `<button class="btn primary" data-act="new">+ Noter une séance</button>` : ""}</div>
      <div class="hub-stats"><div class="hub-stat"><div class="hub-stat-top"><span>Flèches de la saison</span></div><b class="c-gold">${all.toLocaleString("fr-FR")}</b><small>${tot.filter(([, v]) => v).map(([l, v]) => `${l} ${v}`).join(" · ") || "aucune pour l'instant"}</small></div>
      <div class="hub-stat"><div class="hub-stat-top"><span>Séances notées</span></div><b class="c-cyan">${list.length}</b><small>ressenti moyen ${moy} / 10</small></div></div>`;
    if (archivee(end)) h += `<p class="notice">🔒 Saison archivée par ton entraîneur : tu peux tout relire, mais plus rien modifier.</p>`;
    if (o.processus || o.classement || o.score) h += `<div class="card"><h3 class="hub-h">Mes objectifs de la saison</h3>${[["processus", "Processus"], ["classement", "Classement"], ["score", "Score"]].filter(([k]) => o[k]).map(([k, l]) => `<div class="eq-l"><span>${l}</span><b>${esc(o[k])}</b></div>`).join("")}</div>`;
    if (window.CarnetTcProgress && (M().has("tir") || M().has("impacts"))) h += window.CarnetTcProgress(list, St.tcCombo, "data-artc", St.tcPer || "30", "data-artcp", { courbe: M().has("tir"), carte: M().has("impacts") });
    h += list.length ? `<div class="list">${list.map((e) => `<button class="row" data-entry="${esc(e.id)}"><span class="date"><span class="d">${dObj(e.date).getDate()}</span><span class="mo">${dObj(e.date).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}</span></span>
      <span class="main"><span class="t">${esc(e.objectif || (e.concoursId ? "Concours" : "Séance"))}</span><span class="m">${[e.concoursId && num(e.scoreCompet) != null ? e.scoreCompet + " pts" : "", !e.concoursId && num(e.scoreCompte) != null ? `tir compté ${e.scoreCompte} pts${e.tcDistance ? " à " + e.tcDistance + " m" : ""}` : "", vol(e) ? vol(e) + " flèches" : "", e.emotion || "", e.seanceId ? "séance du club" : e.concoursId ? "concours" : "noté par moi", ptsDe(e) != null && num(e.note) != null ? `ressenti ${e.note}/10` : "", e.commentaireCoach ? "💬 mot de l'entraîneur" : ""].filter(Boolean).map(esc).join(" · ")}</span>${e.commentaire ? `<span class="m">${esc(e.commentaire.slice(0, 100))}</span>` : ""}</span>
      ${ptsDe(e) != null ? `<span class="count ar-pts">${ptsDe(e)}<small> pts</small></span>` : `<span class="count">${num(e.note) != null ? `${e.note}<small>/10</small>` : ""}</span>`}</button>`).join("")}</div>` : `<p class="notice">Rien de noté cette saison. « Noter une séance » ajoute une ligne à ton carnet : ton entraîneur la verra.</p>`;
    return h;
  }
  // Ligne d'une saison archivée : lecture seule
  // Les points de la séance (tir compté ou concours) s'affichent en grand dans le carnet (demande des archers)
  const ptsDe = (e) => num(e.concoursId ? (e.scoreCompet ?? e.auto?.scoreCompet) : (e.scoreCompte ?? e.auto?.scoreCompte));
  function entryRO(e) {
    const el = $("#sheet"), d = e || {}, fl = VOL.map(([k, l]) => [l, volOf(d, k)]).filter(([, v]) => v), sc = num(d.scoreCompte ?? d.auto?.scoreCompte), sp = num(d.scoreCompet ?? d.auto?.scoreCompet);
    const li = (l, v) => (v ? `<div class="eq-l"><b>${l}</b> ${esc(v)}</div>` : "");
    el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet"><h3>${esc(d.objectif || (d.concoursId ? "Concours" : "Ma séance"))}</h3>
      <p class="notice">🔒 Saison archivée par ton entraîneur : tu peux relire cette séance mais plus la modifier.</p>
      ${ptsDe(d) != null ? `<div class="ar-pts-big">${ptsDe(d)}<small> pts</small>${d.tcDistance && !d.concoursId ? `<span>à ${esc(d.tcDistance)} m</span>` : ""}</div>` : ""}
      ${li("Date", d.date ? dObj(d.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "")}
      ${li("Flèches", fl.map(([l, v]) => `${l} ${v}`).join(" · "))}${li("Tir compté", sc != null ? `${sc} pts${d.tcDistance ? ` à ${d.tcDistance} m` : ""}` : "")}${li("Score du concours", sp != null && d.concoursId ? `${sp} pts` : "")}
      ${li("Objectif atteint", d.atteint === "O" ? "Oui" : d.atteint === "N" ? "Non" : "")}${li("Ressenti", num(d.note) != null ? `${d.note} / 10` : "")}${li("Émotion", d.emotion)}${li("Mes commentaires", d.commentaire)}
      ${window.CarnetFlechettes.est(d.tcTir) ? `<div class="ar-pts-big" style="font-size:1.3rem">${esc(window.CarnetFlechettes.libelle(d.tcTir))}<span>${esc(window.CarnetFlechettes.resume(d.tcTir))}</span></div>` + window.CarnetFlechettes.feuille(d.tcTir) + window.CarnetFlechettes.ouVont(d.tcTir) : ""}
      ${window.CarnetFlechettes.est(d.tcTir) ? "" : window.CarnetRun.est(d.tcTir) ? `<div class="ar-pts-big">${window.CarnetRun.mmss(window.CarnetRun.stats(d.tcTir).temps)}<span>${esc(window.CarnetRun.resume(d.tcTir))}</span></div>` + window.CarnetRun.feuille(d.tcTir) + window.CarnetRun.ouVont(d.tcTir) : window.CarnetCampagne.est(d.tcTir) ? window.CarnetCampagne.feuille(d.tcTir) + window.CarnetCampagne.ouVont(d.tcTir) : d.tcTir && window.CarnetCible?.carte ? (() => { try { return window.CarnetCible.carte(d.tcTir); } catch (err) { return ""; } })() : ""}
      ${d.commentaireCoach ? `<div class="coach-mot"><b>💬 Le mot de ton entraîneur</b><p style="margin:4px 0 0;color:var(--ink)">${esc(d.commentaireCoach)}</p></div>` : ""}
      ${fl.length || sc != null || d.note || d.commentaire || d.emotion ? "" : `<p class="tirline">Rien n'a été noté pour cette séance.</p>`}
      <div class="acts"><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
  }
  // Ligne de carnet créée par un concours : on montre le concours (résultat, lieu) plutôt qu'un formulaire vide
  function concoursSheet(e) {
    const c = St.data.concours.find((x) => x.id === e.concoursId), r = c?.resultat || {}, el = $("#sheet");
    const line = (l, v) => (v ? `<div class="eq-l"><span>${l}</span><b>${esc(v)}</b></div>` : "");
    el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet ar-root-sheet" role="dialog" aria-label="Concours"><h3>${esc(c ? c.nom || c.lieu || "Concours" : (e.objectif || "Concours").replace(/^Concours · /, ""))}</h3>
      ${c ? `<div class="card" style="gap:4px">${line("Date", fmtLong(c.date) + (c.dateFin && c.dateFin !== c.date ? " au " + fmtLong(c.dateFin) : ""))}${line("Lieu", c.lieu)}${line("Type", (c.types || []).map((x) => TYPES[x] || x).join(", "))}${line("Fédération", c.federation)}
        ${line("Distance", r.distance ? r.distance + " m" : "")}${line("Blason", r.blason)}${line("Arc", r.arc)}${line("Score", num(r.score) != null ? r.score + " pts" : "pas encore saisi")}${line("Place", r.place)}${line("Remarque", r.remarque)}</div>`
        : `<p class="notice">Ce concours n'est plus dans ta liste : ton entraîneur t'en a peut-être retiré. La ligne disparaîtra de ton carnet à sa prochaine connexion.</p>`}
      ${(c?.classements || []).map((k) => `<a class="btn" href="${BLOB}${esc(k.assetId)}" target="_blank" rel="noopener">Classement PDF${c.classements.length > 1 ? " · " + esc(k.nom || "") : ""}</a>`).join("")}
      ${e.commentaireCoach ? `<div class="coach-mot"><b>💬 Le mot de ton entraîneur</b><p style="margin:4px 0 0;color:var(--ink)">${esc(e.commentaireCoach)}</p></div>` : ""}
      <span class="tirline">Cette ligne vient du concours enregistré par ton entraîneur : le score et les flèches s'y ajoutent tout seuls. Tu peux y noter ton ressenti.</span>
      <div class="acts"><button type="button" class="btn" data-close>Fermer</button>${c ? `<button type="button" class="btn" id="co-voir">Mes concours</button>` : ""}<button type="button" class="btn primary" id="co-res">Mon ressenti</button></div></div></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    $("#co-res").onclick = () => formEntry(e);
    const v = $("#co-voir"); if (v) v.onclick = () => { el.innerHTML = ""; St.tab = "concours"; render(); window.scrollTo(0, 0); };
  }
  // ---------- Tir compté sur la cible : toucher l'impact ou taper la valeur ----------
  const kv = (k) => (k === "X" ? 10 : k === "M" ? 0 : Number(k) || 0), krank = (k) => (k === "X" ? 11 : kv(k));
  // Cible : clic à la souris ; au doigt, une loupe grossit la zone pendant qu'on glisse, la flèche se place quand on lève le doigt
  // Après une flèche posée au doigt, le téléphone envoie aussi un « clic » au même endroit : l'écran vient d'être redessiné,
  // ce clic pouvait tomber sur une touche du clavier (souvent « M ») et ajouter une flèche manquée. On l'ignore pendant un court instant.
  let tapGarde = 0;
  document.addEventListener("click", (ev) => { if (Date.now() < tapGarde && ev.target.closest?.(".ar-tgt-layer")) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  function bindTarget(svg, onPlace, valueAt) {
    const pos = (ev) => { const r = svg.getBoundingClientRect(); return { r, px: ev.clientX - r.left, py: ev.clientY - r.top, x: ((ev.clientX - r.left) / r.width * 500 - 250) / 240, y: ((ev.clientY - r.top) / r.height * 500 - 250) / 240 }; };
    let loupe = null, last = null;
    const Z = 3, L = 140;
    const show = (ev) => {
      const p = pos(ev); last = p;
      if (!loupe) { loupe = document.createElement("div"); loupe.className = "loupe"; loupe.innerHTML = `<svg viewBox="0 0 500 500">${svg.innerHTML}</svg><i class="lp-x"></i><b class="lp-v"></b>`; document.body.appendChild(loupe); }
      const inner = loupe.querySelector("svg"), W = p.r.width * Z;
      inner.style.width = inner.style.height = W + "px"; inner.style.left = L / 2 - p.px * Z + "px"; inner.style.top = L / 2 - p.py * Z + "px";
      const above = ev.clientY - L - 40 > 8;
      loupe.style.left = Math.min(Math.max(8, ev.clientX - L / 2), innerWidth - L - 8) + "px"; loupe.style.top = (above ? ev.clientY - L - 40 : ev.clientY + 40) + "px";
      loupe.querySelector(".lp-v").textContent = Math.hypot(p.x, p.y) > 1.05 ? "hors cible" : valueAt(p.x, p.y);
    };
    const hide = () => { loupe?.remove(); loupe = null; };
    let sourisBas = false;
    // V.1.10.153 : au doigt, dans le carré autour du blason (ou en glissant vite), on fait défiler la page, sans loupe ni flèche.
    // g = geste en cours : "attente" (on vient de poser le doigt), "place" (loupe), "defile"
    let g = null;
    const feuille = () => svg.closest(".sheet");
    const finGeste = () => { clearTimeout(g?.t); g = null; hide(); };
    const elan = (v) => { const f = feuille(); if (!f) return; let t0 = performance.now(); const pas = (t) => { const dt = Math.min(40, t - t0); t0 = t; if (Math.abs(v) < 0.03 || !f.isConnected || g) return; f.scrollTop -= v * dt; v *= Math.pow(0.996, dt); requestAnimationFrame(pas); }; requestAnimationFrame(pas); };
    svg.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse") { sourisBas = true; return; }
      ev.preventDefault(); if (g) return; // un deuxième doigt ne compte pas
      try { svg.setPointerCapture(ev.pointerId); } catch (err) { /* pointeur déjà relâché */ }
      const p = pos(ev), dehors = Math.hypot(p.x, p.y) > 1.05; last = p;
      g = { id: ev.pointerId, etat: dehors ? "defile" : "attente", x0: ev.clientX, y0: ev.clientY, y: ev.clientY, at: ev.timeStamp, v: 0, bouge: false };
      if (!dehors) g.t = setTimeout(() => { if (g?.etat === "attente") { g.etat = "place"; show(ev); } }, 130);
    });
    svg.addEventListener("pointermove", (ev) => {
      if (!g || ev.pointerId !== g.id) return; ev.preventDefault();
      if (g.etat === "attente") {
        const dx = Math.abs(ev.clientX - g.x0), dy = Math.abs(ev.clientY - g.y0);
        if (dy > 12 && dy > dx) { clearTimeout(g.t); g.etat = "defile"; } else if (dx > 12) { clearTimeout(g.t); g.etat = "place"; } else { last = pos(ev); return; }
      }
      if (g.etat === "place") { show(ev); return; }
      const d = ev.clientY - g.y, dt = Math.max(1, ev.timeStamp - g.at), f = feuille(); g.y = ev.clientY; g.at = ev.timeStamp; g.v = 0.7 * (d / dt) + 0.3 * g.v; if (f) f.scrollTop -= d;
    });
    svg.addEventListener("pointerup", (ev) => {
      // souris : seulement un vrai clic commencé sur la cible (pas un événement « souris » imité après un toucher)
      if (ev.pointerType === "mouse") { if (!sourisBas) return; sourisBas = false; const p = pos(ev); if (Math.hypot(p.x, p.y) <= 1.05) onPlace(p.x, p.y); return; }
      if (!g || ev.pointerId !== g.id) return; const { etat, v, at } = g, p = last; finGeste(); ev.preventDefault();
      if (etat === "defile") { if (ev.timeStamp - at < 60) elan(v); return; }
      tapGarde = Date.now() + 700; if (p && Math.hypot(p.x, p.y) <= 1.05) onPlace(p.x, p.y);
    });
    svg.addEventListener("pointercancel", (ev) => { if (g && ev.pointerId === g.id) finGeste(); });
  }
  // Tir sur la cible en cours : gardé sur le téléphone à chaque flèche (appli fermée, retour, coupure…) jusqu'à ce qu'il soit enregistré
  const cleTir = (id) => `ar-tir-en-cours:${location.pathname}:${who()?.owner}:${who()?.archer_id}:${id || "nouveau"}`;
  const tirEnCours = (id) => { const b = lsGet(cleTir(id), null); return b && Array.isArray(b.volees) && b.volees.flat().length ? b : null; };
  const oublierTir = (id) => { try { localStorage.removeItem(cleTir(id)); } catch (e) { /* stockage indisponible */ } };
  function cibleSheet(init, onDone) {
    const C = window.CarnetCible, brouillon = tirEnCours(init.id);
    if (brouillon) setTimeout(() => toast(`Tir en cours repris : ${brouillon.volees.flat().length} flèches déjà notées`), 50);
    const T = brouillon ? brouillon : init.prev ? JSON.parse(JSON.stringify(init.prev)) : { distance: init.distance, blason: init.blason || "Trispot 40 cm CL", fpv: init.fpv || 3, nbVolees: init.nbVolees || 10, volees: [], impacts: [] };
    if (!brouillon) { T.distance = init.distance || T.distance; if (init.blason) T.blason = init.blason; }
    const layer = document.createElement("div"); layer.className = "sheet-bg ar-tgt-layer"; document.body.appendChild(layer);
    const total = () => T.volees.flat().reduce((a, k) => a + kv(k), 0), shot = () => T.volees.flat().length, plan = () => T.fpv * T.nbVolees;
    const full = () => shot() >= plan();
    let view = null; // null : volée en cours ; sinon n° de volée regardée, ou "all"
    const curIdx = () => (T.volees.length && T.volees[T.volees.length - 1].length < T.fpv ? T.volees.length - 1 : T.volees.length);
    function add(k, imp) {
      view = null;
      if (full()) { toast("Toutes les flèches sont notées"); return; }
      let last = T.volees[T.volees.length - 1]; if (!last || last.length >= T.fpv) { last = []; T.volees.push(last); }
      last.push(k); if (imp) T.impacts.push({ v: T.volees.length - 1, x: +imp.x.toFixed(4), y: +imp.y.toFixed(4), k });
      (T.ordre = T.ordre || []).push({ v: T.volees.length - 1, k, imp: !!imp }); // ordre de saisie, pour « Annuler la flèche »
      if (last.length === T.fpv) last.sort((a, b) => krank(b) - krank(a));
      if (full()) toast(`Tir terminé : ${total()} points`);
      draw();
    }
    function undo() {
      const vi = T.volees.length - 1, last = T.volees[vi]; if (!last || !last.length) return;
      const o = (T.ordre || []).length && T.ordre[T.ordre.length - 1].v === vi ? T.ordre.pop() : null;
      if (o) { // la dernière flèche notée, qu'elle vienne du clavier ou de la cible
        last.splice(last.lastIndexOf(o.k), 1);
        if (o.imp) { const j = T.impacts.map((p, i) => [p, i]).filter(([p]) => p.v === vi && p.k === o.k).pop(); if (j) T.impacts.splice(j[1], 1); }
      } else {
        const j = T.impacts.map((p, i) => [p, i]).filter(([p]) => p.v === vi).pop();
        if (j) { T.impacts.splice(j[1], 1); last.splice(last.lastIndexOf(j[0].k), 1); } else last.pop();
      }
      if (!last.length) T.volees.pop(); draw();
    }
    let drawing = false, again = false, setOpen = false; // réglages repliés une fois le tir commencé (plus de place pour la cible)
    // un champ qui perd le focus pendant le remplacement relance draw : on le rejoue après, pas en plein milieu
    function draw() { if (drawing) { again = true; return; } drawing = true; try { drawNow(); } finally { drawing = false; } if (again) { again = false; draw(); } }
    function drawNow() {
      if (shot()) lsSet(cleTir(init.id), T); else oublierTir(init.id);
      const n = shot(), vcur = T.volees.length && T.volees[T.volees.length - 1].length < T.fpv ? T.volees.length : Math.min(T.volees.length + 1, T.nbVolees);
      const keys = ["X", "10", "9", "8", "7", "6", "5", "4", "3", "2", "1", "M"], face = C.face(T), minV = 11 - face.zones;
      const cls = (k) => (["X", "10", "9"].includes(k) ? "y" : ["8", "7"].includes(k) ? "r" : ["6", "5"].includes(k) ? "b" : ["4", "3"].includes(k) ? "k" : k === "M" ? "m" : "w");
      // V.1.10.153 : l'écran garde sa place après chaque flèche (avant, il remontait tout en haut)
      const av = layer.querySelector(".sheet"), haut = av ? av.scrollTop : 0, repere = av?.querySelector(".kp")?.getBoundingClientRect().top;
      layer.innerHTML = `<div class="sheet ar-tgt-sheet" role="dialog" aria-label="Tir compté sur la cible">
        <div class="bar"><h3 style="margin:0">Tir compté sur la cible</h3><span class="grow"></span><b style="font-size:1.2rem">${total()} pts</b></div>
        ${setOpen || !shot() ? `<div class="grid4"><label class="f">Distance (m)<input type="number" inputmode="numeric" id="tg-d" value="${esc(T.distance)}"></label>
          <label class="f">Blason<select id="tg-b">${C ? window.CarnetBlasonOpts(T.blason) : ""}</select></label>
          <label class="f">Flèches par volée<select id="tg-f">${[3, 6].map((x) => `<option ${T.fpv === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
          <label class="f">Volées<input type="number" inputmode="numeric" min="1" max="40" id="tg-v" value="${T.nbVolees}"></label></div>` : `<button type="button" class="btn ghost tg-sum" id="tg-set">${esc(T.distance || "?")} m · ${esc(T.blason)} · ${T.nbVolees} volées de ${T.fpv} ✎</button>`}
        <div class="ar-tgt-grid"><div>
          ${T.volees.some((v) => v.length) ? `<div class="chips tv-chips" style="margin-bottom:8px">${T.volees.map((v, i) => v.length ? `<button type="button" class="chip" data-vv="${i}" aria-pressed="${(view ?? curIdx()) === i}">V${i + 1}</button>` : "").join("")}${curIdx() >= T.volees.length && !full() ? `<button type="button" class="chip" data-vv="cur" aria-pressed="${view == null}">V${curIdx() + 1} · en cours</button>` : ""}<button type="button" class="chip" data-vv="all" aria-pressed="${view === "all"}">Tout</button></div>` : ""}
          ${C.svg({ id: "ar-tir", ...T, showAll: true, only: view ?? curIdx(), volees: T.volees.length ? T.volees : [[]] })}
          ${view != null ? `<span class="tirline">Tu regardes ${view === "all" ? "tout le tir" : "la volée " + (view + 1)}. Touche la cible pour continuer la volée en cours.</span>` : ""}</div>
          <div class="kp" role="group" aria-label="Valeur de la flèche">${keys.filter((k) => k === "X" || k === "M" || Number(k) >= minV).map((k) => `<button type="button" class="${cls(k)}" data-k="${k}">${k}</button>`).join("")}<button type="button" class="undo" id="tg-undo">↶ Annuler la flèche</button></div></div>
        ${face.zones < 10 ? `<div class="notice tg-reduit"><b>${esc(T.blason)} : seules les zones de 10 à ${minV} comptent</b>, une flèche en dehors est manquée (M). Tu tires sur un blason complet ? <button type="button" class="lnk" id="tg-chg">Changer de blason</button></div>` : ""}
        <span class="tirline">${matchMedia("(pointer: coarse)").matches ? "Pose le doigt sur la cible, ajuste avec la loupe, puis lève le doigt pour placer la flèche" : "Touche la cible là où la flèche s'est plantée"} : la valeur se calcule toute seule. Tu peux aussi taper la valeur sans placer la flèche.${matchMedia("(pointer: coarse)").matches ? " Pour faire défiler l'écran, glisse vite, ou pars d'à côté du blason." : ""}</span>
        <div class="bar"><b>Volée en cours : ${Math.min(vcur, T.nbVolees)} / ${T.nbVolees}</b><span class="grow"></span><span>${n} / ${plan()} flèches${n ? ` · ${(total() / n).toFixed(2).replace(".", ",")} par flèche` : ""}</span></div>
        <div class="tgt-bar"><span style="width:${Math.min(100, (n / plan()) * 100)}%"></span></div>
        ${full() && C.bilan ? C.bilan(T, (St.data?.entrees || []).filter((x) => x.id !== init.id)) : ""}
        ${C.carte(T, "data-vv", view ?? curIdx())}${C.groupe({ ...T, impacts: view === "all" ? T.impacts : T.impacts.filter((p) => p.v === (view ?? curIdx())) })}
        <div class="acts">${shot() ? `<button type="button" class="btn danger left" id="tg-del">Effacer le tir</button>` : `<button type="button" class="btn" id="tg-no">Annuler</button>`}<button type="button" class="btn primary" id="tg-ok">${shot() && !full() ? "Enregistrer et quitter" : "Valider le tir"}</button></div></div>`;
      if (haut > 0) { const f = layer.querySelector(".sheet"); f.scrollTop = haut; if (repere != null) f.scrollTop += f.querySelector(".kp").getBoundingClientRect().top - repere; }
      bindTarget(layer.querySelector("svg.tgt"), (x, y) => add(C.scoreAt(C.face(T), Math.hypot(x, y)), { x, y }), (x, y) => C.scoreAt(C.face(T), Math.hypot(x, y)));
      layer.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { if (Date.now() < tapGarde) return; add(b.dataset.k); }));
      layer.querySelectorAll("[data-vv]").forEach((b) => b.addEventListener("click", () => { const x = b.dataset.vv; view = x === "cur" ? null : x === "all" ? "all" : Number(x) === curIdx() ? null : Number(x); draw(); }));
      $("#tg-undo").onclick = undo;
      const ts = $("#tg-set"); if (ts) ts.onclick = () => { setOpen = true; draw(); };
      const tc = $("#tg-chg"); if (tc) tc.onclick = () => { setOpen = true; draw(); setTimeout(() => { const b = $("#tg-b"); if (b) { b.focus(); b.scrollIntoView({ block: "center" }); } }, 30); };
      if ($("#tg-d")) $("#tg-d").onchange = (ev) => { T.distance = ev.target.value; };
      if ($("#tg-b")) $("#tg-b").onchange = (ev) => {
        // les flèches placées gardent leur place réelle sur le blason (ex. trispot → blason complet : une flèche dans le 6 reste dans le 6)
        const f0 = C.face(T); T.blason = ev.target.value; const f1 = C.face(T), k = (f0.diam || 1) / (f1.diam || 1);
        T.volees.forEach((v, vi) => { T.impacts.filter((p) => p.v === vi).forEach((p) => { p.x = +(p.x * k).toFixed(4); p.y = +(p.y * k).toFixed(4); const i = v.indexOf(p.k); const nk = C.scoreAt(f1, Math.hypot(p.x, p.y)); if (i >= 0) v[i] = nk; p.k = nk; }); });
        if (shot()) toast("Blason changé : les flèches tapées au clavier gardent leur valeur, corrige-les avec ↶ si besoin"); draw(); };
      if ($("#tg-f")) $("#tg-f").onchange = (ev) => { if (shot()) { toast("Change le nombre de flèches par volée avant de commencer"); ev.target.value = T.fpv; return; } T.fpv = +ev.target.value; T.nbVolees = T.fpv === 6 ? 6 : 10; draw(); };
      if ($("#tg-v")) $("#tg-v").onchange = (ev) => { T.nbVolees = Math.max(Math.ceil(shot() / T.fpv) || 1, Math.min(40, +ev.target.value || 1)); draw(); };
      if ($("#tg-no")) $("#tg-no").onclick = () => layer.remove();
      const td = $("#tg-del"); if (td) td.onclick = () => { if (!td.dataset.ok) { td.dataset.ok = 1; td.textContent = "Effacer vraiment ?"; return; } T.volees = []; T.impacts = []; oublierTir(init.id); layer.remove(); onDone(T); };
      $("#tg-ok").onclick = () => { layer.remove(); onDone(T); };
    }
    draw();
  }
  // Accès direct : tir sur la cible → ligne « Tir compté » du jour dans le carnet → bilan
  // Valeurs d'un nouveau tir compté : réglage de l'archer (Paramètres), puis son dernier tir compté, puis les valeurs proposées par l'entraîneur pour sa fédération
  function tirDefaut() {
    const P = prefs(), spec = (x) => !!(x.tcTir && (x.tcTir.run || x.tcTir.campagne || x.tcTir.fl)) || ["Run-archery", "Campagne", "Fléchettes"].includes(x.tcBlason), // V.1.10.154 : un run, un parcours ou des fléchettes ne changent pas le blason proposé
      last = St.data.entrees.filter((x) => (x.tcDistance || x.tcBlason) && !spec(x)).sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0] || {};
    const lastT = St.data.entrees.filter((x) => x.tcTir && x.tcTir.fpv && !spec(x)).sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0]?.tcTir || null;
    const cfg = (St.data.reglagesEspace || {}).tir || {}, fed = (St.data.archer?.federations || [])[0] || "FFTA";
    const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== null && v !== undefined && v !== ""));
    const q = { distance: 18, blason: "40 cm", fpv: 3, nbVolees: "", ...(fed === "FFTA" ? clean(cfg.base) : {}), ...clean((cfg.fed || {})[fed]) };
    const dl = String(q.distances || "").split(/[,;\s]+/).map(Number).filter((n) => n > 0 && n <= 200);
    const fpv = Number(lastT?.fpv || q.fpv) || 3;
    return { distance: String(P.tcDistance || last.tcDistance || q.distance || 18), blason: P.tcBlason || last.tcBlason || q.blason || "",
      fpv, nbVolees: Number(lastT?.nbVolees || q.nbVolees) || (fpv >= 6 ? 6 : 10),
      distances: dl.length ? [...new Set(dl)].sort((a, b) => a - b) : (window.CarnetDistances ? window.CarnetDistances() : [10, 18, 20, 30, 50, 70]) };
  }
  // Parcours campagne (V.1.10) : catégorie FFTA d'après l'année de naissance, premier arc de la fiche
  function campagneProfil() {
    const a = St.data.archer || {}, y = Number(String(a.naissance || "").slice(0, 4)), age = y ? saisonOf(today()) - y : null;
    const cat = age == null ? "" : age <= 10 ? "U11" : age <= 12 ? "U13" : age <= 14 ? "U15" : age <= 17 ? "U18" : age <= 20 ? "U21" : "Senior";
    return { cat, age, arc: (a.arcs || [])[0] || "", federation: (a.federations || []).includes("FFTA") || !(a.federations || []).length ? "FFTA" : a.federations[0] };
  }
  const cpCle = () => "ar:" + (who()?.archer_id || "");
  function tirCampagne() {
    window.CarnetCampagne.saisir({ ...campagneProfil(), cle: cpCle(), titre: "Parcours campagne", impacts: M().has("impacts"), surFermer: render }, async (t) => {
      const st = window.CarnetCampagne.stats(t); if (!st.n) return;
      if (PREVIEW) { toast("Aperçu : l'archer enregistrera ce parcours, pas toi"); return; }
      const date = today(), data = { date, saison: `${saisonOf(date) - 1}-${saisonOf(date)}`, objectif: "Parcours campagne", tcDistance: "", tcBlason: "Campagne", compte: String(st.n), scoreCompte: String(st.total), tcTir: t };
      let res; try { res = await API.ecrire(who(), "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data); } catch (err) { toast("Enregistrement impossible : " + err.message); return; }
      const el = $("#sheet");
      el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet" role="dialog" aria-label="Parcours enregistré"><h3>Parcours enregistré dans ton carnet</h3>${res?.enAttente ? `<p class="notice">📴 Pas de réseau : ton parcours est gardé sur ce téléphone et partira tout seul dès que le réseau revient.</p>` : ""}
        <div class="ar-pts-big">${st.total}<small> pts</small><span>${esc(window.CarnetCampagne.libelle(t))}</span></div>${window.CarnetCampagne.feuille(t)}${window.CarnetCampagne.ouVont(t)}
        <div class="acts"><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
      St.saison = saisonOf(date); load();
    });
  }
  // Run-archery (V.1.10) : archers FFTA, ou activé par l'entraîneur sur la fiche
  const RUN = () => TC() && !!window.CarnetRun?.ouvert(St.data.archer);
  const CAMP = () => TC() && !!window.CarnetCampagne?.ouvert(St.data.archer);
  const runCle = () => "ar:" + (who()?.archer_id || "");
  const runData = (t) => { const st = window.CarnetRun.stats(t); return { tcDistance: String(t.run.dist), tcBlason: "Run-archery", compte: String(st.fleches), scoreCompte: "", tcTir: t }; };
  function tirRun() {
    const age = campagneProfil().age;
    window.CarnetRun.saisir({ cle: runCle(), titre: "Run-archery", kids: age != null && age < 15, simple: true, impacts: M().has("impacts"), points: PTS() ? St.points : null, surFermer: render }, async (t) => {
      if (PREVIEW) { toast("Aperçu : l'archer enregistrera ce run, pas toi"); return; }
      const date = today(), data = { date, saison: `${saisonOf(date) - 1}-${saisonOf(date)}`, objectif: "Run-archery", ...runData(t) };
      let res; try { res = await API.ecrire(who(), "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data); } catch (err) { toast("Enregistrement impossible : " + err.message); return; }
      const el = $("#sheet");
      el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet" role="dialog" aria-label="Run enregistré"><h3>Run-archery enregistré dans ton carnet</h3>${res?.enAttente ? `<p class="notice">📴 Pas de réseau : ton run est gardé sur ce téléphone et partira tout seul dès que le réseau revient.</p>` : ""}
        <div class="ar-pts-big">${window.CarnetRun.mmss(window.CarnetRun.stats(t).temps)}<span>${esc(window.CarnetRun.resume(t))}</span></div>${window.CarnetRun.feuille(t)}${window.CarnetRun.ouVont(t)}
        <div class="acts"><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
      St.saison = saisonOf(date); load();
    });
  }
  // Fléchettes (V.1.10, test) : réservé aux testeurs à qui l'entraîneur a ouvert la discipline ; ne compte pas dans le volume de flèches ni dans les tirs comptés
  const FLE = () => !!window.CarnetFlechettes?.ouvert(St.data?.archer);
  const flCle = () => "ar:" + (who()?.archer_id || "");
  const flData = (t) => ({ tcDistance: "2.37", tcBlason: "Fléchettes", compte: "", scoreCompte: "", tcTir: t });
  function flFini(t, res) {
    const F = window.CarnetFlechettes, el = $("#sheet");
    el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet" role="dialog" aria-label="Partie enregistrée"><h3>Partie de fléchettes enregistrée dans ton carnet</h3>${res?.enAttente ? `<p class="notice">📴 Pas de réseau : ta partie est gardée sur ce téléphone et partira toute seule dès que le réseau revient.</p>` : ""}
      <div class="ar-pts-big" style="font-size:1.3rem">${esc(F.libelle(t))}<span>${esc(F.resume(t))}</span></div>${F.feuille(t)}${F.ouVont(t)}
      <div class="acts"><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
  }
  function tirFlechettes() {
    window.CarnetFlechettes.saisir({ cle: flCle(), titre: "Fléchettes", surFermer: render }, async (t) => {
      if (PREVIEW) { toast("Aperçu : l'archer enregistrera cette partie, pas toi"); return; }
      const date = today(), data = { date, saison: `${saisonOf(date) - 1}-${saisonOf(date)}`, objectif: "Fléchettes", ...flData(t) };
      let res; try { res = await API.ecrire(who(), "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data); } catch (err) { toast("Enregistrement impossible : " + err.message); return; }
      flFini(t, res); St.saison = saisonOf(date); load();
    });
  }
  // V.1.10 (option de test) : « Mes points à vérifier avant de tirer », affichés tout seuls au début de chaque tir (toutes les disciplines)
  const PTS = () => TEST() && AVT("points") && !!St.points && !!window.CarnetPoints && window.CarnetPoints.total(St.points.coach) + window.CarnetPoints.total(St.points.archer) > 0;
  function avecPoints(ctx = {}) {
    if (!PTS()) return; let n = 0;
    const go = () => { const L = document.querySelectorAll(".ar-tgt-layer .sheet"), sh = L[L.length - 1] || document.querySelector("#sheet .sheet"); if (!sh) { if (++n < 20) setTimeout(go, 50); return; } if (sh.querySelector(".pts-tir")) return;
      const html = window.CarnetPoints.html(St.points, ctx, true), h = sh.querySelector(":scope > h3"); if (h) h.insertAdjacentHTML("afterend", html); else sh.insertAdjacentHTML("afterbegin", html); };
    setTimeout(go, 0);
  }
  // V.1.10 (script 32) : RGPD — l'archer donne son accord (à sa prochaine connexion), revoit « Mes données », peut demander la suppression
  const RGPD_TXT = `<ul class="tirline" style="padding-left:20px;margin:6px 0 0;display:grid;gap:4px">
      <li><b>Qui les garde :</b> ton entraîneur, seul responsable de ces informations. Elles servent uniquement à ton suivi d'entraînement (séances, concours, carnet, te prévenir en cas de besoin).</li>
      <li><b>Lesquelles :</b> ton identité, ton tir (arc, licence, catégorie), tes contacts, ce que tu notes dans ton carnet (tirs, ressentis), et toutes les données annexes liées à l'utilisation de l'appli.</li>
      <li><b>Qui les voit :</b> ton entraîneur, les encadrants à qui il donne accès à ton club, et Dumoulin Archery, qui gère l'appli. Elles ne sont ni vendues ni données à quelqu'un d'autre.</li>
      <li><b>Combien de temps :</b> tant que ton entraîneur te suit ; elles sont effacées au plus tard 2 saisons après ton départ, ou sous 30 jours si tu le demandes. Les données annexes sont effacées avec le reste.</li>
      <li><b>Tes droits :</b> les voir, les corriger ou les faire supprimer à tout moment, depuis « Mes données », en le disant à ton entraîneur ou en écrivant à <a href="mailto:dumoulin-consulting@caramail.fr">dumoulin-consulting@caramail.fr</a>. Une suppression est faite sous 30 jours.</li></ul>`;
  const moins15 = () => { const n = St.rgpd?.naissance; if (!n) return false; const d = new Date(n + "T12:00:00"), t = new Date(); let a = t.getFullYear() - d.getFullYear(); if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) a--; return a < 15; };
  // informations de sa fiche encore vides, qu'il peut compléter lui-même (jamais ce que l'entraîneur a rempli)
  const ARCS_AR = ["Classique", "Poulies", "Barebow", "Arc droit", "Arc chasse"];
  function manque() {
    const r = St.rgpd || {}, l = [];
    if (!r.naissance) l.push("naissance"); if (!r.sexe) l.push("sexe"); if (!(r.arcs || []).length) l.push("arcs");
    if (!r.tel) l.push("tel"); if (!r.tel2 && (!r.naissance || moins18())) l.push("tel2");
    return l;
  }
  const moins18 = () => { const n = St.rgpd?.naissance; if (!n) return false; const d = new Date(n + "T12:00:00"), t = new Date(); let a = t.getFullYear() - d.getFullYear(); if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) a--; return a < 18; };
  function champsManquants(l) {
    if (!l.length) return "";
    const c = (k, h) => (l.includes(k) ? h : "");
    return `<div style="display:grid;gap:10px"><b>Complète ta fiche</b><span class="tirline" style="margin:0">Ces informations manquent à ton entraîneur. Remplis ce que tu peux.</span>
      ${c("naissance", `<label class="f">Date de naissance<input type="date" name="naissance" max="${new Date().toISOString().slice(0, 10)}"></label>`)}
      ${c("sexe", `<label class="f">Sexe<select name="sexe"><option value="">—</option><option value="F">Femme</option><option value="H">Homme</option></select></label>`)}
      ${c("arcs", `<div class="f">Ton arc<div class="checks">${ARCS_AR.map((x) => `<label><input type="checkbox" name="arc" value="${x}">${x}</label>`).join("")}</div></div>`)}
      ${c("tel", `<label class="f">Ton téléphone<input type="tel" name="tel" inputmode="tel" maxlength="25" placeholder="06 12 34 56 78"></label>`)}
      ${c("tel2", `<label class="f">Téléphone d'un parent (si tu es mineur)<input type="tel" name="tel2" inputmode="tel" maxlength="25" placeholder="06 12 34 56 78"></label>`)}</div>`;
  }
  function lireChamps(f) {
    const v = (n) => (f.elements[n]?.value || "").trim(), d = {};
    ["naissance", "sexe", "tel", "tel2"].forEach((k) => { if (v(k)) d[k] = v(k); });
    const arcs = [...f.querySelectorAll("input[name=arc]:checked")].map((x) => x.value); if (arcs.length) d.arcs = arcs;
    const lic = {}; ["FFTA", "UFOLEP"].forEach((x) => { if (v("lic" + x)) lic[x] = v("lic" + x); }); if (Object.keys(lic).length) d.licences = lic;
    return d;
  }
  function rgpdAccord() {
    const el = $("#sheet"), m15 = moins15(), sansAccord = !St.rgpd?.accord, l = manque();
    el.innerHTML = `<div class="sheet-bg"><form class="sheet" id="rgpd-f" role="dialog" aria-label="Tes données"><h3>${sansAccord ? "🔒 Tes données" : "📝 Complète ta fiche"}</h3>
      ${sansAccord ? `<p style="margin:0">Avant de continuer, voici ce que deviennent les informations de ton espace archer.</p>${RGPD_TXT}` : ""}
      ${champsManquants(l)}
      ${sansAccord ? `<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="ok" required style="width:20px;height:20px;accent-color:var(--accent);flex:none"><span>J'accepte que mon entraîneur garde ces informations pour mon suivi d'entraînement.</span></label>
      ${m15 ? `<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" name="parent" required style="width:20px;height:20px;accent-color:var(--accent);flex:none"><span>J'ai moins de 15 ans : un parent a lu ce message avec moi et il est d'accord.</span></label>` : ""}` : ""}
      <div class="acts"><button type="button" class="btn" id="rgpd-plus">Plus tard</button><button class="btn primary">${sansAccord ? "J'accepte" : "Enregistrer"}</button></div>
      <span class="tirline">Tu le retrouves quand tu veux dans Paramètres. Une question ? Parles-en à ton entraîneur.</span></form></div>`;
    $("#rgpd-plus").addEventListener("click", () => { el.innerHTML = ""; });
    $("#rgpd-f").addEventListener("submit", async (ev) => { ev.preventDefault(); const f = ev.target, b = f.querySelector(".primary"), d = lireChamps(f);
      if (d.tel && !/^[0-9 +.()-]{6,25}$/.test(d.tel) || d.tel2 && !/^[0-9 +.()-]{6,25}$/.test(d.tel2)) { toast("Écris les numéros avec des chiffres seulement"); return; }
      b.disabled = true;
      try {
        if (Object.keys(d).length && API.completer) { await API.completer(who(), d); St.rgpd = { ...(St.rgpd || {}), ...d, licences: { ...(St.rgpd?.licences || {}), ...(d.licences || {}) } }; if (St.tels) St.tels = { tel: St.tels.tel || d.tel || "", tel2: St.tels.tel2 || d.tel2 || "" }; }
        if (sansAccord) { const dt = await API.rgpdAccord(who(), !!f.parent?.checked); St.rgpd = { ...(St.rgpd || {}), accord: dt }; }
        el.innerHTML = ""; toast(sansAccord ? "Merci, ton accord est enregistré" : "Merci, ta fiche est complétée"); render();
      } catch (err) { b.disabled = false; toast(err.message === "apercu" ? "Aperçu : c'est l'archer qui remplit" : "Enregistrement impossible : " + err.message); } });
  }
  function rgpdSuppression() {
    const el = $("#sheet");
    el.innerHTML = `<div class="sheet-bg"><form class="sheet" id="rgpd-s" role="dialog" aria-label="Supprimer mes données"><h3>Demander la suppression de mes données</h3>
      <p style="margin:0">Ta demande part chez ton entraîneur. Sous 30 jours, il supprime ta fiche, ton carnet et ton accès ; tu ne pourras plus utiliser ton espace archer.</p>
      <label class="f">Un mot pour lui (facultatif)<textarea name="msg" rows="3" maxlength="1000" placeholder="ex. Je quitte le club en fin de saison"></textarea></label>
      <div class="acts"><button type="button" class="btn" id="rgpd-ann">Annuler</button><button class="btn danger">Envoyer ma demande</button></div></form></div>`;
    $("#rgpd-ann").addEventListener("click", () => { el.innerHTML = ""; });
    $("#rgpd-s").addEventListener("submit", async (ev) => { ev.preventDefault(); const msg = ev.target.msg.value.trim();
      try { await API.rgpdSuppression(who(), msg); St.rgpd = { ...(St.rgpd || {}), demande: { createdAt: Date.now(), message: msg } }; el.innerHTML = ""; toast("Ta demande est envoyée à ton entraîneur"); render(); }
      catch (err) { toast(err.message === "apercu" ? "Aperçu : c'est l'archer qui fait sa demande" : "Envoi impossible : " + err.message); } });
  }
  // Contacter le support depuis les Paramètres — l'appli prépare l'e-mail (objet « Signaler un problème », message, infos utiles) et ouvre la messagerie de l'archer
  const SUPPORT_MAIL = "dumoulin-archery@caramail.fr"; // V.1.10.154
  function contactSupport() {
    const el = $("#sheet"), a = St.data.archer || {};
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="sup-f" role="dialog" aria-label="Signaler un problème"><h3>🐞 Signaler un problème</h3>
      <label class="f">Ton message<textarea name="msg" rows="5" maxlength="3000" required placeholder="Explique ce qui se passe : sur quel écran, ce que tu as fait, ce qui s'affiche…"></textarea></label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="infos" checked> Joindre les infos utiles (version de l'appli, appareil, onglet ouvert)</label>
      <span class="tirline" style="margin:0">Ta messagerie s'ouvre avec le message prêt : il ne reste qu'à l'envoyer. Si rien ne s'ouvre, écris à <a href="mailto:${SUPPORT_MAIL}">${SUPPORT_MAIL}</a>.</span>
      <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Préparer l'e-mail</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    $("#sup-f").addEventListener("submit", (ev) => {
      ev.preventDefault(); const f = ev.target, msg = f.msg.value.trim(); if (!msg) return;
      const qui = name(a), clubs = (St.data.clubs || []).map((c) => c.nom).filter(Boolean).join(", ");
      let corps = `${msg}\n\n— ${qui}${clubs ? " (" + clubs + ")" : ""}`;
      if (f.infos.checked) { const V = window.CARNET_VERSION; corps += `\n\n----- Infos pour le support -----\nAppli : ${V ? "V." + V.v + (V.test ? " (test)" : "") : "?"}\nOnglet : ${St.tab || "parametres"}\nAppareil : ${navigator.userAgent}\nÉcran : ${screen.width}×${screen.height}\nConnexion : ${navigator.onLine ? "en ligne" : "hors ligne"}\nDate : ${new Date().toLocaleString("fr-FR")}`; }
      const url = `mailto:${SUPPORT_MAIL}?subject=${encodeURIComponent(`[Carnet d'entraînement] Signaler un problème – ${qui}`)}&body=${encodeURIComponent(corps)}`;
      if (PREVIEW) { toast("Aperçu : c'est l'archer qui envoie son message"); return; }
      window.location.href = url; el.innerHTML = ""; toast("Ta messagerie s'ouvre : vérifie puis envoie le message");
    });
  }
  function tirDirect() { if (!M().has("impacts")) return tirSimple(); return tirCible(); }
  // Tir compté sans cible : distance, blason, flèches et score, puis la moyenne et la comparaison avec le tir précédent
  function tirSimple() {
    const D = tirDefaut(), el = $("#sheet");
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="tc-form"><h3>Nouveau tir compté</h3>
      <div class="grid2"><label class="f">Date<input type="date" name="date" required value="${today()}"></label><label class="f">Distance (m)<input type="number" inputmode="numeric" min="0" name="tcDistance" list="ts-dl" value="${esc(D.distance)}"><datalist id="ts-dl">${D.distances.map((x) => `<option value="${x}">`).join("")}</datalist></label></div>
      <label class="f">Blason<select name="tcBlason"><option value="">—</option>${window.CarnetBlasonOpts ? window.CarnetBlasonOpts(D.blason) : ""}</select></label>
      <div class="grid2"><label class="f">Nombre de flèches<input type="number" inputmode="numeric" min="1" name="compte" id="ts-n" required placeholder="ex. 30"></label><label class="f">Score<input type="number" inputmode="numeric" min="0" name="scoreCompte" id="ts-s" required></label></div>
      <span class="tirline" id="ts-m"></span>
      <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Enregistrer</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    const mm = () => { const n = Number($("#ts-n").value), sc = Number($("#ts-s").value); $("#ts-m").textContent = n > 0 && sc >= 0 && $("#ts-s").value !== "" ? `Moyenne : ${(sc / n).toFixed(2).replace(".", ",")} par flèche` : ""; };
    $("#ts-n").addEventListener("input", mm); $("#ts-s").addEventListener("input", mm);
    $("#tc-form").addEventListener("submit", async (ev) => {
      ev.preventDefault(); const fd = new FormData(ev.target), date = fd.get("date"), n = Number(fd.get("compte")), sc = Number(fd.get("scoreCompte"));
      if (!date || !(n > 0) || fd.get("scoreCompte") === "") return;
      if (sc > n * 10) { toast(`Score impossible : ${n} flèches font au plus ${n * 10} points`); return; }
      if (PREVIEW) { toast("Aperçu : l'archer enregistrera ce tir, pas toi"); return; }
      const data = { date, saison: `${saisonOf(date) - 1}-${saisonOf(date)}`, objectif: "Tir compté", tcDistance: String(fd.get("tcDistance") || ""), tcBlason: fd.get("tcBlason") || "", compte: String(n), scoreCompte: String(sc) };
      const lab = [data.tcDistance ? data.tcDistance + " m" : "", data.tcBlason].filter(Boolean).join(" · ");
      const prev = St.data.entrees.filter((x) => num(x.scoreCompte) != null && Number(x.compte) > 0 && [x.tcDistance ? x.tcDistance + " m" : "", x.tcBlason].filter(Boolean).join(" · ") === lab && x.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];
      try { await API.ecrire(who(), "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data); } catch (err) { toast("Enregistrement impossible : " + err.message); return; }
      const moy = sc / n, d = prev ? moy - Number(prev.scoreCompte) / Number(prev.compte) : null;
      el.innerHTML = ""; toast(`Tir enregistré : ${moy.toFixed(2).replace(".", ",")} par flèche${d == null ? "" : ` (${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2).replace(".", ",")} vs le tir précédent)`}`);
      St.saison = saisonOf(date); load();
    });
  }
  function tirCible() {
    const D = tirDefaut();
    cibleSheet({ distance: D.distance, blason: D.blason, fpv: D.fpv, nbVolees: D.nbVolees }, async (t) => {
      const fl = t.volees.flat(); if (!fl.length) return;
      const sc = fl.reduce((a, k) => a + kv(k), 0), date = today();
      const data = { date, saison: `${saisonOf(date) - 1}-${saisonOf(date)}`, objectif: "Tir compté", tcDistance: String(t.distance || ""), tcBlason: t.blason || "", compte: String(fl.length), scoreCompte: String(sc), tcTir: t };
      const others = St.data.entrees.slice(), bil = window.CarnetCible?.bilan ? window.CarnetCible.bilan(t, others) : "";
      if (PREVIEW) { toast("Aperçu : l'archer enregistrera ce tir, pas toi"); return; }
      const id = "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let res; try { res = await API.ecrire(who(), id, data); } catch (err) { toast("Enregistrement impossible : " + err.message + ". Ton tir reste gardé sur le téléphone."); return; }
      oublierTir(); const el = $("#sheet");
      el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet" role="dialog" aria-label="Bilan du tir"><h3>Tir enregistré dans ton carnet</h3>${res?.enAttente ? `<p class="notice">📴 Pas de réseau : ton tir est gardé sur ce téléphone et partira tout seul dès que le réseau revient.</p>` : ""}${bil}
        <span class="tirline">Ajoute ton ressenti si tu veux : touche la ligne « Tir compté » du jour dans « Mon carnet ».</span>
        <div class="acts"><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
      St.saison = saisonOf(date); load();
    });
  }
  // Fiche courte pour les plus jeunes (sans « Mon carnet ») : smileys et « qu'as-tu appris aujourd'hui ? »
  const HUMEURS = [[2, "😞", "Dur"], [5, "😐", "Moyen"], [7, "🙂", "Bien"], [9, "😄", "Super"]];
  function formSimple(e) {
    const el = $("#sheet"); let note = num(e.note);
    const sel = () => HUMEURS.reduce((m, h) => (note != null && Math.abs(h[0] - note) < Math.abs(m[0] - note) ? h : m), HUMEURS[0]);
    const draw = () => {
      el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet ar-simple" id="ar-sform"><h3>Ma séance du ${esc(dObj(e.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))}</h3>
        <div class="f">Comment ça s'est passé ?<div class="hum" role="group" aria-label="Mon ressenti">${HUMEURS.map(([v, ic, l]) => `<button type="button" class="hum-b" data-hum="${v}" aria-pressed="${note != null && sel()[0] === v}"><span aria-hidden="true">${ic}</span><small>${l}</small></button>`).join("")}</div></div>
        ${e.objectif ? `<span class="tirline">Thème de la séance : ${esc(e.objectif)}</span>` : ""}
        <label class="f">Qu'as-tu appris aujourd'hui ?<textarea name="commentaire" placeholder="Ex. garder l'épaule basse, bien viser le jaune…">${esc(e.commentaire || "")}</textarea></label>
        ${e.commentaireCoach ? `<div class="coach-mot"><b>💬 Le mot de ton entraîneur</b><p style="margin:4px 0 0;color:var(--ink)">${esc(e.commentaireCoach)}</p></div>` : ""}
        <div class="acts"><button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Enregistrer</button></div></form></div>`;
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
      el.querySelectorAll("[data-hum]").forEach((b) => b.addEventListener("click", () => { e.commentaire = $("#ar-sform").commentaire.value; note = Number(b.dataset.hum); draw(); }));
      $("#ar-sform").addEventListener("submit", async (ev) => {
        ev.preventDefault(); if (PREVIEW) { toast("Aperçu : l'archer pourra enregistrer ici, pas toi"); return; }
        const data = { date: e.date, saison: `${saisonOf(e.date) - 1}-${saisonOf(e.date)}`, objectif: e.objectif || "", note: note == null ? "" : String(note), commentaire: $("#ar-sform").commentaire.value.trim() };
        try { await API.ecrire(who(), e.id, data); el.innerHTML = ""; toast("C'est noté, bravo !"); load(); } catch (err) { toast("Enregistrement impossible : " + err.message); }
      });
    };
    draw();
  }
  function formEntry(e = null) {
    // fiche courte (option des profils) : pour les séances du club et les séances notées par l'archer, pas pour les concours ni les tirs comptés
    const courte = M().has("courte") && !e?.concoursId && !(e && ["Tir compté", "Parcours campagne", "Run-archery"].includes(e.objectif) && !e.seanceId);
    // fiche courte + carnet (ou tir compté) : smileys en haut, la fiche complète repliée dans « Plus de détails »
    const hyb = courte && (M().has("carnet") || TC());
    if (courte && !hyb) return formSimple(e || { id: "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: today(), __new: true });
    const d = e || { date: today() }, el = $("#sheet");
    const lock = e?.concoursId ? "readonly" : "";
    const tcD = tirDefaut(), tcLast = e ? {} : { tcDistance: tcD.distance, tcBlason: tcD.blason }; // reprend la dernière distance // flèches et score d'un concours : saisis par l'entraîneur
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="ar-form"><h3>${e?.__new ? "Ma séance du " + esc(dObj(e.date).toLocaleDateString("fr-FR")) : e ? "Ma séance" : "Noter une séance"}</h3>${e && !e.__new && ptsDe(e) != null ? `<div class="ar-pts-big">${ptsDe(e)}<small> pts</small>${e.tcDistance && !e.concoursId ? `<span>à ${esc(e.tcDistance)} m</span>` : ""}</div>` : ""}
      <div class="grid2"><label class="f">Date<input type="date" name="date" required value="${esc(d.date)}" ${e?.seanceId || e?.concoursId ? "readonly" : ""}></label><label class="f">Objectif<input type="text" name="objectif" value="${esc(d.objectif)}"></label></div>
      ${hyb ? `<div class="f">Comment ça s'est passé ?<div class="hum" role="group" aria-label="Mon ressenti">${HUMEURS.map(([v, ic, l]) => `<button type="button" class="hum-b" data-humf="${v}" aria-pressed="${num(d.note) != null && HUMEURS.reduce((m, h) => (Math.abs(h[0] - d.note) < Math.abs(m[0] - d.note) ? h : m), HUMEURS[0])[0] === v}"><span aria-hidden="true">${ic}</span><small>${l}</small></button>`).join("")}</div><input type="hidden" name="note" id="ar-note" value="${esc(d.note ?? "")}"></div>
        <label class="f">Qu'as-tu appris aujourd'hui ?<textarea name="commentaire" placeholder="Ex. garder l'épaule basse, bien viser le jaune…">${esc(d.commentaire)}</textarea></label>
        <details class="ar-more" ${VOL.some(([k]) => num(d[k]) != null) || num(d.scoreCompte) != null || d.emotion || d.atteint ? "open" : ""}><summary>➕ Plus de détails : flèches, tir compté, objectif atteint, émotion</summary>` : ""}
      <div class="f">Flèches tirées<div class="grid5">${VOL.filter(([k]) => k !== "compte" || e?.concoursId).map(([k, l]) => `<label class="f" style="font-weight:500">${l}<input type="number" inputmode="numeric" min="0" name="${k}" value="${esc(d[k])}" placeholder="${d.auto?.[k] ? "+" + d.auto[k] : "0"}" ${lock}></label>`).join("")}</div>${e?.auto ? `<span class="tirline">Les chiffres grisés viennent des feuilles de marque de ton entraîneur.</span>` : ""}</div>
      ${e?.concoursId ? `<input type="hidden" name="scoreCompte" value="${esc(d.scoreCompte)}"><label class="f">Score du concours<input type="number" name="scoreCompet" value="${esc(d.scoreCompet)}" readonly></label>`
      : !TC() ? `<input type="hidden" name="scoreCompte" value="${esc(d.scoreCompte)}"><input type="hidden" name="tcDistance" value="${esc(d.tcDistance ?? "")}"><input type="hidden" name="tcBlason" value="${esc(d.tcBlason ?? "")}"><input type="hidden" name="compte" value="${esc(d.compte ?? "")}"><input type="hidden" name="scoreCompet" value="${esc(d.scoreCompet)}"><input type="hidden" name="tcTir" value="${esc(d.tcTir ? JSON.stringify(d.tcTir) : "")}">`
      : `<div class="f ar-tc"><b>Mon tir compté</b><span class="tirline">Note ton score pour suivre ta progression (courbe dans « Mon carnet »).</span>
        <div class="grid4"><label class="f" style="font-weight:500">Distance (m)<input type="number" inputmode="numeric" min="0" name="tcDistance" list="ar-dl" value="${esc(d.tcDistance ?? tcLast.tcDistance ?? "")}" placeholder="${esc(d.auto?.tcDistance ?? "")}"><datalist id="ar-dl">${tcD.distances.map((x) => `<option value="${x}">`).join("")}</datalist></label>
          <label class="f" style="font-weight:500">Blason<select name="tcBlason"><option value="">—</option>${window.CarnetBlasonOpts ? window.CarnetBlasonOpts(d.tcBlason ?? tcLast.tcBlason ?? "") : ""}</select></label>
          <label class="f" style="font-weight:500">Flèches<input type="number" inputmode="numeric" min="0" name="compte" id="ar-tcn" value="${esc(d.compte)}" placeholder="${d.auto?.compte ? "+" + d.auto.compte : "ex. 30"}"></label>
          <label class="f" style="font-weight:500">Score<input type="number" inputmode="numeric" min="0" name="scoreCompte" id="ar-tcs" value="${esc(d.scoreCompte)}" placeholder="${esc(d.auto?.scoreCompte ?? "")}"></label></div>
        <span class="tirline" id="ar-tcm"></span>
        ${window.CarnetFlechettes.est(d.tcTir) ? `<button type="button" class="btn primary" id="ar-fl">🎯 Voir / modifier ma partie de fléchettes</button>${window.CarnetFlechettes.feuille(d.tcTir)}` : ""}
        ${window.CarnetRun.est(d.tcTir) ? `<button type="button" class="btn primary" id="ar-run">🏃 Voir / modifier mon run-archery</button>${window.CarnetRun.feuille(d.tcTir)}` : ""}
        ${window.CarnetRun.est(d.tcTir) || window.CarnetFlechettes.est(d.tcTir) ? "" : window.CarnetCampagne.est(d.tcTir) ? `<button type="button" class="btn primary" id="ar-cp">⛰ Voir / modifier mon parcours campagne</button>${window.CarnetCampagne.feuille(d.tcTir)}` : `${CAMP() ? `<button type="button" class="btn" id="ar-cp">⛰ Noter un parcours campagne</button>` : ""}${RUN() ? `<button type="button" class="btn" id="ar-run">🏃 Noter un run-archery</button>` : ""}`}
        ${window.CarnetCible && M().has("impacts") && !window.CarnetCampagne.est(d.tcTir) && !window.CarnetRun.est(d.tcTir) && !window.CarnetFlechettes.est(d.tcTir) ? `<button type="button" class="btn primary" id="ar-cible">🎯 ${tirEnCours(e?.id) ? "Reprendre mon tir en cours" : d.tcTir ? "Voir / modifier mon tir sur la cible" : "Saisir mon tir sur la cible"}</button>` : ""}
        <input type="hidden" name="tcTir" id="ar-tctir" value="${esc(d.tcTir ? JSON.stringify(d.tcTir) : "")}"></div>
      <input type="hidden" name="scoreCompet" value="${esc(d.scoreCompet)}">`}
      <div class="f">Objectif atteint<div class="radio">${[["", "Je ne sais pas"], ["O", "Oui"], ["N", "Non"]].map(([v, l]) => `<label><input type="radio" name="atteint" value="${v}" ${(d.atteint || "") === v ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
      <div class="grid2">${hyb ? "" : `<label class="f">Ressenti (0 à 10)<select name="note"><option value="">—</option>${Array.from({ length: 11 }, (_, i) => `<option ${String(d.note ?? "") === String(i) ? "selected" : ""}>${i}</option>`).join("")}</select></label>`}
        <label class="f">Émotion<select name="emotion"><option value="">—</option>${EMOTIONS.map((x) => `<option ${d.emotion === x ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
      ${hyb ? "</details>" : ""}
      ${d.commentaireCoach ? `<div class="coach-mot"><b>💬 Le mot de ton entraîneur</b><p style="margin:4px 0 0;color:var(--ink)">${esc(d.commentaireCoach)}</p></div>` : ""}
      ${hyb ? "" : `<label class="f">Mes commentaires<textarea name="commentaire">${esc(d.commentaire)}</textarea></label>`}
      <div class="acts">${e && !e.__new && String(e.id).startsWith("a_") ? `<button type="button" class="btn danger left" id="ar-del">${e.objectif === "Tir compté" ? "Supprimer ce tir" : e.objectif === "Parcours campagne" ? "Supprimer ce parcours" : e.objectif === "Run-archery" ? "Supprimer ce run" : e.objectif === "Fléchettes" ? "Supprimer cette partie" : "Supprimer la séance"}</button>` : ""}${e && !e.__new && !e.concoursId && !(String(e.id).startsWith("a_") && e.objectif === "Tir compté") && (num(e.scoreCompte) != null || e.tcTir) ? `<button type="button" class="btn danger left" id="ar-tcdel">Effacer le tir compté</button>` : ""}<button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Enregistrer</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    el.querySelectorAll("[data-humf]").forEach((b) => b.addEventListener("click", () => { $("#ar-note").value = b.dataset.humf; el.querySelectorAll("[data-humf]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
    const tcm = () => { const n = Number($("#ar-tcn")?.value), sc = Number($("#ar-tcs")?.value), o = $("#ar-tcm"); if (!o) return; o.textContent = n > 0 && sc > 0 ? `Moyenne : ${(sc / n).toFixed(2).replace(".", ",")} point${sc / n >= 2 ? "s" : ""} par flèche` : ""; };
    $("#ar-tcn")?.addEventListener("input", tcm); $("#ar-tcs")?.addEventListener("input", tcm); tcm();
    $("#ar-cp")?.addEventListener("click", () => {
      const f = $("#ar-form"); let prev = null; try { prev = f.tcTir.value ? JSON.parse(f.tcTir.value) : null; } catch (err) { prev = null; }
      const garde = el.innerHTML, valeurs = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v]));
      // la saisie du parcours prend la place de la fiche ; on la remet ensuite avec le parcours
      window.CarnetCampagne.saisir({ ...campagneProfil(), tir: window.CarnetCampagne.est(prev) ? prev : null, impacts: M().has("impacts"), cle: window.CarnetCampagne.est(prev) ? null : cpCle() + ":" + (e?.id || "nouveau"), titre: "Parcours campagne" }, (t) => {
        const st = window.CarnetCampagne.stats(t);
        formEntry({ ...(e || {}), ...valeurs, tcDistance: "", tcBlason: "Campagne", compte: String(st.n), scoreCompte: String(st.total), tcTir: t, objectif: valeurs.objectif || "Parcours campagne", __new: e?.__new });
      });
    });
    $("#ar-fl")?.addEventListener("click", () => {
      const f = $("#ar-form"); let prev = null; try { prev = f.tcTir.value ? JSON.parse(f.tcTir.value) : null; } catch (err) { prev = null; }
      const valeurs = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v]));
      window.CarnetFlechettes.saisir({ tir: prev, titre: "Fléchettes" }, (t) => formEntry({ ...(e || {}), ...valeurs, ...flData(t), objectif: valeurs.objectif || "Fléchettes", __new: e?.__new }));
    });
    $("#ar-run")?.addEventListener("click", () => {
      const f = $("#ar-form"); let prev = null; try { prev = f.tcTir.value ? JSON.parse(f.tcTir.value) : null; } catch (err) { prev = null; }
      const valeurs = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v])), age = campagneProfil().age;
      window.CarnetRun.saisir({ tir: window.CarnetRun.est(prev) ? prev : null, cle: window.CarnetRun.est(prev) ? null : runCle() + ":" + (e?.id || "nouveau"), titre: "Run-archery", kids: age != null && age < 15, simple: true, impacts: M().has("impacts") }, (t) => {
        formEntry({ ...(e || {}), ...valeurs, ...runData(t), objectif: valeurs.objectif || "Run-archery", __new: e?.__new });
      });
    });
    $("#ar-cible")?.addEventListener("click", () => {
      const f = $("#ar-form"); let prev = null; try { prev = f.tcTir.value ? JSON.parse(f.tcTir.value) : null; } catch (err) { prev = null; }
      cibleSheet({ id: e?.id, distance: f.tcDistance.value || prev?.distance || tcD.distance, blason: f.tcBlason.value || prev?.blason || "", fpv: tcD.fpv, nbVolees: tcD.nbVolees, prev }, (t) => {
        const sc = t.volees.flat().reduce((a, k) => a + kv(k), 0), n = t.volees.flat().length;
        f.tcDistance.value = t.distance; f.tcBlason.value = t.blason; f.compte.value = n || ""; f.scoreCompte.value = n ? sc : ""; f.tcTir.value = n ? JSON.stringify(t) : "";
        $("#ar-cible").textContent = n ? "🎯 Voir / modifier mon tir sur la cible" : "🎯 Saisir mon tir sur la cible"; tcm();
      });
    });
    // Compteur de flèches : pendant la séance, un appui après chaque volée au lieu de compter le total à la fin.
    // Les chiffres sont gardés sur le téléphone tant que la séance n'est pas enregistrée (appli fermée, retour…).
    const cleVol = cleTir((e?.id || "nouveau") + ":vol");
    {
      const f = $("#ar-form"), brou = lsGet(cleVol, null) || {}, champs = VOL.map(([k]) => f.elements[k]).filter((i) => i && !i.readOnly);
      let pas = lsGet("ar-volee", 6), repris = false;
      champs.forEach((i) => { if (brou[i.name] && !i.value) { i.value = brou[i.name]; repris = true; } });
      const garde = () => { const b = {}; champs.forEach((i) => { if (Number(i.value) > 0) b[i.name] = i.value; }); if (Object.keys(b).length) lsSet(cleVol, b); else try { localStorage.removeItem(cleVol); } catch (err) { /* rien */ } };
      champs.forEach((i) => {
        const z = document.createElement("div"); z.className = "ar-cpt";
        z.innerHTML = `<button type="button" data-d="-1" aria-label="Enlever une flèche">−1</button><button type="button" data-d="1" aria-label="Ajouter une flèche">+1</button><button type="button" data-d="v" class="ar-cpt-v" aria-label="Ajouter une volée">+${pas}</button>`;
        z.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (!b) return; const n = Math.max(0, (Number(i.value) || 0) + (b.dataset.d === "v" ? pas : Number(b.dataset.d))); i.value = n || ""; garde(); try { navigator.vibrate?.(15); } catch (err) { /* rien */ } });
        i.after(z); i.addEventListener("input", garde);
      });
      if (champs.length) {
        const s = document.createElement("div"); s.className = "ar-cpt-pas";
        const txt = () => `<b>Flèches par volée :</b> <select aria-label="Flèches par volée">${Array.from({ length: 12 }, (_, k) => k + 1).map((n) => `<option ${n === pas ? "selected" : ""}>${n}</option>`).join("")}</select> · après chaque volée, touche « +${pas} » sous le bon type de tir.`; // V.1.10.164 : de 1 à 12 flèches
        s.innerHTML = txt();
        s.addEventListener("change", (ev) => { pas = Number(ev.target.value) || 6; lsSet("ar-volee", pas); s.innerHTML = txt(); f.querySelectorAll(".ar-cpt-v").forEach((b) => (b.textContent = "+" + pas)); });
        champs[0].closest(".grid5").before(s);
        if (repris) { const det = champs[0].closest("details"); if (det) det.open = true; setTimeout(() => toast("Tes flèches de la séance en cours sont reprises"), 50); }
      }
    }
    const del = $("#ar-del");
    if (del) del.onclick = async () => { if (!del.dataset.ok) { del.dataset.ok = 1; del.textContent = "Confirmer la suppression"; return; } if (PREVIEW) { toast("Aperçu : l'archer pourra supprimer ici"); return; } try { await API.supprimer(who(), e.id); el.innerHTML = ""; toast(e.objectif === "Tir compté" ? "Tir supprimé" : "Séance supprimée"); load(); } catch (err) { toast(err.message); } };
    // Effacer seulement le tir compté d'une séance (la séance, les flèches et le ressenti restent)
    const tcd = $("#ar-tcdel");
    if (tcd) tcd.onclick = async () => { if (!tcd.dataset.ok) { tcd.dataset.ok = 1; tcd.textContent = "Confirmer : effacer le tir"; return; } if (PREVIEW) { toast("Aperçu : l'archer pourra effacer son tir ici"); return; }
      try { await API.ecrire(who(), e.id, { scoreCompte: "", compte: "", tcDistance: "", tcBlason: "", tcTir: null }); el.innerHTML = ""; toast("Tir compté effacé"); load(); } catch (err) { toast(err.message); } };
    $("#ar-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (PREVIEW) { toast("Aperçu : l'archer pourra enregistrer ici, pas toi"); return; } const fd = new FormData(ev.target), date = fd.get("date"); if (!date) return;
      const data = { date, saison: `${saisonOf(date) - 1}-${saisonOf(date)}` };
      ["objectif", "atteint", "note", "emotion", "commentaire", "scoreCompte", "scoreCompet", "tcDistance", "tcBlason", ...VOL.map(([k]) => k)].forEach((k) => (data[k] = String(fd.get(k) ?? "").trim()));
      try { const tj = fd.get("tcTir"); if (tj) data.tcTir = JSON.parse(tj); } catch (err) { /* tir illisible : ignoré */ }
      const id = e?.id || "a_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      try { const r = await API.ecrire(who(), id, data); oublierTir(e?.id); try { localStorage.removeItem(cleVol); } catch (err) { /* rien */ } el.innerHTML = ""; toast(r?.enAttente ? "Gardé sur ton téléphone : ça partira dès que le réseau revient" : "Enregistré dans ton carnet"); St.saison = saisonOf(date); load(); } catch (err) { toast("Enregistrement impossible : " + err.message); }
    });
  }
  // ---------- Concours ----------
  // V.1.10.98 : « Concours et calendrier » en trois onglets (calendrier, mes inscriptions, historique), en tuiles ou en liste
  function vConcours() {
    const t = today(), list = St.data.concours.slice().sort((a, b) => b.date.localeCompare(a.date));
    const up = list.filter((c) => (c.dateFin || c.date) >= t).reverse(), past = list.filter((c) => (c.dateFin || c.date) < t);
    const cal = (St.data.calendrier || []).filter((c) => (c.dateFin || c.date) >= t && !list.some((x) => x.id === c.id));
    const avenir = [...up.map((c) => [c, true]), ...cal.map((c) => [c, false])].sort((p, q) => p[0].date.localeCompare(q[0].date));
    const mesIns = avenir.filter(([c, ins]) => (ins && decOf(c.id)?.statut !== "desinscrit") || (!ins && decOf(c.id)?.statut === "inscrit"));
    const feds = [...new Set([...(St.data.archer?.federations || []), ...avenir.map(([c]) => c.federation)].filter(Boolean))];
    const og = ["cal", "ins", "hist"].includes(St.coOnglet) ? St.coOnglet : "cal", vue = prefs().coVue === "liste" ? "liste" : "tuiles", fil = St.coFiltre || "tous";
    const ic = { cal: "📅", ins: "📋", hist: "🕘" };
    let h = `<div class="co-top"><div class="co-tt"><h2>🎯 Concours <span>&amp;</span> calendrier</h2>${feds.map((f) => `<span class="co-fed">${esc(f)}</span>`).join("")}</div>
      ${og !== "hist" ? `<label class="co-q"><span aria-hidden="true">🔍</span><input type="search" id="co-q" placeholder="Rechercher un concours…" value="${esc(St.coQ || "")}" aria-label="Rechercher un concours"></label>` : ""}</div>
      <div class="co-bar"><div class="co-ong" role="tablist">${[["cal", `Calendrier${feds.length ? " " + esc(feds.join(" / ")) : ""}`], ["ins", `Mes inscriptions (${mesIns.length})`], ["hist", "Historique"]].map(([k, l]) => `<button role="tab" data-coong="${k}" aria-selected="${og === k}">${ic[k]} ${l}</button>`).join("")}</div>
      ${og !== "hist" ? `<div class="co-outils"><div class="co-fil">${[["salle", "🏠 En salle"], ["ext", "🌳 Extérieur"], ["tous", "Tous"]].map(([k, l]) => `<button data-cofil="${k}" aria-pressed="${fil === k}">${l}</button>`).join("")}</div>
        <div class="co-vue">${[["liste", "☰", "En liste"], ["tuiles", "▦", "En tuiles"]].map(([k, l, a]) => `<button data-covue="${k}" aria-pressed="${vue === k}" aria-label="${a}" title="${a}">${l}</button>`).join("")}</div></div>` : ""}</div>`;
    if (og === "hist") return h + coHistorique(past);
    if (!mesIns.length && og === "cal") h += `<div class="co-info"><span aria-hidden="true">ⓘ</span><div><b>Tu n'es inscrit à aucun concours pour l'instant.</b><span>Ton entraîneur ne t'a pas encore inscrit à ces concours. Si tu t'es inscrit toi-même, dis-le-lui avec « Ma réponse ».</span></div></div>`;
    return h + `<div id="co-res">${coResultats(og === "ins" ? mesIns : avenir, vue)}</div>`;
  }
  function coResultats(l0, vue) {
    const fil = St.coFiltre || "tous", q = (St.coQ || "").trim().toLowerCase();
    const sal = (c) => (c.types || []).includes("salle");
    const l = l0.filter(([c]) => (fil === "tous" || (fil === "salle" ? sal(c) : !sal(c))) && (!q || [c.nom, c.lieu, c.federation, ...(c.types || []).map((x) => TYPES[x] || x)].join(" ").toLowerCase().includes(q)));
    if (!l.length) return `<p class="notice">${l0.length ? "Aucun concours ne correspond à ta recherche." : St.coOnglet === "ins" ? "Tu n'as aucune inscription à venir. Dis à ton entraîneur à quels concours tu es inscrit avec « Ma réponse »." : "Aucun concours à venir pour l'instant."}</p>`;
    return vue === "liste" ? `<div class="list">${l.map(([c, ins]) => coLigne(c, ins)).join("")}</div>` : `<div class="co-tuiles">${l.map(([c, ins]) => coTuile(c, ins)).join("")}</div>`;
  }
  const coJour = (c) => { const j = (d) => dObj(d).toLocaleDateString("fr-FR", { weekday: "short" }).replace(/^./, (x) => x.toUpperCase()); return c.dateFin && c.dateFin !== c.date ? `${j(c.date).replace(".", "")}.-${j(c.dateFin)}` : j(c.date); };
  const coDate = (c) => `${dObj(c.date).getDate()}${c.dateFin && c.dateFin !== c.date ? "-" + dObj(c.dateFin).getDate() : ""}`;
  const coMois = (c) => dObj(c.dateFin && c.dateFin !== c.date ? c.dateFin : c.date).toLocaleDateString("fr-FR", { month: "short" }).toUpperCase();
  function coEtat(c, ins) {
    const d = decOf(c.id)?.statut;
    if (ins) return d === "desinscrit" ? ["non", "Désinscrit"] : ["oui", "Inscrit"];
    return d === "inscrit" ? ["att", "Inscrit · à confirmer"] : d === "desinscrit" ? ["non", "Désinscrit"] : ["non", "Pas inscrit"];
  }
  const coTir = (c, r) => { const ty = c.types || [], b = ty.includes("salle") ? "Tir en salle" : ty.includes("exterieur") ? "Tir en extérieur" : ty.map((x) => TYPES[x] || x).join(", ") || "Concours"; return b + (r?.distance ? ` (${r.distance} m)` : ""); };
  const coRepondre = (c) => (API.declarer && !PREVIEW && !TESTW && St.data?.declarations ? `<button class="btn co-rep" data-act="dec-ouvrir" data-id="${esc(c.id)}">💬 ${decOf(c.id) ? "Modifier ma réponse" : "Ma réponse"}</button>` : "");
  function coTuile(c, ins) {
    const r = ins ? c.resultat || {} : {}, [k, l] = coEtat(c, ins), d = decOf(c.id);
    return `<article class="co-tuile${ins ? " ins" : ""}"><div class="co-ban"><span class="co-dt"><b>${coDate(c)}</b><small>${coMois(c)}</small></span><span class="co-cible" aria-hidden="true"></span><span class="co-j">${esc(coJour(c))}</span></div>
      <div class="co-corps"><h3>${esc(c.nom || c.lieu || "Concours")}</h3><span class="co-m">${esc([(c.types || []).map((x) => TYPES[x] || x).join(", "), c.federation, c.nom && c.lieu ? c.lieu : ""].filter(Boolean).join(" · "))}</span>
        <span class="co-chip">◎ ${esc(coTir(c, r))}</span>${d?.commentaire ? `<span class="co-com">💬 ${esc(d.commentaire)}</span>` : ""}</div>
      <div class="co-pied"><span class="co-etat ${k}">${l}</span>${coRepondre(c)}</div></article>`;
  }
  function coLigne(c, ins) {
    const r = ins ? c.resultat || {} : {}, [k, l] = coEtat(c, ins), d = decOf(c.id);
    return `<div class="row"><span class="date"><span class="d">${coDate(c)}</span><span class="mo">${dObj(c.date).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}</span></span>
      <span class="main"><span class="t">${esc(c.nom || c.lieu || "Concours")}</span><span class="m">${esc([coJour(c), coTir(c, r), c.federation].filter(Boolean).join(" · "))}${d?.commentaire ? ` · 💬 ${esc(d.commentaire)}` : ""}</span></span>
      <span class="co-etat ${k}">${l}</span></div>${coRepondre(c) ? `<div class="bar" style="margin:-4px 0 6px 66px">${coRepondre(c)}</div>` : ""}`;
  }
  // V.1.10.112 : comparer deux moments (saison passée, début de cette saison…) à distance et blason égaux
  const coNb = (v) => (v == null ? "–" : String(v).replace(".", ","));
  const CO_PTS = [["moyP", "Moyenne de la saison passée"], ["finP", "Fin de la saison passée"], ["debC", "Début de cette saison"], ["moyC", "Moyenne de cette saison"], ["dern", "Mon dernier concours"], ["rec", "Mon record"]];
  function coPoint(k, l, zC) {
    const sc = (c) => Number(c.resultat.score), P = l.filter((c) => saisonOf(c.date) === zC - 1), C = l.filter((c) => saisonOf(c.date) === zC);
    const moy = (x) => (x.length ? Math.round((x.reduce((a, c) => a + sc(c), 0) / x.length) * 10) / 10 : null);
    const v = { moyP: () => [moy(P), P.length ? `${P.length} concours` : ""], finP: () => (P.length ? [sc(P[P.length - 1]), fmtLong(P[P.length - 1].date)] : [null, ""]),
      debC: () => (C.length ? [sc(C[0]), fmtLong(C[0].date)] : [null, ""]), moyC: () => [moy(C), C.length ? `${C.length} concours` : ""],
      dern: () => (l.length ? [sc(l[l.length - 1]), fmtLong(l[l.length - 1].date)] : [null, ""]), rec: () => (l.length ? ((b) => [sc(b), fmtLong(b.date)])(l.reduce((m, c) => (sc(c) > sc(m) ? c : m), l[0])) : [null, ""]) }[k];
    return v ? v() : [null, ""];
  }
  function coComparer(l, zC) {
    if (!l.length) return "";
    const A = CO_PTS.some(([k]) => k === St.coCmpA) ? St.coCmpA : "moyP", B = CO_PTS.some(([k]) => k === St.coCmpB) ? St.coCmpB : "debC";
    const [va, la] = coPoint(A, l, zC), [vb, lb] = coPoint(B, l, zC), d = va != null && vb != null ? Math.round((vb - va) * 10) / 10 : null;
    const opt = (cur) => CO_PTS.map(([k, t]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${t}</option>`).join("");
    return `<div class="co-cmp"><b class="co-cmp-t">Comparer</b>
      <div class="co-cmp-g"><label class="f">De<select data-cocmp="A">${opt(A)}</select></label><label class="f">À<select data-cocmp="B">${opt(B)}</select></label></div>
      <div class="co-cmp-r"><div><b>${coNb(va)}</b><span>${esc(la || "pas de concours")}</span></div><span class="co-cmp-fl" aria-hidden="true">→</span><div><b>${coNb(vb)}</b><span>${esc(lb || "pas de concours")}</span></div>
        <div class="co-d ${d == null ? "" : d > 0 ? "up" : d < 0 ? "down" : ""}"><b>${d == null ? "–" : (d > 0 ? "+" : "") + coNb(d)}</b><span>${d == null ? "rien à comparer" : d > 0 ? "points gagnés" : d < 0 ? "points perdus" : "pareil"}</span></div></div></div>`;
  }
  // V.1.10.112 : le détail d'un concours passé — mon résultat, comparaisons, classement général (PDF officiel)
  function coDetail(c) {
    const r = c.resultat || {}, el = $("#sheet"), sc = num(r.score), lab = (x) => [x.distance ? `${x.distance} m` : "", x.blason].filter(Boolean).join(" · ") || "Sans distance";
    const line = (l, v) => (v != null && v !== "" ? `<div class="eq-l"><span>${l}</span><b>${esc(v)}</b></div>` : "");
    const meme = St.data.concours.filter((x) => x.id !== c.id && num(x.resultat?.score) != null && (x.dateFin || x.date) < today() && lab(x.resultat) === lab(r)).sort((p, q) => p.date.localeCompare(q.date));
    const avant = meme.filter((x) => x.date < c.date), zC = saisonOf(c.date), P = meme.filter((x) => saisonOf(x.date) === zC - 1);
    const moy = (l) => (l.length ? Math.round((l.reduce((a, x) => a + Number(x.resultat.score), 0) / l.length) * 10) / 10 : null);
    const debut = St.data.concours.filter((x) => num(x.resultat?.score) != null && lab(x.resultat) === lab(r) && saisonOf(x.date) === zC).sort((p, q) => p.date.localeCompare(q.date))[0];
    const recAv = avant.length ? Math.max(...avant.map((x) => Number(x.resultat.score))) : null;
    const cmp = sc == null ? [] : [["Concours précédent", avant.length ? Number(avant[avant.length - 1].resultat.score) : null, avant.length ? fmtLong(avant[avant.length - 1].date) : ""],
      ["Mon record avant ce concours", recAv, ""], [`Moyenne de la saison passée (${zC - 2}-${zC - 1})`, moy(P), P.length ? `${P.length} concours` : ""],
      ...(debut && debut.id !== c.id ? [["Début de la saison", Number(debut.resultat.score), fmtLong(debut.date)]] : [])].filter(([, v]) => v != null);
    const ser = Array.isArray(r.series) ? r.series.filter((x) => num(x) != null) : [];
    el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet ar-root-sheet" role="dialog" aria-label="Détail du concours"><h3>${esc(c.nom || c.lieu || "Concours")}</h3>
      <span class="tirline" style="margin:0">${esc([fmtLong(c.date) + (c.dateFin && c.dateFin !== c.date ? " au " + fmtLong(c.dateFin) : ""), c.nom && c.lieu ? c.lieu : "", (c.types || []).map((x) => TYPES[x] || x).join(", "), c.federation].filter(Boolean).join(" · "))}</span>
      <div class="co-res-big"><div><b>${sc != null ? esc(r.score) : "–"}</b><span>points</span></div>${r.place ? `<div><b>${esc(r.place)}${num(r.participants) != null ? `<small> / ${esc(r.participants)}</small>` : ""}</b><span>place</span></div>` : ""}</div>
      <div class="card" style="gap:4px">${line("Distance · blason", lab(r) === "Sans distance" ? "" : lab(r))}${line("Catégorie", r.categorie || r.cat)}${line("Arme", r.arc)}
        ${ser.length ? line("Séries", ser.map((x, i) => `${i + 1}${i ? "e" : "re"} : ${x}`).join(" · ")) : ""}${line("Nombre de 10", num(r.n10))}${line("Nombre de 9", num(r.n9))}${line("× 6", num(r.n6))}${line("× 5", num(r.n5))}${line("Piquet", r.piquet)}${line("Remarque", r.remarque)}
        ${sc == null ? `<p class="tirline" style="margin:0">Ton score n'est pas encore enregistré.</p>` : ""}</div>
      ${cmp.length ? `<h4 class="co-h4">Par rapport à…</h4><div class="list">${cmp.map(([t, v, sub]) => { const d = Math.round((sc - v) * 10) / 10;
        return `<div class="row co-cmpl"><span class="main"><span class="t">${esc(t)}</span><span class="m">${coNb(v)} pts${sub ? " · " + esc(sub) : ""}</span></span><span class="co-d ${d > 0 ? "up" : d < 0 ? "down" : ""}"><b>${d > 0 ? "+" : ""}${coNb(d)}</b></span></div>`; }).join("")}</div>` : ""}
      ${(c.classements || []).length ? `<h4 class="co-h4">Classement général</h4>${c.classements.map((k, i) => `<div class="bar" style="gap:6px;flex-wrap:wrap">${c.classements.length > 1 ? `<b>${esc(k.nom || "Classement " + (i + 1))}</b>` : ""}${window.CarnetPdf ? `<button type="button" class="btn" data-copdf="${i}">📄 Afficher ici</button>` : ""}<a class="btn" href="${BLOB}${esc(k.assetId)}" target="_blank" rel="noopener">Ouvrir le PDF</a></div><div class="co-pdf" id="co-pdf-${i}"></div>`).join("")}`
        : `<p class="tirline">Le classement général apparaîtra ici quand ton entraîneur l'aura ajouté au concours.</p>`}
      <div class="acts"><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    el.querySelectorAll("[data-copdf]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.copdf, box = $("#co-pdf-" + i); b.remove(); window.CarnetPdf(box, BLOB + c.classements[i].assetId); }));
  }
  function coHistorique(past) {
    if (!past.length) return `<p class="notice">Tes concours passés et tes scores apparaîtront ici.</p>`;
    const row = (c) => { const r = c.resultat || {}; return `<button type="button" class="row co-ouv" data-coouv="${esc(c.id)}" aria-label="Voir le détail de ${esc(c.nom || c.lieu || "ce concours")}"><span class="date"><span class="d">${dObj(c.date).getDate()}</span><span class="mo">${dObj(c.date).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}</span></span>
      <span class="main"><span class="t">${esc(c.nom || c.lieu || "Concours")}</span><span class="m">${[(c.types || []).map((x) => TYPES[x] || x).join(", "), c.federation, r.distance ? r.distance + " m" : "", r.blason, r.place ? "place " + r.place : "", num(r.n6) != null ? r.n6 + " × 6" : "", num(r.n5) != null ? r.n5 + " × 5" : "", r.piquet ? "piquet " + r.piquet : ""].filter(Boolean).map(esc).join(" · ")}</span></span>
      <span class="count">${num(r.score) != null ? `${esc(r.score)}<small> pts</small>` : "<small>pas de score</small>"}</span><span class="co-chev" aria-hidden="true">›</span></button>
      ${scLigne(c, r)}`; }; // V.1.10.113 : le classement PDF est dans le détail du concours
    let h = "";
    // courbe des scores, comme sur la fiche archer de l'entraîneur (une courbe par distance · blason)
    const faits = past.filter((c) => num(c.resultat?.score) != null).reverse();
    const label = (r) => [r.distance ? `${r.distance} m` : "", r.blason].filter(Boolean).join(" · ") || "Sans distance";
    // V.1.10.112 : période au choix (cette saison, la saison passée, depuis l'arrivée sur l'appli) et comparaison entre deux moments
    if (faits.length >= 1 && window.CarnetLineChart) {
      const combos = [...new Set(faits.map((c) => label(c.resultat)))].sort((p, q) => faits.filter((c) => label(c.resultat) === q).length - faits.filter((c) => label(c.resultat) === p).length);
      const cur = combos.includes(St.combo) ? St.combo : combos[0], tous = faits.filter((c) => label(c.resultat) === cur);
      const zC = saisonOf(today()), per = ["saison", "passee", "tout"].includes(St.coPer) ? St.coPer : "tout";
      const sel = tous.filter((c) => per === "tout" || saisonOf(c.date) === (per === "saison" ? zC : zC - 1));
      const nm = (c) => c.nom || c.lieu || "Concours", sc = (c) => Number(c.resultat.score);
      const best = sel.length ? sel.reduce((m, c) => (sc(c) > sc(m) ? c : m), sel[0]) : null;
      const moy = (l) => (l.length ? Math.round((l.reduce((x, c) => x + sc(c), 0) / l.length) * 10) / 10 : null);
      h += `<h2 class="sec">Mon évolution en concours</h2><div class="card">${combos.length > 1 ? `<div class="chips">${combos.map((k) => `<button class="chip" data-arcombo="${esc(k)}" aria-pressed="${k === cur}">${esc(k)}</button>`).join("")}</div>` : `<b>${esc(cur)}</b>`}
        <div class="chips">${[["saison", `Cette saison (${zC - 1}-${zC})`], ["passee", `Saison passée (${zC - 2}-${zC - 1})`], ["tout", "Depuis mon arrivée"]].map(([k, l]) => `<button class="chip" data-coper="${k}" aria-pressed="${per === k}">${l}</button>`).join("")}</div>
        ${sel.length ? `<div class="stat"><div><b>${esc(sel[sel.length - 1].resultat.score)}</b><span>dernier score</span></div><div><b>${esc(best.resultat.score)}</b><span>record (${esc(nm(best))})</span></div><div><b>${coNb(moy(sel))}</b><span>moyenne</span></div><div><b>${sel.length}</b><span>concours</span></div></div>
        ${sel.length >= 2 ? window.CarnetLineChart(sel.map((c) => ({ date: c.date, label: dObj(c.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }), y: sc(c), tip: `${nm(c)}, ${fmtLong(c.date)} : ${c.resultat.score} pts${c.resultat.place ? " · " + c.resultat.place : ""}` }))) : `<p class="notice">La courbe apparaîtra dès le 2e concours sur cette période.</p>`}`
        : `<p class="notice">Pas de concours à ${esc(cur)} sur cette période.</p>`}
        ${coComparer(tous, zC)}</div>`;
    }
    const seasons = [...new Set(past.map((c) => saisonOf(c.date)))];
    seasons.forEach((z) => { h += `<div class="sz-head"><b>Saison ${z - 1}-${z}</b><span>${past.filter((c) => saisonOf(c.date) === z && num(c.resultat?.score) != null).length} concours</span></div><div class="list">${past.filter((c) => saisonOf(c.date) === z).map(row).join("")}</div>`; });
    return h;
  }
  // V.1.10.97 (script 43) : l'archer dit s'il est inscrit ou désinscrit, avec un commentaire lu par l'entraîneur
  function decOf(cid) { return (St.data?.declarations || []).find((x) => x.concoursId === cid); }
  function decLigne(c, inscrit) {
    if (!API.declarer || PREVIEW || TESTW || !St.data?.declarations || (c.dateFin || c.date) < today()) return "";
    const d = decOf(c.id), st = d?.statut || "";
    const txt = st === "inscrit" ? (inscrit ? "✅ Tu as confirmé ton inscription" : "✅ Tu as dit à ton entraîneur que tu es inscrit")
      : st === "desinscrit" ? "❌ Tu as dit à ton entraîneur que tu t'es désinscrit" : inscrit ? "Ton entraîneur t'a inscrit" : "";
    return `<div class="bar" style="margin:-4px 0 6px 66px;gap:6px;flex-wrap:wrap">${txt ? `<span class="tirline" style="margin:0">${txt}</span>` : ""}
      ${d?.commentaire ? `<span class="tirline" style="margin:0;flex-basis:100%">💬 ${esc(d.commentaire)}</span>` : ""}
      <button class="btn${d ? " ghost" : ""}" data-act="dec-ouvrir" data-id="${esc(c.id)}">${d ? "Modifier ma réponse" : "Ma réponse"}</button></div>`;
  }
  function decSaisir(cid) {
    const c = [...(St.data?.concours || []), ...(St.data?.calendrier || [])].find((x) => x.id === cid); if (!c) return;
    const inscrit = (St.data?.concours || []).some((x) => x.id === cid), d = decOf(cid) || {}, el = $("#sheet");
    const opt = (v, l) => `<label><input type="radio" name="statut" value="${v}" ${(d.statut || "") === v ? "checked" : ""}> ${l}</label>`;
    el.innerHTML = `<div class="sheet-bg"><form class="sheet" id="dec-f" role="dialog" aria-label="Ma réponse"><h3>${esc(c.nom || c.lieu || "Concours")} · ${esc(fmtLong(c.date))}</h3>
      <span class="tirline">${inscrit ? "Ton entraîneur t'a inscrit à ce concours." : "Ton entraîneur ne t'a pas encore inscrit à ce concours."} Ta réponse et ton commentaire lui sont envoyés.</span>
      <div class="f">Ma réponse<div class="radio">${opt("inscrit", inscrit ? "Je confirme, j'y vais" : "Je suis inscrit")}${opt("desinscrit", "Je me suis désinscrit")}${opt("", "Pas de réponse")}</div></div>
      <label class="f">Commentaire pour ton entraîneur (facultatif)<textarea name="commentaire" maxlength="500" rows="3" placeholder="ex. inscrit en arc nu, je fais le départ du matin">${esc(d.commentaire || "")}</textarea></label>
      <div class="acts"><button type="button" class="btn" id="dec-x">Annuler</button><button class="btn primary">Envoyer</button></div></form></div>`;
    const f = $("#dec-f");
    $("#dec-x").addEventListener("click", () => { el.innerHTML = ""; });
    f.addEventListener("submit", async (ev) => { ev.preventDefault();
      const statut = (f.querySelector("[name=statut]:checked") || {}).value || "", com = f.commentaire.value.trim(), b = f.querySelector(".primary"); b.disabled = true;
      try { await API.declarer(who(), cid, statut, com);
        St.data.declarations = (St.data.declarations || []).filter((x) => x.concoursId !== cid);
        if (statut || com) St.data.declarations.push({ concoursId: cid, statut, commentaire: com, at: Date.now() });
        el.innerHTML = ""; toast(statut || com ? "Réponse envoyée à ton entraîneur" : "Réponse retirée"); render(); }
      catch (e) { b.disabled = false; const m = String(e?.message || ""); toast(/passe/.test(m) ? "Ce concours est terminé" : /fetch|network|Failed/i.test(m) ? "Pas de connexion : réessaie plus tard" : "Impossible d'envoyer : " + m); }
    });
  }
  // V.1.10.80 : l'archer entre son score de concours, l'entraîneur le valide (script 35)
  function scLigne(c, r) {
    if (!API.proposerScore || PREVIEW || TESTW || num(r.score) != null || c.date > today()) return "";
    const p = (St.scores || []).find((x) => x.concours_id === c.id);
    if (p?.statut === "attente") return `<div class="bar" style="margin:-4px 0 4px 66px;gap:6px;flex-wrap:wrap"><span class="tirline" style="margin:0">✍ Score envoyé : <b>${p.score} pts</b>, en attente de validation par ton entraîneur</span><button class="btn ghost" data-act="sc-saisir" data-id="${esc(c.id)}">Modifier</button></div>`;
    return `<div class="bar" style="margin:-4px 0 4px 66px;gap:6px;flex-wrap:wrap">${p?.statut === "refuse" ? `<span class="tirline" style="margin:0">Ton entraîneur n'a pas retenu le score envoyé (${p.score} pts) : vérifie-le et renvoie-le.</span>` : ""}<button class="btn" data-act="sc-saisir" data-id="${esc(c.id)}">✍ J'entre mon score</button></div>`;
  }
  function scSaisir(c) {
    const el = $("#sheet"), p = (St.scores || []).find((x) => x.concours_id === c.id) || {}, se = p.series || [];
    el.innerHTML = `<div class="sheet-bg"><form class="sheet" id="sc-f" role="dialog" aria-label="Mon score"><h3>Mon score · ${esc(c.nom || c.lieu || "Concours")}</h3>
      <span class="tirline">Ton entraîneur vérifie ton score avant de l'enregistrer.</span>
      <div class="grid2"><label class="f">1re distance / 1er tir<input type="number" name="s1" min="0" max="1500" inputmode="numeric" value="${esc(se[0] ?? "")}"></label><label class="f">2e distance / 2e tir<input type="number" name="s2" min="0" max="1500" inputmode="numeric" value="${esc(se[1] ?? "")}"></label></div>
      <label class="f">Score total<input type="number" name="total" min="0" max="3000" inputmode="numeric" value="${esc(p.score ?? "")}" placeholder="calculé si tu remplis les deux tirs"></label>
      <div class="grid2"><label class="f">Ta place (facultatif)<input type="number" name="place" min="1" inputmode="numeric" value="${esc(p.place ?? "")}"></label><label class="f">Sur combien d'archers (facultatif)<input type="number" name="participants" min="1" inputmode="numeric" value="${esc(p.participants ?? "")}"></label></div>
      <label class="f">Un mot pour ton entraîneur (facultatif)<input type="text" name="remarque" maxlength="300" value="${esc(p.remarque || "")}"></label>
      <div class="acts"><button type="button" class="btn" id="sc-x">Annuler</button><button class="btn primary">Envoyer</button></div></form></div>`;
    const f = $("#sc-f"), tot = f.total, maj = () => { const a = f.s1.value, b = f.s2.value; if (a !== "" && b !== "") tot.value = Number(a) + Number(b); };
    f.s1.addEventListener("input", maj); f.s2.addEventListener("input", maj);
    $("#sc-x").addEventListener("click", () => { el.innerHTML = ""; });
    f.addEventListener("submit", async (ev) => { ev.preventDefault();
      const series = [f.s1.value, f.s2.value].filter((v) => v !== "").map(Number), total = series.length === 2 ? series[0] + series[1] : Number(tot.value);
      if (tot.value === "" && series.length < 2) { toast("Indique ton score total (ou tes deux tirs)"); return; }
      if (series.length === 1) { toast("Remplis les deux tirs, ou seulement le total"); return; }
      const b = f.querySelector(".primary"); b.disabled = true;
      try { await API.proposerScore(who(), c.id, { score: total, series: series.length === 2 ? series : [], place: f.place.value, participants: f.participants.value, remarque: f.remarque.value.trim() });
        el.innerHTML = ""; toast("Score envoyé à ton entraîneur ✍"); St.scores = await API.mesScores(who()).catch(() => St.scores); render(); }
      catch (e) { b.disabled = false; const m = String(e?.message || ""); toast(/deja/.test(m) ? "Ton entraîneur a déjà mis ton score" : /pas encore/.test(m) ? "Le concours n'a pas encore eu lieu" : /fetch|network|Failed/i.test(m) ? "Pas de connexion : réessaie plus tard" : "Impossible pour l'instant, réessaie"); }
    });
  }
  // ---------- Paramètres de l'archer ----------
  function vParams() {
    const P = prefs(), a = St.data.archer, chronos = [...(window.CarnetChronoNoms ? window.CarnetChronoNoms() : []), ...chronoStore.list().map((c) => c.nom)], cur = chronoStore.last();
    const nbs = [[1, "1"], [2, "2"], [3, "3 (par défaut)"], [4, "4"], [5, "5"], [6, "6"], [8, "8"], [0, "Tous (6 semaines)"]];
    return `<div class="ar-params">
      ${nzParamsCard()}
      <section class="card"><h3 class="hub-h">Mon avatar</h3>
        <div class="av-prev">${window.CarnetAvatar ? window.CarnetAvatar.svg(a, 72) : ""}<div style="display:grid;gap:6px"><b>${esc(name(a))}</b>${window.CarnetBadges ? window.CarnetBadges.html(a) : ""}<button class="btn" data-act="avatar">Changer d'avatar</button></div></div>
        <span class="tirline">Un dessin à choisir, ou tes initiales. Ton entraîneur le voit sur ses listes.${PART() && AVT("perso") ? " 🥇 Partenaire : 12 dessins et 6 fonds rien que pour les badges (bronze, argent, or), le chromographe pour la couleur de ton choix, et ton propre badge." : CONTRIB() && AVT("perso") ? " 🥈 Contributeur : 8 dessins et 4 fonds (bronze et argent), et le chromographe pour la couleur de ton choix." : TEST() ? " 🥉 Testeur : 4 dessins et 2 fonds bronze rien que pour les badges." : ""}</span>
        ${PART() && AVT("perso") && !PREVIEW && API.badgePerso ? `<div class="bar" style="align-items:center;flex-wrap:wrap;gap:8px;margin-top:6px"><button class="btn" data-act="badge-perso">📷 Proposer mon badge</button><input type="file" id="badge-perso-f" accept="image/png,image/jpeg,image/webp" hidden>
          <span class="tirline" style="margin:0;flex:1;min-width:160px">${bpEtat() === "attente" ? "⏳ Badge envoyé : en attente de l'accord de ton entraîneur." : bpEtat() === "refuse" ? "Ton dernier badge n'a pas été retenu : tu peux en proposer un autre." : a.espace?.badgeImg ? "✓ Ton badge est validé : choisis-le dans « Changer d'avatar ». Tu peux en proposer un autre." : "Ton logo ou ton dessin : il s'affiche après l'accord de ton entraîneur."}</span></div>` : ""}</section>
      ${AVT("perso") && !PREVIEW ? `<section class="card"><h3 class="hub-h">${PART() ? "🥇 Thème partenaire" : "🥈 Thème contributeur"}</h3>
        <label class="f">Couleurs de l'appli<select data-pref="themeAr">${THEMES_AR().map(([v, l]) => `<option value="${v}" ${(P.themeAr || "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <span class="tirline">${PART() ? "Réservé aux archers partenaires" : "Réservé aux contributeurs et aux partenaires"}. Pendant un thème de fête du club, c'est la fête qui s'affiche.</span></section>` : ""}
      ${St.rgpd ? `<section class="card"><h3 class="hub-h">🔒 Mes données</h3>
        <span class="tirline" style="margin:0">${St.rgpd.accord ? `Accord donné le ${esc(new Date(St.rgpd.accord + "T12:00:00").toLocaleDateString("fr-FR"))}.` : "Tu n'as pas encore donné ton accord."}</span>
        <details><summary>Ce que deviennent tes informations</summary>${RGPD_TXT}</details>
        <div class="bar" style="flex-wrap:wrap">${St.rgpd.accord ? "" : `<button class="btn primary" data-act="rgpd-accord">Donner mon accord</button>`}${St.rgpd.accord && manque().length ? `<button class="btn" data-act="rgpd-accord">Compléter ma fiche</button>` : ""}${St.rgpd.demande ? `<span class="tag">Demande de suppression envoyée</span>` : `<button class="btn ghost" data-act="rgpd-sup">Demander la suppression de mes données</button>`}</div></section>` : ""}
      ${St.tels ? `<section class="card"><h3 class="hub-h">📞 Mes numéros</h3>
        <label class="f">Mon téléphone<input type="tel" id="ar-tel" inputmode="tel" maxlength="25" autocomplete="tel" value="${esc(St.tels.tel)}" placeholder="06 12 34 56 78"></label>
        <label class="f">Téléphone de mes parents (si tu es mineur)<input type="tel" id="ar-tel2" inputmode="tel" maxlength="25" value="${esc(St.tels.tel2)}" placeholder="06 12 34 56 78"></label>
        <div class="bar"><span class="tirline" style="flex:1;margin:0">Seul ton entraîneur les voit : pour te prévenir par SMS ou WhatsApp en cas de besoin.</span><button class="btn primary" data-act="tels-save">Enregistrer</button></div></section>` : ""}
      ${TC() && API.demander ? (() => {
        const esp = a.espace || {}, dm = esp.demandes || {};
        const ligne = ([k, l, d]) => `<div class="bar" style="align-items:flex-start"><div style="min-width:0;flex:1"><b>${l}</b><span class="tirline" style="display:block">${d}</span></div>
          ${esp[k] === true ? `<span class="tag ar-app">Ouvert</span>` : dm[k]?.statut === "attente" ? `<span class="tag">Demande envoyée</span>` : `<button class="btn" data-demande="${k}">${dm[k]?.statut === "refusee" ? "Redemander" : "Demander l'accès"}</button>`}</div>
          ${dm[k]?.statut === "refusee" && esp[k] !== true ? `<span class="tirline">Ton entraîneur n'a pas ouvert cette discipline pour l'instant.</span>` : ""}`;
        return `<section class="card"><h3 class="hub-h">Mes disciplines</h3>${[["campagne", "⛰ Parcours campagne", "Noter tes parcours cible par cible, avec ta feuille de marque."], ["run", "🏃 Run-archery", "Chrono de ton run et tes tirs à l'arrivée."], ...(window.CarnetFlechettes?.badge(a) ? [["flechettes", "🎯 Fléchettes (test)", "Pose tes fléchettes sur la cible : entraînement, 501, 301 ou Cricket, avec ton groupement."]] : [])].map(ligne).join("")}
          <span class="tirline">Ton entraîneur ouvre ces disciplines. Tu peux lui en demander l'accès ici.</span></section>`;
      })() : ""}
      ${TEST() && AVT("points") && St.points && window.CarnetPoints ? `<section class="card"><h3 class="hub-h">📋 Mes points à vérifier avant de tirer</h3>
        ${window.CarnetPoints.total(St.points.coach) ? window.CarnetPoints.html({ coach: St.points.coach }, {}, true, "Les points de ton entraîneur") : ""}
        <span class="tirline" style="margin:0">Les tiens : un bloc général, et si tu veux un bloc par discipline ou par distance (un point par ligne).</span>
        <div id="ar-pts-box">${window.CarnetPoints.editeur(St.points.archer)}</div>
        <div class="bar"><span class="tirline" style="flex:1;margin:0">Ils s'affichent tout seuls au début de chaque tir, rangés par bloc : ceux du tir en premier.</span><button class="btn primary" data-act="pts-save">Enregistrer</button></div></section>` : ""}
      <section class="card"><h3 class="hub-h">Accueil</h3>
        <label class="f">Entraînements proposés affichés<select data-pref="nbEnt">${nbs.map(([v, l]) => `<option value="${v}" ${Number(P.nbEnt ?? 3) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <span class="tirline">Les suivants restent accessibles avec « Voir les autres ».</span></section>
      ${!M().has("chrono") ? "" : `<section class="card"><h3 class="hub-h">Chrono</h3>
        <label class="f">Réglage utilisé à l'ouverture<select data-pref-chrono>${chronos.map((n) => `<option ${n === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
        <div class="bar"><button class="btn" data-act="chrono">⏱ Ouvrir le chrono</button><span class="tirline">Dans le chrono, « Réglages » crée tes propres réglages (temps de tir, volées, pause…).</span></div></section>`}
      ${!TC() ? "" : `<section class="card"><h3 class="hub-h">Tir compté</h3>
        <div class="grid2"><label class="f">Distance par défaut (m)<input type="number" inputmode="numeric" min="0" data-pref="tcDistance" value="${esc(P.tcDistance || "")}" placeholder="la dernière utilisée"></label>
          <label class="f">Blason par défaut<select data-pref="tcBlason"><option value="">Le dernier utilisé</option>${window.CarnetBlasonOpts ? window.CarnetBlasonOpts(P.tcBlason || "") : ""}</select></label></div>
        <span class="tirline">Utilisés quand tu lances « 🎯 Nouveau tir compté ».</span></section>`}
      <section class="card"><h3 class="hub-h">✉️ Contacter le support</h3>
        <div class="bar" style="align-items:center;flex-wrap:wrap;gap:8px"><span class="tirline" style="flex:1;min-width:160px;margin:0">Un problème avec l'appli ? Signale-le : ton message part par e-mail.</span><button class="btn" data-act="support">🐞 Signaler un problème</button></div></section>
      ${PREVIEW ? "" : `<section class="card"><h3 class="hub-h">Mon compte</h3>
        <div class="bar"><button class="btn" data-act="add-code">Ajouter un autre archer (frère, sœur…)</button>${API.versCoach && !PREVIEW && !TESTW ? `<button class="btn" id="ar-coach">↩ Mode entraîneur</button>` : ""}${TESTW ? "" : `<button class="btn danger" id="ar-out">Se déconnecter</button>`}</div></section>`}
      <span class="tirline">Ces préférences sont gardées sur cet appareil.</span>
      ${(() => { const a = window.CARNET_AUTEUR; return a?.logo ? `<div class="auteur"><span>${esc(a.titre || "Réalisé par")}</span><img src="${a.logo}" alt="${esc(a.alt || "")}" width="72" height="72" loading="lazy"></div>` : ""; })()}
      ${window.CARNET_VERSION ? `<p class="ar-ver">Appli ${esc("V." + window.CARNET_VERSION.v)}${PREVIEW && window.CARNET_VERSION.test && window.CARNET_VERSION.site !== window.CARNET_VERSION.v ? ` (test · les archers ont la ${esc("V." + window.CARNET_VERSION.site)})` : ""}</p>` : ""}</div>`;
  }
  // ---------- Documents : partagés avec le club + fiches d'exercices de l'archer ----------
  // Vidéos YouTube partagées par l'entraîneur : lues ici, dans une fenêtre
  function ouvrirVideo(id, titre) {
    const el = $("#sheet"); el.innerHTML = `<div class="sheet-bg" data-close><div class="sheet" role="dialog" aria-label="${esc(titre)}"><h3>${esc(titre)}</h3>
      <div class="yt-box"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}?rel=0&playsinline=1" title="${esc(titre)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <div class="acts"><a class="btn" href="https://youtu.be/${esc(id)}" target="_blank" rel="noopener">Ouvrir dans YouTube</a><button type="button" class="btn primary" data-close>Fermer</button></div></div></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (e) => { if (e.target === b) el.innerHTML = ""; }));
  }
  if (!window.__arYt) { window.__arYt = true; document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-yt]"); if (!b) return; e.preventDefault(); e.stopPropagation(); ouvrirVideo(b.dataset.yt, b.dataset.ytT || "Vidéo"); }, true); }
  const docBtn = (d) => (d.video ? `<button type="button" class="btn" data-yt="${esc(d.video)}" data-yt-t="${esc(d.titre || "Vidéo")}">▶ Regarder</button>` : `<a class="btn" href="${BLOB}${esc(d.assetId)}" target="_blank" rel="noopener">Ouvrir</a>`);
  const docThumb = (d) => (d.video ? "▶" : (d.contentType || "").startsWith("image/") ? "IMG" : "PDF");
  // V.1.10.154 (script 55) : document lu = archivé par l'archer ; s'il est mis à jour, il revient dans la liste (version différente)
  const docVer = (d) => String(d.assetId || d.video || ""), docArch = (d) => { const l = St.data.docsArchives; return !!l && d.id in l && l[d.id] === docVer(d); };
  async function docArchiver(id, on) {
    const d = (St.data.documents || []).find((x) => x.id === id); if (!d || !API.docArchiver) return;
    try { const l = await API.docArchiver(who(), id, docVer(d), on); St.data.docsArchives = l && typeof l === "object" ? l : { ...St.data.docsArchives }; toast(on ? "Document archivé" : "Document remis dans la liste"); render(); } catch (e) { toast("Impossible : " + e.message); }
  }
  function vDocs() {
    const tous = (St.data.documents || []).slice().sort((a, b) => (b.partageLe || 0) - (a.partageLe || 0)), peut = !!(API.docArchiver && St.data.docsArchives) && !PREVIEW;
    const docs = tous.filter((d) => !docArch(d)), arch = tous.filter(docArch);
    const ligne = (d, a) => `<div class="row"${peut ? ` style="flex-wrap:wrap"` : ""}><span class="thumb">${docThumb(d)}</span><span class="main"${peut ? ` style="flex:1 1 55%"` : ""}><span class="t">${esc(d.titre || d.nomFichier)}</span>${d.description ? `<span class="m">${esc(d.description.slice(0, 140))}</span>` : ""}</span>
      ${peut ? `<span class="bar" style="flex:1 1 100%;justify-content:flex-end;gap:8px"><button type="button" class="btn ghost" data-doc-arch="${esc(d.id)}|${a ? "0" : "1"}">${a ? "Remettre" : "Archiver ✓"}</button>${docBtn(d)}</span>` : docBtn(d)}</div>`;
    let h = `<h2 class="sec">Documents partagés par ton entraîneur</h2>`;
    h += docs.length ? `<div class="list">${docs.map((d) => ligne(d, false)).join("")}</div>` : `<p class="notice">${arch.length ? "Tu as tout lu ✓" : "Aucun document partagé pour l'instant (calendrier des concours, règlement…)."}</p>`;
    if (arch.length) h += `<details class="ar-docs-arch" ${St.docsArchOpen ? "open" : ""}><summary class="tirline">Documents archivés (${arch.length})</summary><div class="list" style="margin-top:8px">${arch.map((d) => ligne(d, true)).join("")}</div></details>`;
    return h + `<h2 class="sec">Mes exercices</h2>` + vExos();
  }
  // Animations : résultats (si l'entraîneur les ouvre) et saisie par le chef d'équipe, essai par essai.
  // Les points des zones ne sont jamais envoyés à l'archer : le chef compte seulement les flèches.
  const anMed = (n) => (n === 1 ? "🥇" : n === 2 ? "🥈" : n === 3 ? "🥉" : n);
  const anRang = (list, f) => { const r = list.slice().sort((x, y) => f(y) - f(x)); let k = 0; r.forEach((p, i) => { if (i === 0 || f(p) !== f(r[i - 1])) k = i + 1; p.rang = k; }); return r; };
  const anHeure = (ms) => (ms ? new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");
  // Onglet autorisé par l'entraîneur (module « animations ») ; le chef d'équipe l'a d'office, pour son équipe seulement
  function anVisibles(m) {
    const ok = m.has("animations");
    return (St.data?.animations || []).filter((a) => a.monEquipe?.chef || a.partage || (ok && a.monEquipe)); // V.1.10.125 (script 47) : résultats visibles par chaque participant
  }
  function vAnimations() {
    const list = anVisibles(M());
    if (!list.length) return `<p class="notice">Aucune animation pour l'instant.</p>`;
    return list.map((a) => {
      const jeux = a.jeux || [], P = (a.participants || []).map((p) => { const sc = p.scores || {}; return { ...p, sc, total: jeux.reduce((t, j) => t + (Number(sc[j.id]) || 0), 0), joue: jeux.some((j) => sc[j.id] != null) }; });
      const moi = P.find((p) => p.moi), joues = P.filter((p) => p.joue), me = who().archer_id || St.data.archer?.id, mon = a.monEquipe;
      let h = `<h2 class="sec">${esc(a.nom || "Animation")}</h2><p class="m" style="margin:0 0 8px">${esc([a.date ? fmtLong(a.date) : "", a.lieu].filter(Boolean).join(" · "))}</p>`;
      const vType = (t) => (/^image\//.test(t || "") ? "img" : "pdf");
      const regle = (txt, asset, type) => `${(txt || "").split(/\n+/).filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join("")}${asset ? `${window.CarnetVisuelHtml ? window.CarnetVisuelHtml(BLOB + asset, vType(type), "Règle") : ""}<div><a class="btn" href="${BLOB}${esc(asset)}" target="_blank" rel="noopener">🔍 Ouvrir en grand</a></div>` : ""}`;
      const avecRegle = jeux.filter((j) => j.regle || j.regleAsset);
      if (a.regles || a.reglesAsset || avecRegle.length) h += `<details class="an-reg"><summary>Les règles</summary>${a.regles || a.reglesAsset ? `<h4>Règles générales</h4>${regle(a.regles, a.reglesAsset, a.reglesType)}` : ""}${avecRegle.map((j) => `<h4>${esc(j.nom)}</h4>${regle(j.regle, j.regleAsset, j.regleType)}`).join("")}</details>`;
      if (mon) {
        const jid = (St.anJeu || {})[a.id] && jeux.some((j) => j.id === St.anJeu[a.id]) ? St.anJeu[a.id] : jeux[0]?.id, L = mon.essais?.[jid] || [];
        const mb = (a.participants || []).filter((p) => mon.membres.includes(p.id)).sort((x, y) => (x.nom || "").localeCompare(y.nom || "", "fr"));
        const jeu = jeux.find((x) => x.id === jid), chef = mon.chef !== false, edit = (es) => chef && a.saisie && !es.retenu;
        const detail = (c) => (c || []).map((n, i) => (Number(n) ? `${esc(jeu?.zones?.[i]?.nom || "Zone " + (i + 1))} ×${n}` : "")).filter(Boolean).join(" · ") || "Aucune flèche dans les zones";
        const ouv = St.anOuv || {};
        h += `<div class="card" style="gap:8px"><b>${chef ? "Chef de l'équipe" : "Ton équipe :"} ${esc(mon.nom)}</b><span class="m">${!chef ? "Les parties de ton équipe : touche une partie pour voir les flèches de chacun. C'est ton chef d'équipe qui les compte." : a.saisie ? `Choisis le jeu, lance une partie, puis touche chaque archer pour compter ses flèches par zone${a.fleches ? ` (${a.fleches} flèches chacun)` : ""}. Vous pouvez refaire une partie autant que vous voulez et choisir celle à garder : c'est ton entraîneur qui valide la partie qui compte pour les résultats.` : "La saisie est close par ton entraîneur."}</span>
          <div class="chips">${jeux.map((x) => `<button class="chip" data-an-jeu="${a.id}|${x.id}" aria-pressed="${x.id === jid}">${esc(x.nom)}</button>`).join("")}</div>
          ${L.length ? "" : `<span class="m">Aucune partie pour l'instant sur ce jeu.</span>`}
          ${L.map((es, k) => { const open = ouv[es.id] ?? (edit(es) && k === L.length - 1), nbOk = mb.filter((p) => es.scores?.[p.id]).length;
            return `<div class="an-essai${es.retenu ? " on" : ""}"><div class="bar"><button class="btn ghost" data-an-ouv="${es.id}" aria-expanded="${open}">${open ? "▾" : "▸"} <b>Partie ${k + 1}</b></button><span class="m">${anHeure(es.le)} · ${nbOk}/${mb.length} archers${es.retenu ? " · ✓ validée par ton entraîneur" : es.choisi ? " · votre choix, en attente de validation" : ""}</span><span class="grow"></span>
              ${chef && a.saisie && L.length > 1 && !es.choisi && !L.some((x) => x.retenu) ? `<button class="btn" data-an-garder="${a.id}|${jid}|${es.id}">Garder cette partie</button>` : ""}${edit(es) ? `<button class="btn" data-an-del="${a.id}|${jid}|${es.id}" aria-label="Supprimer la partie ${k + 1}">✕</button>` : ""}</div>
              ${open ? `<div class="list">${mb.map((p) => { const c = es.scores?.[p.id]; return `<${edit(es) ? `button class="row" data-an-saisie="${a.id}|${jid}|${es.id}|${p.id}"` : `div class="row"`}><span class="main"><span class="t">${esc(p.nom)}</span><span class="m">${c ? detail(c) : edit(es) ? "Pas encore compté · touche pour compter" : "Pas encore compté"}</span></span>${c ? "<b>✓</b>" : ""}</${edit(es) ? "button" : "div"}>`; }).join("")}</div>` : ""}</div>`; }).join("")}
          ${chef && a.saisie ? `<button class="btn primary" data-an-essai="${a.id}|${jid}">${L.length ? "↻ Refaire une partie" : "+ Lancer la première partie"}</button>` : ""}</div>`;
      }
      if (!a.partage) return h;
      if (moi) h += `<div class="list">${jeux.map((j) => `<div class="row"><span class="main"><span class="t">${esc(j.nom)}</span></span><b>${moi.sc[j.id] == null ? "–" : moi.sc[j.id] + " pts"}</b></div>`).join("")}
          <div class="row"><span class="main"><span class="t">Mon total</span>${a.classement && moi.joue ? `<span class="m">${(() => { const k = anRang(joues, (p) => p.total).find((p) => p.moi).rang; return k === 1 ? "1re" : k + "e"; })()} place sur ${joues.length}</span>` : ""}</span><b>${moi.joue ? moi.total + " pts" : "pas encore tiré"}</b></div></div>`;
      const eqs = (a.equipes || []).filter((e) => e.membres?.length).map((e) => ({ ...e, total: P.filter((p) => e.membres.includes(p.id)).reduce((t, p) => t + p.total, 0), moi: e.membres.includes(me) }));
      if (eqs.length) { const r = a.classement ? anRang(eqs, (e) => e.total) : eqs;
        h += `<div style="overflow-x:auto;margin-top:10px"><table class="ar-an"><thead><tr>${a.classement ? "<th>Place</th>" : ""}<th>Équipe</th><th>Total</th></tr></thead><tbody>${r.map((e) => `<tr${e.moi ? ' class="moi"' : ""}>${a.classement ? `<td>${anMed(e.rang)}</td>` : ""}<td>${esc(e.nom)}</td><td><b>${e.total}</b></td></tr>`).join("")}</tbody></table></div>`; }
      const r = a.classement ? anRang(joues, (p) => p.total) : joues.slice().sort((x, y) => (x.nom || "").localeCompare(y.nom || "", "fr"));
      if (r.length) h += `<div style="overflow-x:auto;margin-top:10px"><table class="ar-an"><thead><tr>${a.classement ? "<th>Place</th>" : ""}<th>Archer</th>${jeux.map((j) => `<th>${esc(j.nom)}</th>`).join("")}<th>Total</th></tr></thead><tbody>
          ${r.map((p) => `<tr${p.moi ? ' class="moi"' : ""}>${a.classement ? `<td>${anMed(p.rang)}</td>` : ""}<td>${esc(p.nom)}</td>${jeux.map((j) => `<td>${p.sc[j.id] ?? "–"}</td>`).join("")}<td><b>${p.total}</b></td></tr>`).join("")}</tbody></table></div>`;
      return h;
    }).join("");
  }
  const anErr = (err) => toast(/apercu/.test(err.message) ? "C'est un aperçu : rien n'est enregistré ici. Pour essayer, connecte-toi avec le code du chef d'équipe." : /archer_anim_essai|function|schema cache/i.test(err.message) ? "Impossible : la mise à jour du serveur (script 9) n'est pas encore installée." : "Impossible : " + (/fermee/.test(err.message) ? "la saisie est close" : /trop de fleches/.test(err.message) ? "plus de flèches que prévu" : /retenu/.test(err.message) ? "cette partie a été validée par ton entraîneur" : err.message));
  const anRecharger = () => API.charger(who()).then((d) => { if (d) { St.data = d; render(); } }).catch(() => {});
  async function anEssai(animId, jid) { try { await API.animEssai(who(), animId, jid, null, null, null); toast("Partie lancée : compte les flèches de chacun"); await anRecharger(); } catch (err) { anErr(err); } }
  async function anGarder(animId, jid, essaiId) { try { await API.animEssai(who(), animId, jid, essaiId, "@garder", null); toast("C'est noté : ton entraîneur va valider cette partie"); await anRecharger(); } catch (err) { anErr(err); } }
  async function anSupprEssai(animId, jid, essaiId) { try { await API.animEssai(who(), animId, jid, essaiId, null, null); toast("Partie supprimée"); await anRecharger(); } catch (err) { anErr(err); } }
  function anSaisie(animId, jid, essaiId, cible) {
    const a = (St.data.animations || []).find((x) => x.id === animId), j = a?.jeux?.find((x) => x.id === jid), p = a?.participants?.find((x) => x.id === cible);
    const es = a?.monEquipe?.essais?.[jid]?.find((x) => x.id === essaiId); if (!j || !p || !es) return;
    const c = j.zones.map((_, i) => Number(es.scores?.[cible]?.[i]) || 0), el = $("#sheet"), F = a.fleches || 0;
    el.innerHTML = `<div class="sheet-bg" data-close><form class="sheet" id="an-form"><h3>${esc(p.nom)} · ${esc(j.nom)}</h3><span class="tirline">Compte les flèches tombées dans chaque zone.</span>
      <div class="an-zones">${j.zones.map((z, i) => `<div class="an-z"><span class="main"><b>${esc(z.nom)}</b></span>
        <button type="button" class="btn an-b" data-z="${i}" data-d="-1" aria-label="Une flèche de moins dans ${esc(z.nom)}">−</button><output class="an-c" id="anc${i}">${c[i]}</output><button type="button" class="btn an-b" data-z="${i}" data-d="1" aria-label="Une flèche de plus dans ${esc(z.nom)}">+</button></div>`).join("")}</div>
      <p class="an-tot" id="an-n"></p>
      <div class="acts">${es.scores?.[cible] ? `<button type="button" class="btn danger left" id="an-del">Effacer</button>` : ""}<button type="button" class="btn" data-close>Annuler</button><button class="btn primary">Enregistrer</button></div></form></div>`;
    el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", (ev) => { if (ev.target === b) el.innerHTML = ""; }));
    const maj = () => { const n = c.reduce((t, x) => t + x, 0); $("#an-n").textContent = F ? `${n} / ${F} flèches dans les zones` : `${n} flèche${n > 1 ? "s" : ""} dans les zones`; el.querySelectorAll('.an-b[data-d="1"]').forEach((b) => (b.disabled = !!F && n >= F)); };
    el.querySelector(".an-zones").addEventListener("click", (ev) => { const b = ev.target.closest(".an-b"); if (!b) return; const i = Number(b.dataset.z), n = c.reduce((t, x) => t + x, 0); if (Number(b.dataset.d) > 0 && F && n >= F) return; c[i] = Math.max(0, Math.min(99, c[i] + Number(b.dataset.d))); $("#anc" + i).textContent = c[i]; maj(); });
    maj();
    const send = async (compte) => {
      try { await API.animEssai(who(), animId, jid, essaiId, cible, compte); el.innerHTML = ""; toast(compte ? `${p.nom} : c'est noté` : "Effacé"); await anRecharger(); }
      catch (err) { anErr(err); }
    };
    $("#an-form").addEventListener("submit", (ev) => { ev.preventDefault(); send(c); });
    const d = $("#an-del"); if (d) d.addEventListener("click", () => send(null));
  }
  function vExos() {
    const list = St.data.exercices.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));
    if (!list.length) return `<p class="notice">Ton entraîneur ne t'a pas encore partagé de fiche d'exercice.</p>`;
    return `<div class="list">${list.map((x) => { const d = x.document;
      return `<div class="row"><span class="thumb">${d ? docThumb(d) : "PDF"}</span><span class="main"><span class="t">${esc(d ? d.titre || d.nomFichier : "Fiche retirée")}${x.fait ? ' <span class="tag">fait</span>' : ""}</span>
        <span class="m">${[x.date ? "pour le " + fmtLong(x.date) : "", x.remarque].filter(Boolean).map(esc).join(" · ")}</span>${d?.description ? `<span class="m">${esc(d.description.slice(0, 140))}</span>` : ""}</span>
        ${d ? docBtn(d) : ""}</div>`; }).join("")}</div>`;
  }
  // ---------- Évaluations ----------
  function vEvals() {
    const list = St.data.evaluations.slice().sort((a, b) => b.date.localeCompare(a.date));
    if (!list.length) return `<p class="notice">Aucune évaluation technique partagée pour l'instant.</p>`;
    const sel = list.find((e) => e.id === St.evalId) || list[0], prev = list.find((e) => e.date < sel.date);
    const n = sel.notes || {}, pn = prev?.notes || {}, g = grilleDe(sel), par = grCompte(sel), haut = par.length - 1;
    const memeEchelle = !prev || grilleDe(prev).niveaux.join("|") === g.niveaux.join("|"), coul = (v) => (v === haut ? "ac" : v === 0 ? "na" : "ec");
    let h = list.length > 1 ? `<div class="chips" role="group" aria-label="Évaluation">${list.map((e) => `<button class="chip" data-eval="${esc(e.id)}" aria-pressed="${e.id === sel.id}">${esc(dObj(e.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }))}</button>`).join("")}</div>` : "";
    h += `<div class="card"><b style="font-size:1.1rem">Évaluation du ${esc(fmtLong(sel.date))}</b>
      <span class="legend">${par.map((x, v) => `<span><i class="s-${coul(v)}"></i>${x} ${esc(g.niveaux === NIV ? NIV[v].toLowerCase() : g.niveaux[v])}</span>`).reverse().join("")}</span>
      ${prev && memeEchelle ? `<span class="tirline">Les flèches comparent avec l'évaluation du ${esc(dObj(prev.date).toLocaleDateString("fr-FR"))}.</span>` : ""}
      ${sel.observation ? `<div class="f">Le mot de ton entraîneur<p class="prev" style="color:var(--ink)">${esc(sel.observation)}</p></div>` : ""}</div>`;
    h += g.rubriques.map((r) => `<h2 class="sec">${esc(r.nom)}</h2><div class="card">${(r.elements || []).map((el) => `<div class="el">${el.nom ? `<h4>${esc(el.nom)}</h4>` : ""}${(el.criteres || []).map(({ id: key, t: c, p }) => {
      const v = par[n[key]] != null ? n[key] : null, pv = pn[key];
      const evo = v == null || pv == null || v === pv || !memeEchelle ? "" : v > pv ? ' <b style="color:var(--ok)">▲</b>' : ' <b style="color:var(--danger)">▼</b>';
      const badge = v == null ? `<span class="tag">non évalué</span>` : `<span class="tag" style="background:${v === haut ? "color-mix(in srgb, var(--ok) 20%, transparent);color:var(--ok)" : v > 0 ? "color-mix(in srgb, var(--accent) 20%, transparent);color:var(--accent)" : "color-mix(in srgb, var(--danger) 18%, transparent);color:var(--danger)"}">${esc(g.niveaux[v])}</span>`;
      return `<div class="crit p-${esc(p || "n")}"><span class="lbl">${esc(c)}</span>${badge}${evo}</div>`;
    }).join("")}</div>`).join("")}</div>`).join("");
    return h;
  }
  // ---------- Événements ----------
  // V.1.10.98 : recherche dans les concours, sans redessiner toute la page (le curseur reste dans le champ)
  root.addEventListener("input", (ev) => {
    if (ev.target.id !== "co-q") return;
    St.coQ = ev.target.value; const box = $("#co-res"); if (!box) return;
    const tt = today(), list = St.data.concours, up = list.filter((c) => (c.dateFin || c.date) >= tt).map((c) => [c, true]);
    const cal = (St.data.calendrier || []).filter((c) => (c.dateFin || c.date) >= tt && !list.some((x) => x.id === c.id)).map((c) => [c, false]);
    let l = [...up, ...cal].sort((p, q) => p[0].date.localeCompare(q[0].date));
    if (St.coOnglet === "ins") l = l.filter(([c, ins]) => (ins && decOf(c.id)?.statut !== "desinscrit") || (!ins && decOf(c.id)?.statut === "inscrit"));
    box.innerHTML = coResultats(l, prefs().coVue === "liste" ? "liste" : "tuiles");
  });
  root.addEventListener("change", (ev) => {
    const nzc = ev.target.closest("[data-nzchoix]"); if (nzc) { St[nzc.dataset.nzchoix] = nzc.value; render(); document.getElementById(nzc.id)?.focus(); return; }
    const t = ev.target;
    if (t.dataset.pref) { setPref(t.dataset.pref, t.value.trim()); if (t.dataset.pref === "themeAr") applyArTheme(); toast("Préférence enregistrée"); return; }
    if (t.hasAttribute("data-pref-chrono")) { chronoStore.setLast(t.value); toast("Réglage du chrono enregistré"); }
    if (t.dataset.cocmp) { St["coCmp" + t.dataset.cocmp] = t.value; render(); }
  });
  root.addEventListener("click", async (ev) => {
    const t = ev.target.closest("[data-doc-arch],[data-coouv],[data-coper],[data-coong],[data-cofil],[data-covue],[data-demande],[data-ptab],[data-an-ouv],[data-an-jeu],[data-an-saisie],[data-an-essai],[data-an-del],[data-an-garder],[data-atab],[data-who],[data-act],[data-saison],[data-entry],[data-eval],[data-arcombo],[data-rep],[data-artc],[data-artcp],[data-asub],[data-seance-ar],[data-mot-rep],[data-mot-arch],#ar-out,#ar-coach"); if (!t) return;
    ev.stopPropagation();
    if (t.dataset.act && t.dataset.act.startsWith("nz-")) { nzAct(t); return; }
    if (t.dataset.act === "sc-saisir") { const c = (St.data?.concours || []).find((x) => x.id === t.dataset.id); if (c) scSaisir(c); return; }
    if (t.dataset.act === "dec-ouvrir") { decSaisir(t.dataset.id); return; }
    if (t.dataset.coong) { St.coOnglet = t.dataset.coong; render(); return; }
    if (t.dataset.coouv) { const c = (St.data?.concours || []).find((x) => x.id === t.dataset.coouv); if (c) coDetail(c); return; }
    if (t.dataset.coper) { St.coPer = t.dataset.coper; render(); return; }
    if (t.dataset.cofil) { St.coFiltre = t.dataset.cofil; render(); return; }
    if (t.dataset.covue) { setPref("coVue", t.dataset.covue === "liste" ? "liste" : ""); render(); return; }
    if (t.dataset.act === "close-preview") { root.remove(); return; }
    if (t.id === "ar-out") return API.deconnexion();
    if (t.id === "ar-coach") return API.versCoach();
    if (t.dataset.atab) { St.tab = t.dataset.atab; if (t.dataset.ptabGo) St.ptab = t.dataset.ptabGo; render(); return; }
    if (t.dataset.anJeu) { const [aid, jid] = t.dataset.anJeu.split("|"); St.anJeu = { ...(St.anJeu || {}), [aid]: jid }; render(); return; }
    if (t.dataset.anSaisie) { const [aid, jid, es, cid] = t.dataset.anSaisie.split("|"); anSaisie(aid, jid, es, cid); return; }
    if (t.dataset.anOuv) { const es = t.dataset.anOuv; St.anOuv = { ...(St.anOuv || {}), [es]: t.getAttribute("aria-expanded") !== "true" }; render(); return; }
    if (t.dataset.anGarder) { const [aid, jid, es] = t.dataset.anGarder.split("|"); anGarder(aid, jid, es); return; }
    if (t.dataset.anEssai) { const [aid, jid] = t.dataset.anEssai.split("|"); anEssai(aid, jid); return; }
    if (t.dataset.anDel) { if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "Supprimer ?"; return; } const [aid, jid, es] = t.dataset.anDel.split("|"); anSupprEssai(aid, jid, es); return; }
    if (t.dataset.eval) { St.evalId = t.dataset.eval; if (t.dataset.asubGo) { St.tab = "entrainement"; St.sub = "evaluations"; } render(); return; }
    if (t.dataset.rep) {
      const [sid, val] = t.dataset.rep.split("|"), e = (St.data.entrainements || []).find((x) => x.id === sid); if (!e) return;
      if (PREVIEW) { toast("Aperçu : l'archer répondra ici, pas toi"); return; }
      const next = e.reponse === val ? "" : val, before = e.reponse;
      e.reponse = next; render();
      try { await API.repondre(who(), sid, next); toast(next === "present" ? "C'est noté : présent" : next === "absent" ? "C'est noté : absent" : "Réponse retirée"); if (ENC()) { St.data = await API.charger(who()); render(); } }
      catch (err) { e.reponse = before; render(); toast("Réponse non envoyée : " + err.message); }
      return;
    }
    if (t.dataset.artc) { St.tcCombo = t.dataset.artc; render(); return; }
    if (t.dataset.artcp) { St.tcPer = t.dataset.artcp; render(); return; }
    if (t.dataset.act === "tc-new") { const d = Number(tirDefaut().distance) || 18; tirDirect(); avecPoints({ disc: d <= 25 ? "salle" : "exterieur", dist: d }); return; }
    if (t.dataset.act === "cp-new") { tirCampagne(); avecPoints({ disc: "campagne" }); return; }
    if (t.dataset.act === "run-new") { tirRun(); return; }
    if (t.dataset.act === "fl-new") { tirFlechettes(); avecPoints({ disc: "flechettes" }); return; }
    if (t.dataset.act === "rgpd-accord") { rgpdAccord(); return; }
    if (t.dataset.act === "rgpd-sup") { rgpdSuppression(); return; }
    if (t.dataset.act === "support") { contactSupport(); return; }
    if (t.dataset.act === "tels-save") {
      const t1 = ($("#ar-tel")?.value || "").trim(), t2 = ($("#ar-tel2")?.value || "").trim(), ok = (x) => /^[0-9 +.()-]{0,25}$/.test(x);
      if (!ok(t1) || !ok(t2)) { toast("Écris seulement des chiffres (ex. 06 12 34 56 78)"); return; }
      t.disabled = true; API.telsEcrire(who(), t1, t2).then(() => { St.tels = { tel: t1, tel2: t2 }; toast("Tes numéros sont enregistrés"); })
        .catch((err) => toast(err.message === "apercu" ? "Aperçu : c'est l'archer qui note ses numéros" : "Enregistrement impossible : " + err.message)).finally(() => { t.disabled = false; });
      return;
    }
    if (t.dataset.act === "pts-save") {
      const l = window.CarnetPoints.lire($("#ar-pts-box"));
      t.disabled = true; API.pointsEcrire(who(), l).then(() => { St.points = { ...(St.points || {}), archer: l }; toast("Tes points sont enregistrés"); })
        .catch((err) => toast(err.message === "apercu" ? "Aperçu : c'est l'archer qui écrit ses points" : "Enregistrement impossible : " + err.message)).finally(() => { t.disabled = false; });
      return;
    }
    if (t.dataset.demande) {
      if (PREVIEW) { toast("Aperçu : c'est l'archer qui fait la demande"); return; }
      const k = t.dataset.demande; t.disabled = true;
      API.demander(who(), k).then(() => { const e = (St.data.archer.espace = { ...(St.data.archer.espace || {}) }); e.demandes = { ...(e.demandes || {}), [k]: { date: today(), statut: "attente" } }; toast("Demande envoyée à ton entraîneur"); render(); })
        .catch((err) => { t.disabled = false; toast(/archer_demander|function/i.test(err.message) ? "Ton entraîneur doit d'abord mettre l'appli à jour (script 11)." : "Demande non envoyée : " + err.message); });
      return;
    }
    if (t.dataset.asub) { St.sub = t.dataset.asub; render(); return; }
    if (t.dataset.seanceAr) {
      const x = (St.data.seances || []).find((y) => y.id === t.dataset.seanceAr); if (!x) return;
      const e = St.data.entrees.find((y) => y.seanceId === x.id);
      if (archivee(saisonOf(x.date))) { entryRO(e || { date: x.date, objectif: x.theme || "Entraînement" }); return; }
      formEntry(e || { id: `s_${x.id}_${who().archer_id}`, seanceId: x.id, date: x.date, objectif: x.theme || "", __new: true }); if (!e) avecPoints();
      return;
    }
    if (t.dataset.act === "vu" || t.dataset.act === "vu-info") { const seen = new Set(lsGet(vuKey(), [])); nouvItems().forEach((x) => seen.add(x.k)); lsSet(vuKey(), [...seen]); render(); return; }
    if (t.dataset.motRep) { const [k, id] = t.dataset.motRep.split("|"); motRepondre(k, id); return; }
    if (t.dataset.docArch) { const [id, on] = t.dataset.docArch.split("|"); St.docsArchOpen = !!document.querySelector(".ar-docs-arch")?.open; t.disabled = true; docArchiver(id, on === "1"); return; }
    if (t.dataset.motArch) { const [k, id, on] = t.dataset.motArch.split("|"); motAction(k, id, on === "1" ? "archiver" : "desarchiver"); return; }
    if (t.dataset.act === "all-ent") { St.allEnt = !St.allEnt; render(); return; }
    if (t.dataset.act === "retour-bug" || t.dataset.act === "retour-idee") { retourForm(t.dataset.act === "retour-bug" ? "bug" : "idee"); return; }
    if (t.dataset.act === "retours") { St.tab = "retours"; render(); return; }
    if (t.dataset.ptab) { St.ptab = t.dataset.ptab; render(); return; }
    if (t.dataset.act === "stage-dem") { stageForm(); return; }
    if (t.dataset.act === "fil-ar-maj") { try { St.data.fil = await API.fil(who()); } catch (e) { toast("Pas de réseau"); } render(); return; }
    if (t.dataset.act === "fil-ar-send") { const tx = ($("#ar-fil-txt")?.value || "").trim(); if (!tx) return; t.disabled = true;
      try { await API.filEcrire(who(), tx); St.data.fil = await API.fil(who()); lsSet(filVuKey(), Date.now()); render(); } catch (e) { t.disabled = false; toast(/function/i.test(e.message) ? "Ton entraîneur doit d'abord mettre l'appli à jour (script 19)." : "Message non envoyé : " + e.message); } return; }
    if (t.dataset.act === "print-bilan" || t.dataset.act === "print-pcard") { document.body.classList.add(t.dataset.act === "print-bilan" ? "pr-bilan" : "pr-pcard"); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove("pr-bilan", "pr-pcard"), 500); }, 50); return; }
    if (t.dataset.act === "badge-vu") { lsSet(bpKey(), Date.now()); render(); return; }
    if (t.dataset.act === "badge-mettre" && PREVIEW) { toast("Aperçu : l'archer mettrait son badge en avatar ici"); return; }
    if (t.dataset.act === "badge-mettre") { const v = { id: "img", fond: St.data.archer.avatar?.fond || "#13294B" }, before = St.data.archer.avatar;
      St.data.archer.avatar = v; lsSet(bpKey(), Date.now()); render();
      try { await API.avatar(who(), v); await nzOterAvatar(); header(); render(); toast("Ton badge est maintenant ton avatar"); } catch (err) { St.data.archer.avatar = before; render(); toast("Avatar non enregistré : " + err.message); }
      return; }
    if (t.dataset.act === "badge-perso") { const f = $("#badge-perso-f"); if (!f) return;
      f.onchange = async () => { const file = f.files && f.files[0]; f.value = ""; if (!file) return;
        try { const img = await badgeReduit(file); await API.badgePerso(who(), img); lsSet(bpKey() + "-envoi", Date.now()); render(); toast("Badge envoyé : il s'affichera quand ton entraîneur l'aura validé"); }
        catch (err) { toast(/function|archer_badge_perso/i.test(err.message) ? "Ton entraîneur doit d'abord mettre l'appli à jour (script 33)." : "Badge non envoyé : " + err.message); } };
      f.click(); return; }
    if (t.dataset.act === "avatar" && window.CarnetAvatar) {
      window.CarnetAvatar.choisir(St.data.archer, async (v) => {
        if (PREVIEW) { toast("Aperçu : l'archer choisira son avatar ici"); return; }
        const before = St.data.archer.avatar; St.data.archer.avatar = v; render();
        try { await API.avatar(who(), v); await nzOterAvatar(); header(); render(); toast("Avatar enregistré"); } catch (err) { St.data.archer.avatar = before; render(); toast("Avatar non enregistré : " + err.message); }
      });
      return;
    }
    if (t.dataset.act === "chrono") { window.CarnetChrono(chronoStore); return; }
    if (t.dataset.arcombo) { St.combo = t.dataset.arcombo; render(); return; }
    if (t.dataset.who) { St.cur = +t.dataset.who; load(); return; }
    if (t.dataset.saison) { St.saison += +t.dataset.saison; render(); return; }
    if (t.dataset.entry) { const e = St.data.entrees.find((x) => x.id === t.dataset.entry); if (e?.concoursId) concoursSheet(e); else if (e?.date && archivee(saisonOf(e.date))) entryRO(e); else formEntry(e); return; }
    if (t.dataset.act === "new") { formEntry(); avecPoints(); return; }
    if (t.dataset.act === "reload") { load(); return; }
    if (t.dataset.act === "add-code") {
      const code = await window.CarnetDemanderTexte({ titre: "Suivre un autre archer", label: "Code d'invitation", ok: "Ajouter" }); if (!code) return;
      try { St.list = await API.ajouterCode(code); St.cur = St.list.length - 1; load(); } catch (e) { toast("Code invalide ou déjà utilisé"); }
    }
  });
  load();
};
if (window.carnetArcherAPI) window.CarnetArcherUI(window.carnetArcherAPI);
