// @ts-nocheck — code JavaScript simple, sans types
// Fonction Supabase « mails » (V.1.10.137) : la boîte GMX de Dumoulin Archery, en lecture seule, dans l'appli ADMIN.
// Seul l'administrateur peut l'appeler (est_admin, script 36). La boîte est ouverte en lecture seule : rien n'est envoyé,
// supprimé, ni marqué comme lu. Le mot de passe ne quitte jamais le serveur et n'est jamais écrit dans les journaux.
//
// Réglages (Supabase › Edge Functions › Secrets) : GMX_EMAIL, GMX_PASSWORD. Dans GMX : autoriser « POP3 & IMAP ».
// À déployer SANS « Verify JWT », comme « canva » : la fonction vérifie elle-même la personne à chaque demande.
import { ImapFlow } from "npm:imapflow@1.7.8";
import PostalMime from "npm:postal-mime@2.7.6";

const env = (k) => Deno.env.get(k) || "";
const HOTE = "imap.gmx.com", PORT = 993;
const PAR_PAGE = 30, MAX_MESSAGE = 5 * 1024 * 1024, MAX_TEXTE = 400000, DELAI = 20000;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Erreur extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }

const clePublique = () => {
  if (env("SUPABASE_ANON_KEY")) return env("SUPABASE_ANON_KEY");
  const v = env("SUPABASE_PUBLISHABLE_KEYS");
  try { const o = JSON.parse(v); return typeof o === "string" ? o : o.default || Object.values(o)[0] || ""; } catch (e) { return v.split(",")[0].trim(); }
};
async function verifierAdmin(req) {
  const jeton = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jeton) throw new Erreur("connexion", "Connecte-toi d'abord à l'ADMIN.", 401);
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/est_admin", { method: "POST", headers: { apikey: clePublique(), Authorization: "Bearer " + jeton, "Content-Type": "application/json" }, body: "{}" });
  if (r.status === 401) throw new Erreur("connexion", "Session expirée : reconnecte-toi à l'ADMIN.", 401);
  if (!r.ok || (await r.json()) !== true) throw new Erreur("droits", "Réservé à l'administrateur.", 403);
}

async function avecBoite(faire) {
  const user = env("GMX_EMAIL"), pass = env("GMX_PASSWORD");
  if (!user || !pass) throw new Erreur("reglage", "La boîte GMX n'est pas encore reliée.");
  const c = new ImapFlow({ host: HOTE, port: PORT, secure: true, auth: { user, pass }, logger: false, connectionTimeout: DELAI, greetingTimeout: DELAI, socketTimeout: DELAI * 2 });
  c.on("error", () => {}); // une coupure en cours de route fait déjà échouer la demande
  try { await c.connect(); } catch (e) {
    if (e?.authenticationFailed) throw new Erreur("identifiants", "GMX refuse la connexion : vérifie l'adresse, le mot de passe et l'accès « POP3 & IMAP ».");
    throw new Erreur("gmx", "GMX ne répond pas pour l'instant.", 502);
  }
  try { return await faire(c); } finally { await c.logout().catch(() => c.close()); }
}
const ouvrir = async (c, dossier) => { try { return await c.mailboxOpen(dossier, { readOnly: true }); } catch (e) { throw new Erreur("dossier", "Ce dossier est introuvable."); } };
const adresse = (l) => { const a = (l || [])[0] || {}; return { nom: a.name || "", adresse: a.address || "" }; };
const aPieceJointe = (n) => !!n && (n.disposition === "attachment" || (n.childNodes || []).some(aPieceJointe));

async function liste(c, { dossier, page }) {
  const box = await ouvrir(c, dossier), fin = box.exists - page * PAR_PAGE, messages = [];
  if (fin > 0) for await (const m of c.fetch(`${Math.max(1, fin - PAR_PAGE + 1)}:${fin}`, { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true })) {
    messages.push({ uid: m.uid, sujet: m.envelope?.subject || "", de: adresse(m.envelope?.from), a: adresse(m.envelope?.to), date: new Date(m.envelope?.date || m.internalDate || 0).getTime() || 0, lu: m.flags.has("\\Seen"), pj: aPieceJointe(m.bodyStructure) });
  }
  const dossiers = page ? null : (await c.list()).filter((d) => !d.flags?.has("\\Noselect")).map((d) => ({ chemin: d.path, nom: d.name, role: d.specialUse || (d.path.toUpperCase() === "INBOX" ? "\\Inbox" : "") }));
  return { messages: messages.reverse(), total: box.exists, suite: fin > PAR_PAGE, dossiers };
}
async function lire(c, { dossier, uid }) {
  await ouvrir(c, dossier);
  const m = await c.fetchOne(String(uid), { uid: true, size: true, source: { maxLength: MAX_MESSAGE } }, { uid: true });
  if (!m) throw new Erreur("introuvable", "Ce message n'est plus dans la boîte.", 404);
  const p = await PostalMime.parse(m.source);
  return { uid: m.uid, sujet: p.subject || "", de: { nom: p.from?.name || "", adresse: p.from?.address || "" }, a: (p.to || []).map((x) => x.address || x.name).filter(Boolean), date: new Date(p.date || 0).getTime() || 0,
    texte: (p.text || "").slice(0, MAX_TEXTE), html: (p.html || "").slice(0, MAX_TEXTE), tronque: m.size > MAX_MESSAGE || (p.html || p.text || "").length > MAX_TEXTE,
    pieces: (p.attachments || []).filter((x) => x.disposition !== "inline" || !x.contentId).map((x) => ({ nom: x.filename || "pièce jointe", type: x.mimeType, taille: x.content?.byteLength ?? x.content?.length ?? 0 })) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method !== "POST") throw new Erreur("methode", "Méthode refusée.", 405);
    await verifierAdmin(req);
    const b = await req.json().catch(() => ({}));
    const dossier = typeof b.dossier === "string" && b.dossier && b.dossier.length <= 200 ? b.dossier : "INBOX";
    if (b.action === "liste") {
      const page = Number(b.page) || 0; if (!Number.isInteger(page) || page < 0 || page > 10000) throw new Erreur("demande", "Page incorrecte.");
      return json(await avecBoite((c) => liste(c, { dossier, page })));
    }
    if (b.action === "lire") {
      const uid = Number(b.uid); if (!Number.isInteger(uid) || uid < 1) throw new Erreur("demande", "Message incorrect.");
      return json(await avecBoite((c) => lire(c, { dossier, uid })));
    }
    throw new Erreur("demande", "Demande inconnue.");
  } catch (e) {
    if (e instanceof Erreur) return json({ code: e.code, message: e.message }, e.status);
    console.error("mails :", e?.code || e?.name || "erreur");
    return json({ code: "serveur", message: "La lecture des mails a échoué." }, 500);
  }
});
