// @ts-nocheck — code JavaScript simple, sans types
// Fonction Supabase « mails » (V.1.10.137, envoi V.1.10.138) : la boîte GMX de Dumoulin Archery dans l'appli ADMIN.
// V.1.10.144 : un message peut partir avec des PDF joints (conventions et fiches remplies dans l'ADMIN).
// Seul l'administrateur peut l'appeler (est_admin, script 36). La boîte est ouverte en lecture seule : rien n'est supprimé
// ni marqué comme lu. Un message ne part que sur l'action « envoyer », puis il est rangé dans le dossier Envoyés. Le mot de passe ne quitte jamais le serveur et n'est jamais écrit dans les journaux.
//
// Réglages (Supabase › Edge Functions › Secrets) : GMX_EMAIL, GMX_PASSWORD. Dans GMX : autoriser « POP3 & IMAP ».
// À déployer SANS « Verify JWT », comme « canva » : la fonction vérifie elle-même la personne à chaque demande.
import { ImapFlow } from "npm:imapflow@1.7.8";
import PostalMime from "npm:postal-mime@2.7.6";
import { Buffer } from "node:buffer";
import nodemailer from "npm:nodemailer@11.1.0";

const env = (k) => Deno.env.get(k) || "";
const HOTE = "imap.gmx.com", PORT = 993;
const HOTE_ENVOI = "mail.gmx.com", PORT_ENVOI = 465, NOM_EXPEDITEUR = "Dumoulin Archery"; // les ports 25 et 587 sont fermés chez Supabase
const MAX_DEST = 20, MAX_SUJET = 250, MAX_ENVOI = 100000;
const MAX_JOINTES = 3, MAX_JOINT = 8 * 1024 * 1024; // PDF joints à un envoi : nombre, et taille totale
const PAR_PAGE = 30, MAX_MESSAGE = 5 * 1024 * 1024, MAX_TEXTE = 400000, MAX_PIECE = 10 * 1024 * 1024, DELAI = 20000;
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

const REFUS = "GMX refuse la connexion : vérifie l'adresse, le mot de passe et l'accès « POP3 & IMAP ».";
function compte() {
  const user = env("GMX_EMAIL"), pass = env("GMX_PASSWORD");
  if (!user || !pass) throw new Erreur("reglage", "La boîte GMX n'est pas encore reliée.");
  return { user, pass };
}
async function avecBoite(faire) {
  const { user, pass } = compte();
  const c = new ImapFlow({ host: HOTE, port: PORT, secure: true, auth: { user, pass }, logger: false, connectionTimeout: DELAI, greetingTimeout: DELAI, socketTimeout: DELAI * 2 });
  c.on("error", () => {}); // une coupure en cours de route fait déjà échouer la demande
  try { await c.connect(); } catch (e) {
    if (e?.authenticationFailed) throw new Erreur("identifiants", REFUS);
    throw new Erreur("gmx", "GMX ne répond pas pour l'instant.", 502);
  }
  try { return await faire(c); } finally { await c.logout().catch(() => c.close()); }
}
const ouvrir = async (c, dossier) => { try { return await c.mailboxOpen(dossier, { readOnly: true }); } catch (e) { throw new Erreur("dossier", "Ce dossier est introuvable."); } };
const adresse = (l) => { const a = (l || [])[0] || {}; return { nom: a.name || "", adresse: a.address || "" }; };
// Pièces jointes d'un message, d'après sa structure (sans télécharger leur contenu). « part » est leur numéro dans le message.
function piecesDe(n) {
  if (!n) return [];
  if (n.childNodes?.length && n.type !== "message/rfc822") return n.childNodes.flatMap(piecesDe);
  const nom = n.dispositionParameters?.filename || n.parameters?.name || "", jointe = n.disposition === "attachment";
  const decor = !jointe && n.id && /^image\//.test(n.type || "") && (n.size || 0) < 60000; // petite image dans le texte (logo, signature) ; une vraie photo reste listée
  if (decor || !(jointe || nom || n.type === "message/rfc822")) return [];
  const taille = n.encoding === "base64" ? Math.round((n.size || 0) * 0.73) : n.size || 0; // le base64 grossit le fichier d'environ un tiers
  return [{ part: n.part || "1", nom: nom || (n.type === "message/rfc822" ? "message.eml" : "pièce jointe"), type: n.type || "", taille, trop: taille > MAX_PIECE }];
}

async function liste(c, { dossier, page }) {
  const box = await ouvrir(c, dossier), fin = box.exists - page * PAR_PAGE, messages = [];
  if (fin > 0) for await (const m of c.fetch(`${Math.max(1, fin - PAR_PAGE + 1)}:${fin}`, { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true })) {
    messages.push({ uid: m.uid, sujet: m.envelope?.subject || "", de: adresse(m.envelope?.from), a: adresse(m.envelope?.to), date: new Date(m.envelope?.date || m.internalDate || 0).getTime() || 0, lu: m.flags.has("\\Seen"), pj: piecesDe(m.bodyStructure).length > 0 });
  }
  const dossiers = page ? null : (await c.list()).filter((d) => !d.flags?.has("\\Noselect")).map((d) => ({ chemin: d.path, nom: d.name, role: d.specialUse || (d.path.toUpperCase() === "INBOX" ? "\\Inbox" : "") }));
  return { messages: messages.reverse(), total: box.exists, suite: fin > PAR_PAGE, dossiers };
}
async function lire(c, { dossier, uid }) {
  await ouvrir(c, dossier);
  const m = await c.fetchOne(String(uid), { uid: true, size: true, bodyStructure: true, source: { maxLength: MAX_MESSAGE } }, { uid: true });
  if (!m) throw new Erreur("introuvable", "Ce message n'est plus dans la boîte.", 404);
  const p = await PostalMime.parse(m.source);
  return { uid: m.uid, sujet: p.subject || "", de: { nom: p.from?.name || "", adresse: p.from?.address || "" }, a: (p.to || []).map((x) => x.address || x.name).filter(Boolean), date: new Date(p.date || 0).getTime() || 0,
    repondre: p.replyTo?.[0]?.address || p.from?.address || "", messageId: p.messageId || "", references: String(p.references || "").slice(-4000),
    texte: (p.text || "").slice(0, MAX_TEXTE), html: (p.html || "").slice(0, MAX_TEXTE), tronque: m.size > MAX_MESSAGE || (p.html || p.text || "").length > MAX_TEXTE,
    pieces: piecesDe(m.bodyStructure) };
}
// Le fichier lui-même (V.1.10.139) : toujours rendu comme un simple fichier à télécharger, jamais comme une page
async function piece(c, { dossier, uid, part }) {
  await ouvrir(c, dossier);
  const m = await c.fetchOne(String(uid), { uid: true, bodyStructure: true }, { uid: true });
  const p = m && piecesDe(m.bodyStructure).find((x) => x.part === part);
  if (!p) throw new Erreur("introuvable", "Cette pièce jointe est introuvable.", 404);
  const trop = () => new Erreur("taille", "Cette pièce jointe est trop grosse pour être ouverte ici : ouvre-la dans GMX.");
  if (p.trop) throw trop();
  const { content } = await c.download(String(uid), part, { uid: true, chunkSize: 1024 * 1024, maxBytes: MAX_PIECE + 1 });
  if (!content) throw new Erreur("introuvable", "Cette pièce jointe est introuvable.", 404);
  const blocs = []; let taille = 0;
  for await (const b of content) { blocs.push(b); taille += b.length; }
  if (taille > MAX_PIECE) throw trop();
  return new Blob(blocs);
}

// ---------- Envoi (V.1.10.138) ----------
const ADRESSE = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]+$/;
const INVISIBLES = /[\p{Cc}\p{Cf}]/u; // caractères cachés : l'adresse affichée ne serait pas la vraie
const ID_MESSAGE = /^<[^\s<>]{1,900}>$/;
function adresses(v, champ) {
  const l = [...new Set(String(v || "").split(/[,;\s]+/).filter(Boolean))], faux = l.find((x) => x.length > 254 || INVISIBLES.test(x) || !ADRESSE.test(x));
  if (faux) throw new Erreur("demande", `Adresse incorrecte dans « ${champ} » : ${faux.slice(0, 80)}`);
  return l;
}
// PDF joints : seul ce type est accepté, vérifié sur le contenu et pas sur le nom
function piecesJointes(v) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > MAX_JOINTES) throw new Erreur("demande", `Pas plus de ${MAX_JOINTES} documents joints.`);
  const trop = () => new Erreur("taille", "Les documents joints sont trop gros (8 Mo maximum).");
  if (v.reduce((n, p) => n + String(p?.base64 || "").length, 0) > (MAX_JOINT * 4) / 3 + 16) throw trop();
  return v.map((p) => {
    const content = Buffer.from(String(p?.base64 || ""), "base64");
    if (content.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Erreur("demande", "Seuls les PDF peuvent être joints.");
    const nom = String(p?.nom || "").replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]+/gu, " ").replace(/\s+/g, " ").trim().replace(/\.pdf$/i, "").slice(0, 150) || "document";
    return { filename: nom + ".pdf", content, contentType: "application/pdf", contentDisposition: "attachment" };
  });
}
async function preparer(b, user) {
  const to = adresses(b.a, "À"), cc = adresses(b.cc, "Copie").filter((x) => !to.includes(x));
  if (!to.length) throw new Erreur("demande", "Indique au moins un destinataire.");
  if (to.length + cc.length > MAX_DEST) throw new Erreur("demande", `Pas plus de ${MAX_DEST} destinataires à la fois.`);
  const text = String(b.texte || ""), subject = String(b.sujet || "").replace(/[\r\n]+/g, " ").trim().slice(0, MAX_SUJET);
  if (!text.trim()) throw new Erreur("demande", "Le message est vide.");
  if (text.length > MAX_ENVOI) throw new Erreur("demande", "Le message est trop long.");
  const attachments = piecesJointes(b.pieces);
  const repondA = ID_MESSAGE.test(b.repondA || "") ? b.repondA : "", suite = String(b.references || "").split(/\s+/).filter((x) => ID_MESSAGE.test(x)).slice(-20);
  const messageId = `<${crypto.randomUUID()}@${user.split("@")[1] || "gmx.com"}>`;
  // le message est fabriqué une seule fois : la copie rangée dans Envoyés est exactement celle qui part
  const { message } = await nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" }).sendMail({
    from: { name: NOM_EXPEDITEUR, address: user }, to, cc, subject, text, messageId, ...(attachments.length ? { attachments } : {}), disableFileAccess: true, disableUrlAccess: true,
    ...(repondA ? { inReplyTo: repondA, references: [...new Set([...suite, repondA])] } : {}),
  });
  return { message, messageId, dest: [...to, ...cc], pieces: attachments.length };
}
async function expedier({ message, dest }, { user, pass }) {
  const t = nodemailer.createTransport({ host: HOTE_ENVOI, port: PORT_ENVOI, secure: true, auth: { user, pass }, connectionTimeout: DELAI, greetingTimeout: DELAI, socketTimeout: DELAI * 2, logger: false });
  try {
    // connexion vérifiée d'abord : un échec ici veut dire à coup sûr que rien n'est parti
    try { await t.verify(); } catch (e) {
      if (e?.code === "EAUTH") throw new Erreur("identifiants", REFUS);
      throw new Erreur("gmx", "Le message n'est pas parti : GMX ne répond pas pour l'instant.", 502);
    }
    return ((await t.sendMail({ envelope: { from: user, to: dest }, raw: message })).rejected || []).map(String);
  } catch (e) {
    if (e instanceof Erreur) throw e;
    if (e?.code === "EENVELOPE") throw new Erreur("destinataire", "Le message n'est pas parti : GMX refuse l'adresse d'un destinataire.");
    if (e?.responseCode >= 400) throw new Erreur("refus", "Le message n'est pas parti : GMX l'a refusé.");
    throw new Erreur("incertain", "La connexion à GMX a été coupée pendant l'envoi.", 502);
  } finally { t.close(); }
}
// Range la copie dans Envoyés, sauf si GMX l'a déjà fait de son côté
const ranger = ({ message, messageId }) => avecBoite(async (c) => {
  const envoyes = (await c.list()).find((d) => d.specialUse === "\\Sent"); if (!envoyes) return false;
  await c.mailboxOpen(envoyes.path, { readOnly: true });
  if ((await c.search({ header: { "message-id": messageId } }, { uid: true }) || []).length) return true;
  await c.mailboxClose(); // sinon la lecture seule empêche de marquer la copie comme lue
  return !!(await c.append(envoyes.path, message, ["\\Seen"]));
});
async function envoyer(b) {
  const acces = compte(), m = await preparer(b, acces.user), refuses = await expedier(m, acces);
  const copie = await ranger(m).catch(() => false); // le message est déjà parti : une copie manquée ne doit pas faire croire à un échec
  return { envoye: true, refuses, copie, pieces: m.pieces };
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
    if (b.action === "piece") {
      const uid = Number(b.uid), part = String(b.part || ""); if (!Number.isInteger(uid) || uid < 1 || !/^\d{1,4}(\.\d{1,4}){0,20}$/.test(part)) throw new Erreur("demande", "Pièce jointe incorrecte.");
      const fichier = await avecBoite((c) => piece(c, { dossier, uid, part }));
      return new Response(fichier, { headers: { ...CORS, "Content-Type": "application/octet-stream", "Content-Disposition": "attachment", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" } });
    }
    if (b.action === "envoyer") return json(await envoyer(b));
    throw new Erreur("demande", "Demande inconnue.");
  } catch (e) {
    if (e instanceof Erreur) return json({ code: e.code, message: e.message }, e.status);
    console.error("mails :", e?.code || e?.name || "erreur");
    return json({ code: "serveur", message: "La messagerie a rencontré un problème." }, 500);
  }
});
