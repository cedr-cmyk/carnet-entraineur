// Carnet Dumoulin Archery ADMIN — Tous droits réservés – Dumoulin Consulting.
// V.1.10.144 : documents à remplir (conventions, fiches de sécurité). Chargé seulement par l'appli ADMIN.
// Les modèles PDF ne sont pas dans le site public : Cédric les dépose une fois, ils restent dans son espace privé.
// Collection « docsRemplis » : « modele-<code> » (modèle déposé), « reglages » (ses coordonnées), et un document par brouillon ou archive.
// La déclaration d'accident (FS-4) n'est jamais enregistrée en ligne : elle est seulement téléchargée ou envoyée.
(() => {
  const COL = "docsRemplis", LARGEUR = 595.276, ENCRE = [0.07, 0.16, 0.42], TAILLE = 10, TAILLE_MIN = 7, MAX_FICHIER = 8 * 1024 * 1024;
  // texte nettoyé : espaces spéciaux, retours à la ligne, caractères invisibles
  const propre = (t) => String(t ?? "").replace(/[\u202f\u2009\u00a0]/g, " ").replace(/\t/g, "  ").replace(/\r\n?/g, "\n").replace(/[\u200b-\u200d\ufeff]/g, "").normalize("NFC");
  // ---------- Emplacements, relevés sur les modèles (points, depuis le coin haut-gauche) ----------
  // L = ligne : [id, page, x, y de la ligne, largeur, nom, préremplissage] ; C = case ; Z = lignes à écrire ; G = cadre de signature
  const L = (id, p, x, y, w, nom, pre) => ({ t: "L", id, p, x, y, w, nom, pre });
  const C = (id, p, x, y, c, nom, pre) => ({ t: "C", id, p, x, y, c, nom, pre });
  const Z = (id, p, x, y, w, pas, n, nom) => ({ t: "Z", id, p, x, y, w, pas, n, nom });
  const G = (id, p, x, y, w, h, nom) => ({ t: "G", id, p, x, y, w, h, nom });
  // B = section qu'on peut barrer : haut du titre, bas du titre, bas du cadre
  const B = (id, p, y, bas, fin, nom) => ({ t: "B", id, p, x: 22.7, y, w: 550.4, h: fin - y, tete: bas - y, nom });
  const estBarre = (M, v, c) => M.champs.some((b) => b.t === "B" && v[b.id] === true && b.p === c.p && c.y > b.y && c.y < b.y + b.h);
  const cases = (p, x, y, pas, l, cote = 9) => l.map(([id, nom, pre], i) => C(id, p, x, y + i * pas, cote, nom, pre));
  const materiel = (x, l) => l.flatMap(([id, nom], i) => [C("m_" + id, 1, x, 344.3 + i * 20.25, 9, nom), L("n_" + id, 1, x + 169.5, 354 + i * 20.25, 76.5, nom + " : nombre")]);
  // ---------- Montants du devis et de la facture : calculés tout seuls, sauf ceux que Cédric écrit lui-même ----------
  const montant = (t) => { const x = propre(t).replace(/[\s€]/g, "").replace(",", "."); return /^-?\d+(\.\d{1,2})?$/.test(x) ? Math.round(Number(x) * 100) : null; }; // en centimes
  const euros = (c) => propre((c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €");
  const LIGNES_DEVIS = [1, 2, 3, 4, 5];
  const CALCULS_DEVIS = [
    ...LIGNES_DEVIS.map((i) => ["m" + i, (v) => { const q = montant(v["q" + i]), p = montant(v["p" + i]); return q === null || p === null ? "" : euros(Math.round((q * p) / 100)); }]),
    // une ligne commencée mais sans montant clair laisse le total vide, plutôt que trop bas
    ["ht", (v) => { const l = LIGNES_DEVIS.filter((i) => ["q", "p", "m"].some((k) => propre(v[k + i]).trim())).map((i) => montant(v["m" + i])); return !l.length || l.includes(null) ? "" : euros(l.reduce((a, b) => a + b, 0)); }],
    // TVA : vide ou écrite en toutes lettres = rien à ajouter ; « 20 % » ou une somme = ajoutée ; autre chose avec des chiffres = pas deviné
    ["total", (v) => {
      const ht = montant(v.ht), t = propre(v.tva_m).trim(), taux = t.match(/^(\d{1,2}(?:[.,]\d{1,2})?)\s*%$/); if (ht === null) return "";
      const tva = taux ? Math.round((ht * Number(taux[1].replace(",", "."))) / 100) : /\d/.test(t) ? montant(t) : 0;
      return tva === null ? "" : euros(ht + tva);
    }],
  ];
  // facture : l'acompte déjà versé est déduit ; vide ou en toutes lettres = rien à déduire ; pas clair = total vide
  const CALCULS_FACTURE = CALCULS_DEVIS.map(([cle, f]) => (cle !== "total" ? [cle, f] : [cle, (v) => {
    const total = montant(f(v)), t = propre(v.acompte).trim(), acompte = /\d/.test(t) ? montant(t) : 0;
    return total === null || acompte === null ? "" : euros(total - acompte);
  }]));
  // « avant » et « apres » : les valeurs avant et après la saisie du champ « id »
  const recalculer = (calculs, avant, apres, id) => calculs.reduce((v, [cle, f]) => (cle !== id && (!propre(v[cle]).trim() || v[cle] === f(avant)) ? { ...v, [cle]: f(v) } : v), apres);
  // référence de Cédric : lettre + année + tiret + numéro (« D2026-001 », « F2026-001 ») ; elle suit la plus haute de l'année et repart à 001 chaque année
  const referenceSuivante = (lettre, annee, deja) => {
    const forme = new RegExp(`^${lettre}${annee}-(\\d+)$`, "i"), nums = deja.map((n) => Number(propre(n).trim().match(forme)?.[1] || 0));
    return `${lettre}${annee}-${String(Math.max(0, ...nums) + 1).padStart(3, "0")}`;
  };
  const DETAIL = [ // même tableau sur le devis et la facture
    ...LIGNES_DEVIS.flatMap((i) => { const y = 440 + (i - 1) * 22.65, n = `Ligne ${i} : `; return [L("d" + i, 1, 40.5, y, 233, n + "description"), L("q" + i, 1, 281, y, 62, n + "quantité"), L("u" + i, 1, 351, y, 42, n + "unité"), L("p" + i, 1, 400.5, y, 86, n + "prix unitaire"), L("m" + i, 1, 494, y, 61, n + "montant")]; }),
    L("ht", 1, 404.1, 559.2, 154.8, "Total HT"), L("tva_m", 1, 384.1, 576.8, 174.8, "TVA"), L("total", 1, 442.7, 597.1, 116.1, "Total à payer")];
  // fiche de stage : le bas de la page 1 a seulement descendu entre la V2 et la V3, les pages 2 et 3 sont les mêmes
  const ST1_DEMANDE = (dy, n) => [
      ...cases(1, 36.3, 240.2 + dy, 20.4, [["t_ind", "Perfectionnement individuel"], ["t_col", "Perfectionnement collectif"], ["t_tech", "Analyse technique"], ["t_video", "Analyse vidéo"], ["t_mat", "Réglage du matériel"], ["t_comp", "Accompagnement en compétition"]], 10.2),
      ...cases(1, 316, 240.2 + dy, 20.4, [["p_jeunes", "Jeunes"], ["p_adultes", "Adultes"], ["p_deb", "Débutants"], ["p_conf", "Confirmés"], ["p_comp", "Compétiteurs"]], 10.2), L("nb", 1, 436.2, 355 + dy, 122.9, "Nombre de participants", "p.nb"),
      Z("objectifs", 1, 36.7, 432.6 + dy, 522.4, 22.67, n, "Objectifs de la demande")];
  const ST1_SUITE = [
      ...cases(2, 36.3, 126.5, 20.4, [["m_ext", "Pas de tir (extérieur)"], ["m_int", "Pas de tir (intérieur)"], ["m_cibles", "Cibles"], ["m_salle", "Salle avec tables et chaises"], ["m_elec", "Électricité"], ["m_archers", "Matériel des archers"], ["m_autre", "Autre matériel"]], 10.2), L("m_quoi", 2, 90.1, 259.8, 189.3, "Autre matériel : précise"),
      ...cases(2, 316, 126.5, 20.4, [["d_seances", "Fiches séances"], ["d_livret", "Livret de l'archer"], ["d_reglage", "Fiche de réglage de l'arc"], ["d_cr", "Compte rendu personnalisé"], ["d_aucun", "Aucun document"]], 10.2),
      ...cases(2, 36.3, 321.5, 17.75, [["a_tech", "Perfectionnement technique"], ["a_geste", "Analyse gestuelle"], ["a_video", "Analyse vidéo"], ["a_class", "Réglage des arcs classiques"], ["a_poulies", "Réglage des arcs à poulies"], ["a_fleches", "Optimisation des flèches"], ["a_mat", "Contrôle du matériel"]], 10.2),
      ...cases(2, 306, 321.5, 17.75, [["a_entr", "Optimisation de l'entraînement"], ["a_prep", "Préparation aux compétitions"], ["a_spec", "Entraînement spécifique"], ["a_muscu", "Renforcement musculaire"], ["a_suivi", "Suivi individuel de la saison sportive"], ["a_equipe", "Suivi de la saison sportive d'une équipe"], ["a_comp", "Suivi d'archers lors de compétitions"]], 10.2),
      Z("attentes", 2, 36.7, 518.3, 522.4, 22.67, 12, "Contraintes ou attentes particulières du club"),
      ...cases(3, 36.3, 126.5, 20.4, [["j_demi", "Demi-journée"], ["j_jour", "Journée"], ["j_we", "Week-end"], ["j_autre", "Autre durée"]], 10.2), L("j_quoi", 3, 90.1, 198.6, 189.3, "Autre durée : précise"),
      ...cases(3, 316, 126.5, 20.4, [["b_class", "Arc classique"], ["b_poulies", "Arc à poulies"], ["b_nu", "Arc sans viseur (barebow)"], ["b_autre", "Autre arc"]], 10.2), L("b_quoi", 3, 369.8, 198.6, 189.2, "Autre arc : précise"),
      ...[1, 2, 3, 4, 5].flatMap((i) => { const y = 298.5 + (i - 1) * 27, n = `Créneau ${i} : `; return [L("c_date" + i, 3, 40.5, y, 124, n + "date", i === 1 ? "p.jour1" : undefined), L("c_deb" + i, 3, 172, y, 149, n + "début"), L("c_fin" + i, 3, 329, y, 98, n + "fin"), L("c_lieu" + i, 3, 435, y, 120, n + "lieu")]; }),
      L("s_date", 3, 69.2, 619.8, 224.1, "Ta date de signature", "jour"), G("signature", 3, 36.7, 642, 245, 100, "Ta signature"), L("o_nom", 3, 334.9, 601.9, 224.1, "Association : nom"), L("o_fonc", 3, 353.3, 619.6, 205.8, "Association : fonction"), L("o_date", 3, 334.9, 637.1, 224.1, "Association : date")];
  const MODELES = {
    "DV-1": { nom: "Devis", version: "V1", pages: 1, ancres: [[1, "Prix unitaire", 403.6, 412.6], [1, "Total à payer", 354.7, 591.3], [1, "Délai de paiement", 36.7, 684.7]], client: "cli_nom", mail: "cli_mail", numero: "num", lettre: "D", calculs: CALCULS_DEVIS, champs: [
      L("num", 1, 89.3, 117.9, 111.9, "Devis n°"), L("date", 1, 249.2, 117.9, 130.9, "Date", "jour"), L("valable", 1, 487.6, 117.9, 71.2, "Valable jusqu'au"), L("siret", 1, 76.6, 237.8, 183, "SIRET", "r.siret"),
      L("cli_nom", 1, 398.9, 189.5, 160, "Client : nom ou structure", "p.pour"), L("cli_adr", 1, 365.3, 209.7, 193.6, "Client : adresse"), L("cli_contact", 1, 363, 229.8, 195.9, "Client : contact"), L("cli_mail", 1, 345.8, 249.9, 213, "Client : mail"),
      L("intitule", 1, 78, 322.2, 480.8, "Intitulé", "p.nom"), L("dates", 1, 81.6, 342.3, 209.1, "Date(s)", "p.dates"), L("lieu", 1, 335, 342.3, 223.8, "Lieu", "p.lieu"),
      ...DETAIL,
      L("acompte", 1, 88.6, 669.3, 202, "Acompte"), L("moyen", 1, 408.1, 669.3, 150.8, "Moyen de paiement"), L("delai", 1, 132.3, 689.5, 426.6, "Délai de paiement"), L("tva", 1, 107, 705.2, 135.5, "Mention TVA", "r.tva"), L("retard", 1, 355, 705.2, 100, "Pénalités de retard", "r.penalites")] },
    "FA-1": { nom: "Facture", version: "V1", pages: 1, ancres: [[1, "Facture n°", 36.7, 109], [1, "Total à payer", 354.8, 590.7], [1, "Date limite de paiement", 36.7, 684.8]], client: "cli_nom", mail: "cli_mail", numero: "num", lettre: "F", calculs: CALCULS_FACTURE, champs: [
      L("num", 1, 104, 118.1, 97.4, "Facture n°"), L("date", 1, 249.2, 117.9, 131, "Date", "jour"), L("devis", 1, 451, 118.1, 107.9, "Devis n°"), L("adresse", 1, 84.1, 203.9, 141.4, "Ton adresse", "r.adresse"), L("siret", 1, 76.6, 253.4, 183, "SIRET", "r.siret"),
      L("cli_nom", 1, 399, 189.6, 160, "Client : nom ou structure", "p.pour"), L("cli_adr", 1, 365.5, 209.8, 193.6, "Client : adresse"), L("cli_contact", 1, 363.1, 229.9, 196, "Client : contact"), L("cli_mail", 1, 346, 250.1, 213.1, "Client : mail"),
      L("intitule", 1, 78.1, 322.3, 481, "Intitulé", "p.nom"), L("dates", 1, 159.2, 342.7, 131.6, "Date de la prestation", "p.dates"), L("lieu", 1, 335.2, 342.5, 223.9, "Lieu", "p.lieu"),
      ...DETAIL,
      L("acompte", 1, 148.6, 669.8, 142.1, "Acompte déjà versé"), L("moyen", 1, 408.3, 669.5, 150.8, "Moyen de paiement"), L("limite", 1, 169.8, 689.9, 389.1, "Date limite de paiement"), L("tva", 1, 107, 705.3, 135.5, "Mention TVA", "r.tva"), L("retard", 1, 355, 705.3, 100, "Pénalités de retard", "r.penalites")] },
    "CP-1": { nom: "Convention de prestation", version: "V1", pages: 3, ancres: [[1, "Intitulé", 36.6, 385.3], [2, "Devis n°", 36.6, 134.4], [3, "Nom et qualité", 302.3, 665.5]], client: "cli_nom", mail: "cli_mail", avecDevis: true, champs: [
      B("b2", 1, 411.9, 438.7, 533.4, "2. Déroulement"), B("b3", 1, 543.4, 569.8, 653.4, "3. Engagements du Prestataire"), B("b4", 1, 663.4, 689.8, 773.4, "4. Engagements du Client"),
      B("b5", 2, 88.3, 115.2, 209.8, "5. Prix et paiement"), B("b6", 2, 219.9, 246.8, 339.9, "6. Annulation et report"), B("b7", 2, 350, 376.4, 425.8, "7. Sécurité"), B("b8", 2, 435.9, 462.3, 496.9, "8. Assurance"), B("b9", 2, 506.5, 533.3, 582.8, "9. Supports et créations"), B("b10", 2, 592.4, 619.3, 668.7, "10. Droit à l'image et données personnelles"),
      B("b11", 3, 88.3, 115.2, 164.7, "11. Désaccord"), B("b12", 3, 174.7, 201.1, 555.4, "12. Conditions particulières"),
      L("pst_nom", 1, 122.7, 139.1, 156.8, "Prestataire : nom ou structure", "r.structure"), L("pst_adr", 1, 89.1, 159.2, 190.3, "Prestataire : adresse", "r.adresse"), L("pst_siret", 1, 99.5, 179.4, 180, "Prestataire : SIRET", "r.siret"),
      L("pst_rep", 1, 123.3, 199.5, 156.1, "Prestataire : représenté par", "r.nom"), L("pst_qual", 1, 112.1, 219.6, 167.3, "Prestataire : en qualité de", "r.qualite"), L("pst_mail", 1, 69.7, 239.8, 209.8, "Prestataire : mail", "r.mail"), L("pst_tel", 1, 100.3, 259.9, 179.1, "Prestataire : téléphone", "r.tel"),
      L("cli_nom", 1, 398.6, 139.2, 160.5, "Client : nom ou structure", "p.pour"), L("cli_adr", 1, 365.1, 159.4, 194, "Client : adresse"), L("cli_siret", 1, 402.7, 179.5, 156.4, "Client : RNA ou SIRET"), L("cli_rep", 1, 399.3, 199.6, 159.8, "Client : représenté par"),
      L("cli_qual", 1, 388.1, 219.8, 171, "Client : en qualité de"), L("cli_mail", 1, 345.6, 239.9, 213.5, "Client : mail"), L("cli_tel", 1, 376.3, 260, 182.8, "Client : téléphone"),
      C("t_stage", 1, 36.2, 356.9, 10.2, "Stage", "p.stage"), C("t_anim", 1, 100.3, 356.9, 10.2, "Animation", "p.anim"), C("t_form", 1, 183.8, 356.9, 10.2, "Formation"), C("t_entr", 1, 267.9, 356.9, 10.2, "Entraînement"), C("t_autre", 1, 368, 356.9, 10.2, "Autre"),
      L("intitule", 1, 77.8, 390.1, 481.3, "Intitulé", "p.nom"), L("dates", 1, 81.3, 462.4, 209.6, "Date(s)", "p.dates"), L("horaires", 1, 354.8, 462.4, 204.3, "Horaires", "p.heure"), L("lieu", 1, 66.6, 482.5, 492.5, "Lieu", "p.lieu"),
      L("public", 1, 75.4, 502.7, 215.5, "Public", "p.public"), L("nb", 1, 473.2, 502.7, 85.9, "Nombre maximum de participants", "p.nb"),
      L("devis", 2, 86.1, 139.2, 204.8, "Devis n°"), L("prix", 2, 356, 139.2, 203.1, "Prix total"), L("frais", 2, 148.5, 159.4, 142.4, "Frais de déplacement"), L("acompte", 2, 423.2, 159.4, 135.9, "Acompte à la signature"),
      L("moyen", 2, 139.7, 179.5, 151.2, "Moyen de paiement"), L("solde", 2, 449.7, 179.5, 109.4, "Solde à payer au plus tard le"), L("tva", 2, 106.3, 193.8, 177, "Mention TVA", "r.tva"), L("retard", 2, 395.7, 193.8, 130, "Pénalités de retard", "r.penalites"),
      L("annul_j", 2, 331.5, 289.2, 227.6, "Annulation sans frais jusqu'à (jours avant)"), L("annul_du", 2, 244.8, 309.3, 314.3, "Somme due si l'annulation est plus tardive"),
      Z("conditions", 3, 36.4, 230.2, 522.7, 22.66, 14, "Conditions particulières"), L("fait_a", 3, 73.1, 615.9, 217.8, "Fait à", "r.ville"), L("fait_le", 3, 326.5, 615.9, 232.6, "Le", "jour"),
      L("s_nom", 3, 68.9, 670.3, 224.5, "Signataire prestataire : nom", "r.nom"), L("s_cli", 3, 380.6, 670.3, 178.5, "Signataire client : nom et qualité"), G("signature", 3, 36.7, 690, 245, 72, "Ta signature")] },
    "CV-1": { nom: "Convention de partenariat", version: "V2", pages: 3, ancres: [[1, "Représenté par", 36.7, 135], [3, "Fait à", 36.7, 563.4], [3, "Signature et cachet", 302.3, 632.8]], client: "a_nom", mail: "", champs: [
      L("d_rep", 1, 117.3, 137.3, 161.7, "Dumoulin Archery : représenté par", "r.nom"), L("d_qual", 1, 78.6, 156.6, 200.4, "Dumoulin Archery : qualité", "r.qualite"), L("d_mail", 1, 76.1, 176, 203, "Dumoulin Archery : e-mail", "r.mail"),
      L("a_nom", 1, 347.4, 137.3, 211.4, "Association : nom", "p.pour"), L("a_siege", 1, 381, 156.6, 177.8, "Association : siège social"), L("a_rna", 1, 399.6, 176, 159.2, "Association : RNA ou SIRET"), L("a_fed", 1, 450, 195.6, 108.8, "Association : fédération"),
      L("a_rep", 1, 402, 215.3, 156.8, "Association : représentée par"), L("a_qual", 1, 385.4, 234.6, 173.4, "Association : en qualité de"),
      L("b_j", 1, 366.5, 296.5, 22.5, "Décision du bureau : jour"), L("b_m", 1, 399.5, 296.5, 22, "Décision du bureau : mois"), L("b_a", 1, 428.5, 296.5, 45, "Décision du bureau : année"),
      L("fait_a", 3, 72, 565.9, 218, "Fait à", "r.ville"), L("fait_le", 3, 326.8, 565.9, 232, "Le", "jour"), L("s_nom", 3, 68.3, 619.4, 224.7, "Signataire Dumoulin Archery : nom", "r.nom"), L("s_cli", 3, 378.3, 619.4, 180.5, "Signataire association : nom et qualité"),
      G("signature", 3, 36.7, 640, 245, 72, "Ta signature")] },
    // « resp » et « debut » gardent leur nom de la V2 : les brouillons et les archives se reprennent sur la V3
    "ST-1": { nom: "Fiche de stage", version: "V3", pages: 3, ancres: [[1, "Nom :", 36.7, 133.8], [1, "Contact du club", 36.7, 155.5], [1, "Encadrant", 316.5, 199], [2, "Optimisation des flèches", 53.2, 418.4], [3, "Fonction", 302.5, 614.9]], client: "asso", mail: "mail", champs: [
      L("asso", 1, 71.3, 138.4, 208.3, "Nom de l'association", "p.pour"), L("contact", 1, 126.8, 160.1, 152.8, "Contact du club"), L("mail", 1, 69.8, 181.9, 209.8, "Mail du club"), L("tel", 1, 102.8, 203.6, 176.8, "Téléphone du club"),
      L("debut", 1, 365.4, 138.4, 193.8, "Date(s)", "p.dates"), L("horaires", 1, 374.4, 160.1, 184.8, "Horaires", "p.heure"), L("lieu", 1, 351.1, 181.9, 208.1, "Lieu", "p.lieu"), L("resp", 1, 382.6, 203.6, 176.6, "Encadrant", "r.nom"),
      ...ST1_DEMANDE(22.75, 15), ...ST1_SUITE],
      anciennes: { V2: { version: "V2", ancres: [[1, "Responsable du stage", 36.7, 130], [2, "Optimisation des flèches", 53.2, 418.2], [3, "Fonction", 302.4, 614.6]], mail: "", champs: [
      L("asso", 1, 153.1, 117.9, 406, "Nom de l'association", "p.pour"), L("resp", 1, 160, 139, 130.8, "Responsable du stage", "r.nom"), L("debut", 1, 385.8, 139, 173.3, "Date de début", "p.jour1"), L("mail", 1, 68, 160.1, 222.8, "Mail"), L("tel", 1, 368.7, 160.1, 190.3, "Téléphone"), L("lieu", 1, 69.2, 181.1, 489.8, "Lieu", "p.lieu"),
        ...ST1_DEMANDE(0, 16), ...ST1_SUITE] } } },
    "ST-2": { nom: "Feuille de présence", version: "V1", pages: 1, ancres: [[1, "Encadrant", 309, 154], [1, "Signature après-midi", 456, 229.5]], client: "", mail: "", champs: [
      L("nom", 1, 76.5, 135, 210, "Stage", "p.nom"), L("date", 1, 346.5, 135, 210, "Date", "p.dates"), L("lieu", 1, 69, 157.5, 217.5, "Lieu", "p.lieu"), L("enc", 1, 375, 157.5, 181.5, "Encadrant", "r.nom"),
      ...Array.from({ length: 27 }, (_, i) => i + 1).flatMap((i) => { const y = 255 + (i - 1) * 19.5, n = `Participant ${i} : `; return [L("n" + i, 1, 41, y, 108, n + "nom"), L("p" + i, 1, 153, y, 93, n + "prénom"), L("c" + i, 1, 250.5, y, 93, n + "club")]; })] },
    "ST-3": { nom: "Bilan de stage", version: "V1", pages: 1, ancres: [[1, "Nombre de participants", 39, 154], [1, "Suite conseillée", 39, 604], [1, "Signature de l'entraîneur", 324, 737.5]], client: "", mail: "", champs: [
      L("nom", 1, 76.5, 135, 210, "Stage", "p.nom"), L("date", 1, 346.5, 135, 210, "Date", "p.dates"), L("nb", 1, 166.5, 157.5, 120, "Nombre de participants", "p.nb"), L("enc", 1, 375, 157.5, 181.5, "Encadrant", "r.nom"),
      ...[["travail", "Travail réalisé"], ["forts", "Points forts"], ["ameliorer", "Points à améliorer"], ["suite", "Suite conseillée"]].map(([id, n], i) => Z(id, 1, 39, 249 + i * 126, 517.5, 22.5, 4, n)),
      L("fait_a", 1, 81, 741, 115.5, "Fait à", "r.ville"), L("fait_le", 1, 229.5, 741, 79.5, "Le", "jour"), G("signature", 1, 327, 748, 226, 30, "Ta signature")] },
    "ST-4": { nom: "Attestation de participation", version: "V1", pages: 1, ancres: [[1, "Nom et prénom", 39, 131.5], [1, "Durée", 39, 308.5], [1, "Signature de l'entraîneur", 324, 383.5]], client: "stagiaire", mail: "", champs: [
      L("stagiaire", 1, 120, 135, 436.5, "Stagiaire : nom et prénom"), L("nom", 1, 76.5, 157.5, 480, "Stage", "p.nom"), L("dates", 1, 78, 285, 478.5, "Dates", "p.dates"), L("duree", 1, 79.5, 312, 207, "Durée"), L("lieu", 1, 342, 312, 214.5, "Lieu", "p.lieu"),
      L("fait_a", 1, 81, 351, 115.5, "Fait à", "r.ville"), L("fait_le", 1, 229.5, 351, 79.5, "Le", "jour"), G("signature", 1, 327, 394, 226, 57, "Ta signature")] },
    // inscription : Cédric prépare seulement « Le stage » ; le stagiaire remplit le reste (santé, autorisations), jamais gardé ici
    "ST-5": { nom: "Formulaire d'inscription – Stage", version: "V1", pages: 2, ancres: [[1, "Contact & renseignements", 36, 337.3], [2, "Signature du stagiaire", 36, 691.4]], client: "", mail: "", calculs: [["nom2", (v) => propre(v.nom)]], champs: [
      L("nom", 1, 120.8, 261.5, 297.8, "Thème du stage", "p.nom"), L("dates", 1, 79.3, 277.3, 169.3, "Date(s)", "p.dates"), L("heures", 1, 311.7, 277.3, 134.3, "Horaires", "p.heure"), L("lieu", 1, 64.8, 308.8, 356.2, "Lieu", "p.lieu"),
      L("fin_insc", 1, 134.7, 324.5, 128.5, "Fin des inscriptions"), L("tarif", 1, 307.6, 324.5, 105.1, "Tarif"), L("nom2", 2, 74, 58.1, 175.2, "Page 2 : stage", "p.nom")] },
    "FS-1": { nom: "Fiche sécurité – Animation", version: "V6", pages: 2, ancres: [[1, "Lieu de l'événement", 39, 218.5], [2, "Fonction", 315.8, 635.1]], client: "org", mail: "", champs: [
      L("nom", 1, 150, 135, 406.5, "Nom de l'animation", "p.nom"), L("resp", 1, 113.3, 156.8, 173.3, "Responsable", "r.nom"), L("tel", 1, 372.8, 156.8, 183.8, "Téléphone", "r.tel"), L("mail", 1, 76.5, 178.5, 210, "Mail", "r.mail"), L("dates", 1, 362.3, 178.5, 194.3, "Date(s)", "p.dates"),
      L("org", 1, 213, 200.3, 73.5, "Représentant de l'organisateur"), L("nbenc", 1, 425.3, 200.3, 131.3, "Nombre d'encadrants"), L("lieu", 1, 155.3, 222, 401.3, "Lieu de l'événement", "p.lieu"),
      ...[0, 1, 2, 3, 4].map((i) => L("enc" + (i + 1), 2, 332.3, 367.6 + i * 21, 224.3, `Encadrant ${i + 1}`, i ? undefined : "r.nom")),
      L("s_nom", 2, 71.3, 617.6, 208.5, "Responsable : nom", "r.nom"), L("s_date", 2, 76.5, 638.6, 203.3, "Responsable : date", "jour"), L("o_nom", 2, 348, 617.6, 208.5, "Organisateur : nom"), L("o_fonc", 2, 374.3, 638.6, 182.3, "Organisateur : fonction"), L("o_date", 2, 353.3, 659.6, 203.3, "Organisateur : date"),
      G("signature", 2, 42, 666, 235, 108, "Ta signature")] },
    "FS-2": { nom: "Contrôle avant ouverture", version: "V6", pages: 1, ancres: [[1, "Terrain plat", 53.5, 181.5], [1, "Cibles 3D disponibles", 53.5, 533.3]], client: "", mail: "", champs: [
      L("nom", 1, 102.8, 114.8, 144.8, "Animation", "p.nom"), L("date", 1, 297, 114.8, 93, "Date", "p.jour1"), L("par", 1, 481.5, 114.8, 75, "Contrôlé par", "r.nom"),
      ...cases(1, 39, 174.8, 19.5, [["v_plat", "Terrain plat"], ["v_obst", "Pas d'obstacle derrière les cibles"], ["v_zone", "Zone interdite au public installée"], ["v_filet", "Filet de protection installé"], ["v_rub", "Rubalise"], ["v_meteo", "Conditions météo favorables"]]),
      ...cases(1, 310.5, 174.8, 19.5, [["v_acces", "Accès secours possible"], ["v_trousse", "Trousse de secours présente"], ["v_rc", "Attestation d'assurance RC professionnelle"], ["v_carte", "Carte professionnelle"], ["v_dipl", "Diplôme(s) des encadrants"]]),
      ...materiel(39, [["cibles", "Nombre de cibles"], ["arcs", "Nombre d'arcs disponibles"], ["snake", "Arcs Snake"], ["gauch", "Arcs gaucher"], ["droit", "Arcs droitier"], ["fl_deb", "Flèches au début"], ["fl_fin", "Flèches à la fin"], ["plast", "Plastrons"], ["blas", "Blasons"], ["c3d", "Cibles 3D"]]),
      ...materiel(310.5, [["repose", "Repose-arcs"], ["plots", "Plots pour flèches"], ["bras", "Protège-bras"], ["pal_g", "Palettes gaucher"], ["pal_d", "Palettes droitier"], ["barr", "Barrières de police"], ["run", "Matériel de Run-Archery"], ["barnum", "Barnum ou autre"]]),
      Z("precisions", 1, 39, 579, 517.5, 21, 10, "Précisions")] },
    "FS-3": { nom: "Bilan de l'animation", version: "V6", pages: 1, ancres: [[1, "Heure de fin", 308.7, 154], [1, "Animation", 39, 131.5]], client: "", mail: "", champs: [
      L("nom", 1, 102.8, 135, 183.8, "Animation", "p.nom"), L("date", 1, 346.5, 135, 210, "Date", "p.jour1"), L("h_deb", 1, 129, 157.5, 157.5, "Heure de début"), L("h_fin", 1, 388.5, 157.5, 168, "Heure de fin"), Z("obs", 1, 39, 252, 517.5, 22.5, 24, "Observations")] },
    "FS-4": { nom: "Déclaration d'accident", version: "V6", pages: 2, sensible: true, ancres: [[1, "Organisateur", 39, 281.1], [2, "N° de dossier", 39, 598]], client: "", mail: "", champs: [
      L("date", 1, 75, 194.6, 204.8, "Date", "p.jour1"), L("heure", 1, 80.3, 217.1, 199.5, "Heure"), L("lieu", 1, 75, 239.6, 204.8, "Lieu", "p.lieu"), L("anim", 1, 148.5, 262.1, 131.3, "Nom de l'animation", "p.nom"), L("org", 1, 117, 284.6, 162.8, "Organisateur", "p.pour"),
      L("v_nom", 1, 346.5, 194.6, 210, "Personne concernée : nom"), L("v_prenom", 1, 362.3, 217.1, 194.3, "Personne concernée : prénom"), L("v_age", 1, 346.5, 239.6, 210, "Personne concernée : âge"), L("v_tel", 1, 378, 262.1, 178.5, "Personne concernée : téléphone"), L("v_legal", 1, 483, 284.6, 73.5, "Responsable légal"),
      ...cases(1, 39, 343.8, 21, [["n_chute", "Chute"], ["n_fleche", "Blessure par flèche"], ["n_corde", "Coup de corde"], ["n_malaise", "Malaise"], ["n_autre", "Autre"]]), L("n_quoi", 1, 94.5, 437.6, 185.3, "Autre : précise"),
      ...cases(1, 315.8, 343.8, 21, [["s_aucun", "Aucun"], ["s_trousse", "Trousse de secours"], ["s_15", "Appel du 15"], ["s_18", "Appel du 18"], ["s_112", "Appel du 112"], ["s_transp", "Transport par les secours"]]),
      Z("faits", 1, 39, 557.6, 517.5, 22.5, 10, "Description des faits"), Z("faits2", 2, 39, 139.5, 517.5, 22.5, 9, "Description des faits (suite)"),
      ...[0, 1, 2].flatMap((i) => [L(`t${i}_nom`, 2, 46, 427 + i * 23, 145, `Témoin ${i + 1} : nom`), L(`t${i}_prenom`, 2, 196, 427 + i * 23, 158, `Témoin ${i + 1} : prénom`), L(`t${i}_tel`, 2, 361, 427 + i * 23, 190, `Témoin ${i + 1} : téléphone`)]),
      C("a_oui", 2, 39, 545.3, 9, "Déclaré à l'assurance : oui"), C("a_non", 2, 97.5, 545.3, 9, "Déclaré à l'assurance : non"), L("a_date", 2, 75, 579, 204.8, "Assurance : date"), L("a_num", 2, 206.3, 601.5, 73.5, "Assurance : n° de dossier"), Z("a_obs", 2, 39, 646.5, 240.8, 21, 7, "Assurance : observations"),
      L("s_nom", 2, 467.3, 555, 89.3, "Responsable de l'animation", "r.nom"), L("s_date", 2, 351.8, 579, 204.8, "Date de signature", "jour"), G("signature", 2, 316, 607, 238, 100, "Ta signature")] },
  };
  // documents utiles pour chaque type de prestation, rangés dans l'ordre où ils servent
  const PRESTATIONS = [
    ["stage", "Stage", ["ST-1", "DV-1", "CP-1", "ST-5", "ST-2", "FS-4", "ST-3", "ST-4", "FA-1"]],
    ["anim", "Animation", ["DV-1", "CP-1", "FS-1", "FS-2", "FS-4", "FS-3", "FA-1"]],
    ["cours", "Formation ou entraînement", ["DV-1", "CP-1", "ST-2", "FS-4", "FA-1"]],
    ["part", "Partenariat", ["CV-1"]],
  ];
  const ETAPES = [["Avant", ["ST-1", "DV-1", "CP-1", "CV-1", "ST-5", "FS-1"]], ["Pendant", ["ST-2", "FS-2", "FS-4"]], ["Après", ["FS-3", "ST-3", "ST-4", "FA-1"]]];
  const utiles = (type) => PRESTATIONS.find(([k]) => k === type)?.[2] || Object.keys(MODELES);
  const parEtape = (codes) => ETAPES.map(([nom, l]) => [nom, l.filter((c) => codes.includes(c))]).filter(([, l]) => l.length);
  // un modèle déposé dans une ancienne version garde ses propres emplacements
  const definition = (code, version) => ({ ...MODELES[code], ...MODELES[code]?.anciennes?.[version] });
  const NB_MODELES = Object.keys(MODELES).length;
  const REGLAGES = [["structure", "Nom de la structure", "Ex. Dumoulin Archery"], ["nom", "Ton nom", ""], ["qualite", "En qualité de", "Ex. Entraîneur"], ["adresse", "Adresse complète", ""], ["ville", "Ville (pour « Fait à »)", ""], ["siret", "SIRET", ""], ["mail", "Mail", ""], ["tel", "Téléphone", ""], ["tva", "Mention TVA", ""], ["penalites", "Pénalités de retard", ""]];

  // ---------- Outils sans affichage (testés à part) ----------
  const dateFr = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : "");
  function preremplir(code, reglages, prest, aujourdhui, version) {
    const r = reglages || {}, p = prest || {}, fin = p.fin && p.fin !== p.date ? dateFr(p.fin) : "";
    const src = { jour: dateFr(aujourdhui), "p.nom": p.nom, "p.pour": p.pour, "p.lieu": p.lieu, "p.heure": p.heure, "p.public": p.detail, "p.nb": p.nb ? String(p.nb) : "", "p.dates": fin ? `du ${dateFr(p.date)} au ${fin}` : dateFr(p.date), "p.jour1": dateFr(p.date), "p.stage": p.type === "stage", "p.anim": p.type === "anim", ...Object.fromEntries(REGLAGES.map(([k]) => ["r." + k, r[k]])) };
    return Object.fromEntries(definition(code, version).champs.filter((c) => c.pre && src[c.pre]).map((c) => [c.id, src[c.pre]]));
  }
  // devis ↔ convention : le numéro et les montants viennent du devis ; le reste complète seulement les cases vides
  const COMMUNS = ["cli_nom", "cli_adr", "cli_mail", "intitule", "dates", "lieu"];
  const rempli = (t) => !!propre(t).trim();
  // si la convention portait déjà un autre devis, ses montants partent avec lui, même quand le nouveau n'en a pas
  const memeDevis = (v, dv) => rempli(v.devis) && propre(v.devis).trim() === propre(dv.num).trim();
  const devisVersConvention = (v, dv) => ({ ...v,
    ...Object.fromEntries([["num", "devis"], ["total", "prix"], ["acompte", "acompte"], ["moyen", "moyen"]].filter(([de]) => rempli(dv[de]) || (rempli(v.devis) && (de === "total" || !memeDevis(v, dv)))).map(([de, vers]) => [vers, propre(dv[de]).trim()])),
    ...Object.fromEntries(COMMUNS.filter((k) => rempli(dv[k]) && !rempli(v[k])).map((k) => [k, dv[k]])) });
  const conventionVersDevis = (v) => Object.fromEntries([...COMMUNS, "moyen", "acompte"].filter((k) => rempli(v[k])).map((k) => [k, v[k]]));
  // coupe un texte aux largeurs données ; un mot plus long que la ligne est coupé
  function lignes(texte, largeur, mesure) {
    return propre(texte).split("\n").flatMap((par) => {
      const out = []; let l = "";
      for (let mot of par.split(" ")) {
        if (l && mesure(l + " " + mot) <= largeur) { l += " " + mot; continue; }
        if (l) { out.push(l); l = ""; }
        while (mesure(mot) > largeur && mot.length > 1) { let n = mot.length - 1; while (n > 1 && mesure(mot.slice(0, n)) > largeur) n--; out.push(mot.slice(0, n)); mot = mot.slice(n); }
        l = mot;
      }
      return [...out, l];
    });
  }
  const erreurChamp = (champ, message) => Object.assign(new Error(message), { champ: champ.id });
  async function fabriquer(code, octets, valeurs, signature, version) {
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib, M = definition(code, version), pdf = await PDFDocument.load(octets), pages = pdf.getPages(), police = await pdf.embedFont(StandardFonts.Helvetica), color = rgb(...ENCRE);
    const admis = (ch) => { try { police.encodeText(ch); return true; } catch (e) { return false; } };
    for (const c of M.champs) {
      if (c.t !== "B" && estBarre(M, valeurs, c)) continue; // section barrée : ce qui y était écrit ne sort pas
      const v = valeurs[c.id], page = pages[c.p - 1], cadre = page.getCropBox(), X = cadre.x, H = cadre.y + cadre.height; // certains PDF de Canva ne commencent pas à zéro
      if (c.t === "G") {
        if (!signature) continue;
        const img = await pdf.embedPng(signature), k = Math.min(c.w / img.width, c.h / img.height), h = img.height * k;
        page.drawImage(img, { x: X + c.x, y: H - c.y - h, width: img.width * k, height: h }); continue;
      }
      if (c.t === "B") {
        if (v !== true) continue;
        const g = X + c.x, dr = g + c.w, haut = H - c.y - c.tete, bas = H - c.y - c.h, mot = "Sans objet";
        [[haut, bas], [bas, haut]].forEach(([a, b]) => page.drawLine({ start: { x: g, y: a }, end: { x: dr, y: b }, thickness: 1.2, color }));
        page.drawText(mot, { x: dr - 14 - police.widthOfTextAtSize(mot, 11), y: H - c.y - c.tete / 2 - 4, size: 11, font: police, color: rgb(1, 1, 1) }); continue;
      }
      if (c.t === "C") {
        if (v !== true) continue;
        const t = c.c, trait = (x1, y1, x2, y2) => page.drawLine({ start: { x: X + c.x + x1 * t, y: H - c.y - y1 * t }, end: { x: X + c.x + x2 * t, y: H - c.y - y2 * t }, thickness: 1.5, color });
        trait(0.18, 0.52, 0.42, 0.78); trait(0.42, 0.78, 0.84, 0.2); continue;
      }
      const texte = propre(v).replace(c.t === "L" ? /\s*\n\s*/g : /$^/, " ").trimEnd(); if (!texte.trim()) continue;
      const refuses = [...new Set([...texte].filter((ch) => ch !== "\n" && !admis(ch)))];
      if (refuses.length) throw erreurChamp(c, `« ${c.nom} » contient un caractère que le PDF n'accepte pas : ${refuses.slice(0, 5).join(" ")}`);
      const ecrire = (s, y, size) => page.drawText(s, { x: X + c.x + 2, y: H - y + 3, size, font: police, color });
      if (c.t === "Z") {
        const l = lignes(texte, c.w - 4, (s) => police.widthOfTextAtSize(s, TAILLE));
        if (l.length > c.n) throw erreurChamp(c, `« ${c.nom} » est trop long : ${l.length} lignes pour ${c.n} places.`);
        l.forEach((s, i) => s && ecrire(s, c.y + i * c.pas, TAILLE)); continue;
      }
      const large = police.widthOfTextAtSize(texte, TAILLE), size = Math.min(TAILLE, (TAILLE * (c.w - 3)) / large);
      if (size < TAILLE_MIN) throw erreurChamp(c, `« ${c.nom} » est trop long pour la ligne.`);
      ecrire(texte, c.y, size);
    }
    pdf.setTitle(M.nom); pdf.setAuthor("Dumoulin Archery");
    return new Blob([await pdf.save()], { type: "application/pdf" });
  }
  window.CarnetDocsOutils = { MODELES, definition, recalculer, referenceSuivante, preremplir, lignes, fabriquer, estBarre, utiles, parEtape, ETAPES, devisVersConvention, conventionVersDevis };

  // ---------- Dossier Google Drive (ou tout autre dossier de l'ordinateur), retenu par le navigateur ----------
  const Drive = (() => {
    const base = () => new Promise((ok, ko) => { const r = indexedDB.open("carnet-admin-dossier", 1); r.onupgradeneeded = () => r.result.createObjectStore("d"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const op = async (mode, faire) => { const b = await base(); try { return await new Promise((ok, ko) => { const r = faire(b.transaction("d", mode).objectStore("d")); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); } finally { b.close(); } };
    const segment = (t) => String(t || "").replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80).replace(/[. ]+$/, "") || "Sans nom";
    return {
      possible: () => typeof window.showDirectoryPicker === "function",
      lire: () => op("readonly", (s) => s.get("dossier")).catch(() => null),
      async choisir() { const d = await window.showDirectoryPicker({ id: "carnet-drive", mode: "readwrite" }); await op("readwrite", (s) => s.put(d, "dossier")); return d; },
      oublier: () => op("readwrite", (s) => s.delete("dossier")),
      // à appeler tout de suite après le clic : le navigateur peut redemander l'autorisation
      async autoriser(d) { const o = { mode: "readwrite" }; return (await d.queryPermission(o)) === "granted" || (await d.requestPermission(o)) === "granted"; },
      async copier(racine, chemin, nom, blob) {
        let d = racine; for (const c of chemin) d = await d.getDirectoryHandle(segment(c), { create: true });
        const [, debut, ext] = nom.match(/^(.*?)(\.[^.]+)?$/s); let libre = nom;
        for (let i = 2; i < 100; i++) { try { await d.getFileHandle(libre); libre = `${debut} (${i})${ext || ""}`; } catch (e) { if (e.name === "NotFoundError") break; throw e; } }
        const f = await d.getFileHandle(libre, { create: true }), w = await f.createWritable();
        try { await w.write(blob); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
      },
    };
  })();

  // ---------- Affichage ----------
  window.CarnetDocsAdmin = (ctx) => {
    const { S, esc, toast, sheet, newId, render } = ctx, tous = () => S[COL] || [];
    let q = "", filtre = "", dossier; // undefined = pas encore lu
    const lireDossier = () => Drive.lire().then((d) => { dossier = d || null; if (S.tab === "remplir") render(); });
    const ecrire = (id, data) => S.db.collection(COL).doc(id).set(data), effacer = (id) => S.db.collection(COL).doc(id).delete();
    const reglages = () => tous().find((d) => d.id === "reglages") || {}, modele = (code) => tous().find((d) => d.id === "modele-" + code);
    const sansId = ({ id, ...d }) => d;
    const brouillons = () => tous().filter((d) => d.type === "brouillon").sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)), archives = () => tous().filter((d) => d.type === "archive").sort((a, b) => (b.archiveLe || 0) - (a.archiveLe || 0));
    const jour = (t) => (t ? new Date(t).toLocaleDateString("fr-FR") : ""), annee = (d) => String(new Date(d.archiveLe).getFullYear());
    const dire = (e, repli) => { console.error(e); toast(e?.champ || e?.clair ? e.message : repli); };
    const clair = (m) => Object.assign(new Error(m), { clair: true });
    async function fichier(assetId) { const r = await fetch(ctx.blobUrl({ assetId })); if (!r.ok) throw clair("Fichier introuvable : vérifie le réseau."); return r.blob(); }
    const titre = (d) => `${MODELES[d.modele]?.nom || "Document"}${d.client ? " – " + d.client : ""}`;
    const nomPdf = (code, client, prest) => ctx.nomFichier([`${code} – ${MODELES[code].nom}`, client || prest || "", ctx.todayISO()].filter(Boolean).join(" – ") + ".pdf").replace(/\s+/g, " ");

    // --- modèles déposés par Cédric
    async function verifierModele(f) {
      if (f.size > MAX_FICHIER) throw clair(`« ${f.name} » est trop gros (8 Mo maximum).`);
      await Promise.all([ctx.loadPdfJs(), ctx.loadPdfLib()]);
      let pdf; try { pdf = await window.PDFLib.PDFDocument.load(await f.arrayBuffer()); } catch (e) { throw clair(`« ${f.name} » n'est pas un PDF lisible.`); }
      pdf.getPages().forEach((p) => { const { width, height } = p.getSize(); if (Math.abs(width - LARGEUR) > 2) p.scale(LARGEUR / width, 841.89 / height); }); // Canva sort parfois du A1
      const octets = await pdf.save(), doc = await window.pdfjsLib.getDocument({ data: octets.slice(), isEvalSupported: false }).promise, textes = [];
      try { for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i), h = p.view[3]; textes.push((await p.getTextContent()).items.map((t) => ({ s: t.str, x: t.transform[4], y: h - t.transform[5] }))); } } finally { doc.destroy(); }
      const pied = textes[0].map((t) => t.s).join(" ").match(new RegExp(`\\b(${Object.keys(MODELES).join("|")})\\s*·\\s*(V\\d+)`)), code = pied?.[1], M = definition(code, pied?.[2]);
      if (!code) throw clair(`« ${f.name} » n'est pas un de tes modèles.`);
      const place = M.ancres.every(([p, s, x, y]) => textes[p - 1]?.some((t) => t.s.replace(/’/g, "'").startsWith(s) && Math.abs(t.x - x) < 5 && Math.abs(t.y - y) < 5));
      if (doc.numPages !== M.pages || !place) throw clair(`« ${f.name} » : la mise en page a changé, les cases ne tomberaient plus au bon endroit.`);
      if (octets.length > MAX_FICHIER - 1024 * 1024) throw clair(`« ${f.name} » est trop gros (7 Mo maximum).`);
      return { code, version: pied[2], blob: new Blob([octets], { type: "application/pdf" }) };
    }
    async function deposerModeles(fichiers) {
      if (!S.assets) { toast("Dépôt impossible hors connexion"); return; }
      let ok = 0; const soucis = [];
      for (const f of fichiers) {
        try {
          toast("Vérification de " + f.name + "…");
          const { code, version, blob } = await verifierModele(f), ancien = modele(code), up = await S.assets.upload(blob, { type: "application/pdf" });
          try { await ecrire("modele-" + code, { type: "modele", code, version, assetId: up.id, nomFichier: f.name, taille: blob.size, updatedAt: Date.now() }); } catch (e) { await S.assets.delete(up.id).catch(() => {}); throw e; }
          if (ancien?.assetId) await S.assets.delete(ancien.assetId).catch(console.error);
          ok++;
        } catch (e) { console.error(e); soucis.push(e.clair ? e.message : `« ${f.name} » n'a pas pu être enregistré.`); }
      }
      if (soucis.length) sheet("Modèles déposés", `<p>${ok} modèle${ok > 1 ? "s" : ""} enregistré${ok > 1 ? "s" : ""}.</p>${soucis.map((s) => `<p class="notice">⚠️ ${esc(s)}</p>`).join("")}`, { saveLabel: "D'accord", onSave: () => true });
      else toast(`${ok} modèle${ok > 1 ? "s" : ""} prêt${ok > 1 ? "s" : ""}`);
    }
    function formReglages() {
      const r = reglages();
      sheet("Mes coordonnées", `<span class="tirline">Elles se mettent toutes seules dans tes documents. Laisse vide ce que tu ne veux pas préremplir.</span>
        ${REGLAGES.map(([k, l, ex]) => `<label class="f" for="dr-${k}">${l}<input type="text" id="dr-${k}" name="${k}" maxlength="200" value="${esc(r[k] ?? "")}" placeholder="${esc(ex)}"></label>`).join("")}`, {
        onSave(fd) { const d = Object.fromEntries(REGLAGES.map(([k]) => [k, String(fd.get(k) || "").trim()])); ecrire("reglages", { type: "reglages", ...d, updatedAt: Date.now() }).then(() => toast("Coordonnées enregistrées"), (e) => dire(e, "Échec de l'enregistrement, réessaie")); },
      });
    }

    // --- archives : fichier dans l'espace privé de l'ADMIN, puis copie dans le dossier Drive s'il est choisi
    async function accesDrive() { if (dossier === undefined) dossier = (await Drive.lire()) || null; if (!dossier) return null; try { return (await Drive.autoriser(dossier)) ? dossier : null; } catch (e) { console.error(e); return null; } }
    const chemin = (d) => [annee(d), d.client || d.prestation?.nom || "Sans client"];
    async function versDrive(acces, d, blob, nom) { if (!acces) return false; try { await Drive.copier(acces, chemin(d), nom, blob); return true; } catch (e) { console.error(e); return false; } }
    async function archiver(base, blob, nom, acces) {
      if (!S.assets) throw clair("Archivage impossible hors connexion.");
      const up = await S.assets.upload(blob, { type: "application/pdf" }), id = newId(COL);
      const d = { ...base, type: "archive", assetId: up.id, nomFichier: nom, taille: blob.size, archiveLe: Date.now(), drive: false, envoyeLe: null, envoyeA: "" };
      try { await ecrire(id, d); } catch (e) { await S.assets.delete(up.id).catch(() => {}); throw e; }
      if (!(await versDrive(acces, d, blob, nom))) return { id, ...d };
      await maj(id, { drive: true }).catch(console.error); return { id, ...d, drive: true };
    }
    const maj = (id, data) => S.db.collection(COL).doc(id).update(data);
    async function copierManquants() {
      const acces = await accesDrive(); if (!acces) { toast("Choisis d'abord ton dossier Drive, et autorise l'accès"); return; }
      const l = archives().filter((d) => !d.drive || (d.signe && !d.signe.drive)); let n = 0;
      toast("Copie en cours…");
      for (const d of l) {
        try {
          const ok = d.drive || (await versDrive(acces, d, await fichier(d.assetId), d.nomFichier)), okS = !d.signe || d.signe.drive || (await versDrive(acces, d, await fichier(d.signe.assetId), d.signe.nom));
          await maj(d.id, { drive: ok, ...(d.signe ? { signe: { ...d.signe, drive: okS } } : {}) }); if (ok && okS) n++;
        } catch (e) { console.error(e); }
      }
      toast(n === l.length ? "Tout est dans ton Drive" : `${n} sur ${l.length} copiés : réessaie pour le reste`);
    }
    function envoyer(d, blob) {
      const r = reglages(), M = MODELES[d.modele], le = d.prestation?.nom ? ` pour « ${d.prestation.nom} »` : "";
      ctx.formMail("doc/" + (d.id || newId(COL)), { a: d.mail || "", cc: "", sujet: `${M.nom}${d.prestation?.nom ? " – " + d.prestation.nom : ""}`, texte: `Bonjour,\n\nTu trouveras en pièce jointe le document « ${M.nom} »${le}.\n\nCordialement,\n${[r.nom, r.structure].filter(Boolean).join("\n")}`.replace("Tu trouveras", "Vous trouverez"),
        titre: "Envoyer le document", pieces: [{ nom: d.nomFichier, blob }], apres: (m) => { if (d.id) maj(d.id, { envoyeLe: Date.now(), envoyeA: m.a }).catch((e) => dire(e, "Message parti, mais l'archive n'a pas noté l'envoi")); } });
    }
    async function ajouterSigne(d, f) {
      const ext = { "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png" }[f.type]; if (!ext) { toast("Choisis un PDF ou une photo (JPG, PNG)"); return; }
      if (f.size > MAX_FICHIER) { toast("Fichier trop gros (8 Mo maximum)"); return; }
      if (!S.assets) { toast("Dépôt impossible hors connexion"); return; }
      const acces = await accesDrive(), nom = d.nomFichier.replace(/\.pdf$/i, "") + " – signé" + ext, up = await S.assets.upload(f, { type: f.type }), drive = await versDrive(acces, d, f, nom);
      try { await maj(d.id, { signe: { assetId: up.id, nom, type: f.type, taille: f.size, drive, le: Date.now() } }); } catch (e) { await S.assets.delete(up.id).catch(() => {}); throw e; }
      if (d.signe?.assetId) await S.assets.delete(d.signe.assetId).catch(console.error);
      toast(acces && !drive ? "Version signée archivée, mais la copie Drive reste à faire" : drive || !dossier ? "Version signée archivée" : "Version signée archivée. Touche « Copier le document manquant » pour le Drive");
    }
    function confirmer(titreF, texte, bouton, faire) { sheet(titreF, `<p>${texte}</p>`, { saveLabel: bouton, onSave: () => { faire().catch((e) => dire(e, "La suppression a échoué, réessaie")); } }); }
    async function voir(assetId, nom, type) { const b = await fichier(assetId); ctx.visionneuse(URL.createObjectURL(new Blob([b], { type })), nom, type); }

    // --- signature à la souris ou au doigt ; elle n'est pas gardée après la fermeture de la page
    let maSignature = null;
    function signer(parent) {
      return new Promise((fin) => {
        const d = document.createElement("dialog"); d.setAttribute("aria-label", "Ta signature"); d.className = "dr-sign";
        d.innerHTML = `<b>Signe dans le cadre</b><canvas width="1200" height="400" aria-label="Cadre de signature"></canvas><div class="bar"><button type="button" class="btn" data-x="vider">Effacer</button>${maSignature ? `<button type="button" class="btn" data-x="garder">Reprendre ma dernière signature</button>` : ""}<span class="grow"></span><button type="button" class="btn" data-x="non">Annuler</button><button type="button" class="btn primary" data-x="oui">Valider</button></div>`;
        const cv = d.querySelector("canvas"), g = cv.getContext("2d"); let trace = false, boite = null, rendu;
        const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height]; };
        const etendre = ([x, y]) => { boite = boite ? [Math.min(boite[0], x), Math.min(boite[1], y), Math.max(boite[2], x), Math.max(boite[3], y)] : [x, y, x, y]; };
        g.lineWidth = 6; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#122a6b";
        cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); trace = true; const p = pt(e); g.beginPath(); g.moveTo(...p); g.lineTo(...p); g.stroke(); etendre(p); });
        cv.addEventListener("pointermove", (e) => { if (!trace) return; const p = pt(e); g.lineTo(...p); g.stroke(); etendre(p); });
        ["pointerup", "pointercancel"].forEach((n) => cv.addEventListener(n, () => { trace = false; }));
        d.addEventListener("click", (e) => {
          const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
          if (x === "vider") { g.clearRect(0, 0, cv.width, cv.height); boite = null; return; }
          if (x === "garder") rendu = maSignature;
          if (x === "oui") {
            if (!boite || (boite[2] - boite[0] < 20 && boite[3] - boite[1] < 20)) { d.querySelector("b").textContent = "Signe d'abord dans le cadre"; return; }
            const m = 8, [x1, y1, x2, y2] = [Math.max(0, boite[0] - m), Math.max(0, boite[1] - m), Math.min(cv.width, boite[2] + m), Math.min(cv.height, boite[3] + m)], c = document.createElement("canvas"); c.width = Math.ceil(x2 - x1); c.height = Math.ceil(y2 - y1);
            c.getContext("2d").drawImage(cv, -x1, -y1); rendu = maSignature = c.toDataURL("image/png");
          }
          d.close();
        });
        d.addEventListener("close", () => { d.remove(); fin(rendu); }); parent.append(d); d.showModal();
      });
    }

    // --- remplir directement sur le document
    let ouverture = false;
    async function ouvrir(code, depart) {
      if (ouverture || (!depart.dessus && document.querySelector(".dr-ed[open]"))) return;
      ouverture = true; try { await ouvrirEditeur(code, depart); } finally { ouverture = false; }
    }
    async function ouvrirEditeur(code, depart) {
      const mod = modele(code), M = definition(code, mod?.version); if (!mod) { toast("Dépose d'abord ce modèle"); return; }
      let octets; toast("Ouverture du document…");
      try { [octets] = await Promise.all([fichier(mod.assetId).then((b) => b.arrayBuffer()), ctx.loadPdfJs(), ctx.loadPdfLib()]); } catch (e) { if (depart.dessus) throw e; dire(e, "Le document ne s'ouvre pas : vérifie le réseau"); return; }
      const v = { ...depart.valeurs }; let id = depart.id || null, signature = null, change = false, occupe = false, enregistre = false;
      const d = document.createElement("dialog"); d.className = "dr-ed"; d.setAttribute("aria-label", M.nom);
      const pc = (n) => ((n / LARGEUR) * 100).toFixed(3), champ = (c) => {
        const pos = (x, y, w, h) => `left:${pc(x)}cqw;top:${pc(y)}cqw;width:${pc(w)}cqw;height:${pc(h)}cqw`, n = `data-c="${c.id}" aria-label="${esc(c.nom)}" title="${esc(c.nom)}"`;
        if (c.t === "B") return `<div class="dr-b" data-section="${c.id}" style="${pos(c.x, c.y, c.w, c.h)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style="top:${pc(c.tete)}cqw;height:${pc(c.h - c.tete)}cqw"><path d="M0 0L100 100M0 100L100 0" vector-effect="non-scaling-stroke"/></svg><button type="button" data-barre="${c.id}" aria-label="Barrer la section ${esc(c.nom)}" style="height:${pc(c.tete - 8)}cqw;top:${pc(4)}cqw"></button></div>`;
        if (c.t === "C") return `<input type="checkbox" ${n} ${v[c.id] === true ? "checked" : ""} style="${pos(c.x - 1, c.y - 1, c.c + 2, c.c + 2)}">`;
        if (c.t === "G") return `<button type="button" class="dr-g" data-signer style="${pos(c.x, c.y, c.w, c.h)}">✍ Signer ici</button>`;
        if (c.t === "Z") return `<textarea ${n} spellcheck="${!M.sensible}" style="${pos(c.x, c.y - 6.5 - c.pas / 2, c.w, c.n * c.pas)};line-height:${pc(c.pas)}cqw">\n${esc(v[c.id] ?? "")}</textarea>`;
        return `<input type="text" ${n} autocomplete="off" spellcheck="${!M.sensible}" style="${pos(c.x, c.y - 13, c.w, 13)}" value="${esc(v[c.id] ?? "")}">`;
      };
      d.innerHTML = `<div class="dr-tete"><b>${esc(M.nom)}</b><span class="dr-info" role="status"></span><span class="grow"></span>${M.sensible ? "" : `<button type="button" class="btn" data-f="brouillon">Enregistrer le brouillon</button>`}${M.avecDevis ? `<button type="button" class="btn" data-f="devis">🧾 Devis</button>` : ""}<button type="button" class="btn" data-f="apercu">👁 Aperçu</button><button type="button" class="btn" data-f="garder">${M.sensible ? "⬇ Télécharger" : "📁 Archiver"}</button>${depart.dessus ? "" : `<button type="button" class="btn primary" data-f="mail">✉️ ${M.sensible ? "Télécharger" : "Archiver"} et envoyer</button>`}<button type="button" class="btn${depart.dessus ? " primary" : ""}" data-f="fermer">${depart.dessus ? "Revenir à la convention" : "Fermer"}</button></div>
        ${M.sensible ? `<p class="dr-note">Informations sensibles : rien n'est enregistré en ligne. Télécharge le PDF avant de fermer. Si tu l'envoies par mail, une copie reste dans tes messages envoyés.</p>` : ""}
        <div class="dr-pages">${Array.from({ length: M.pages }, (_, i) => `<div class="dr-page"><canvas></canvas>${M.champs.filter((c) => c.p === i + 1).map(champ).join("")}</div>`).join("")}</div>`;
      const info = (t, ko) => { const i = d.querySelector(".dr-info"); i.textContent = t; i.classList.toggle("ko", !!ko); };
      const partir = (e) => { if (change) { e.preventDefault(); e.returnValue = ""; } };
      function calculer(avant, id) {
        const apres = recalculer(M.calculs, avant, v, id);
        M.calculs.forEach(([k]) => { if (apres[k] === v[k]) return; v[k] = apres[k]; const n = d.querySelector(`[data-c="${k}"]`); n.value = apres[k]; n.classList.remove("ko"); });
      }
      function montrerBarres() {
        M.champs.forEach((c) => {
          if (c.t !== "B") { const n = d.querySelector(`[data-c="${c.id}"]`); if (n) n.hidden = estBarre(M, v, c); return; }
          const oui = v[c.id] === true, n = d.querySelector(`[data-section="${c.id}"]`), b = n.querySelector("button");
          n.classList.toggle("oui", oui); b.textContent = oui ? "Rétablir" : "Barrer"; b.setAttribute("aria-pressed", String(oui));
        });
      }
      function reprendreDevis(dv) {
        const apres = devisVersConvention(v, dv);
        Object.keys(apres).forEach((k) => { if (apres[k] === v[k]) return; v[k] = apres[k]; change = true; const n = d.querySelector(`[data-c="${k}"]`); n.value = apres[k]; n.classList.remove("ko"); });
        info(`Devis ${propre(dv.num).trim() || "sans numéro"} repris dans la convention.${estBarre(M, v, M.champs.find((c) => c.id === "devis")) ? " Attention : la section du prix est barrée." : ""}`);
      }
      async function devis() {
        const choix = await choisirDevis(d, v); if (!choix) return;
        if (choix.reprendre) { reprendreDevis(choix.reprendre.valeurs); return; }
        if (!modele("DV-1")) throw clair("Dépose d'abord le modèle du devis (DV-1) dans l'onglet « Modèles et archives ».");
        const b = choix.brouillon;
        await ouvrir("DV-1", { ...(b || { valeurs: avecNumero("DV-1", { ...preremplir("DV-1", reglages(), null, ctx.todayISO()), ...conventionVersDevis(v) }), prestation: depart.prestation || null }), dessus: true,
          fini: (dv) => { if (!b || memeDevis(v, dv)) reprendreDevis(dv); else info("Devis enregistré. Pour l'utiliser ici, touche « 🧾 Devis » puis « Reprendre dans la convention »."); } });
      }
      const longueur = (t) => { if (t.tagName === "TEXTAREA") t.classList.toggle("ko", t.scrollHeight > t.clientHeight + 4); };
      const base = () => ({ modele: code, client: propre(v[M.client]).trim().slice(0, 120), mail: propre(v[M.mail]).trim().slice(0, 250), valeurs: { ...v }, prestation: depart.prestation || null, createdAt: depart.createdAt || Date.now(), updatedAt: Date.now() });
      async function brouillon() { const nid = id || newId(COL); await ecrire(nid, { ...base(), type: "brouillon" }); id = nid; change = false; enregistre = true; }
      const pdf = () => fabriquer(code, octets.slice(0), v, signature, mod.version);
      function montrerErreur(e, repli) {
        console.error(e); info(e.champ || e.clair ? e.message : repli, true);
        const n = e.champ && d.querySelector(`[data-c="${e.champ}"]`); if (n) { n.classList.add("ko"); n.focus(); n.scrollIntoView({ block: "center" }); }
      }
      async function terminer(mail) {
        const acces = M.sensible ? null : await accesDrive(), blob = await pdf(), b = base(), nom = nomPdf(code, b.client, M.sensible ? "" : b.prestation?.nom || propre(v.nom).trim());
        if (blob.size > MAX_FICHIER) throw clair("Ce document est trop gros pour être envoyé.");
        if (M.sensible) { const u = URL.createObjectURL(blob); ctx.telecharger(u, nom); setTimeout(() => URL.revokeObjectURL(u), 60000); change = false; if (!mail) { info("PDF téléchargé sur ton ordinateur."); return; } d.close(); envoyer({ ...b, nomFichier: nom }, blob); return; }
        const a = await archiver(b, blob, nom, acces); change = false; enregistre = true;
        if (id) await effacer(id).catch(console.error); // le brouillon est devenu une archive
        d.close(); toast(a.drive ? "Archivé, avec une copie dans ton Drive" : dossier ? "Archivé, mais la copie Drive reste à faire" : "Archivé");
        if (mail) envoyer(a, blob);
      }
      async function fermer() {
        if (change && M.sensible && d.dataset.sur !== "1") { d.dataset.sur = "1"; info("Rien n'est enregistré : télécharge d'abord, ou touche encore « Fermer » pour tout effacer.", true); return; }
        if (change && !M.sensible) { await brouillon(); toast("Brouillon enregistré"); }
        change = false; d.close();
      }
      d.addEventListener("input", (e) => { const n = e.target.closest("[data-c]"); if (!n) return; const avant = { ...v }; v[n.dataset.c] = n.type === "checkbox" ? n.checked : n.value; change = true; if (M.calculs) calculer(avant, n.dataset.c); d.dataset.sur = ""; n.classList.remove("ko"); longueur(n); });
      // Chrome ferme de force au deuxième Échap : on prend la touche avant lui
      d.addEventListener("keydown", (e) => { if (e.key !== "Escape" || e.target.closest("dialog") !== d) return; e.preventDefault(); if (!occupe) agir("fermer"); });
      d.addEventListener("cancel", (e) => { if (e.target !== d) return; e.preventDefault(); if (!occupe) agir("fermer"); });
      async function agir(f) {
        if (occupe) return; occupe = true; d.classList.add("occupe"); info(f === "fermer" ? "" : "Un instant…");
        try {
          if (f === "signer") { const s = await signer(d); if (s) { signature = s; change = true; const b = d.querySelector("[data-signer]"); b.innerHTML = `<img src="${s}" alt="Ta signature">`; } info(""); }
          if (f === "brouillon") { await brouillon(); info(signature ? "Brouillon enregistré. La signature, elle, sera à refaire." : "Brouillon enregistré."); }
          if (f === "apercu") { const b = await pdf(); info(""); ctx.visionneuse(URL.createObjectURL(b), nomPdf(code, propre(v[M.client]).trim()), "application/pdf"); }
          if (f === "devis") { info(""); await devis(); }
          if (f === "garder") await terminer(false);
          if (f === "mail") await terminer(true);
          if (f === "fermer") await fermer();
        } catch (e) { montrerErreur(e, "Ça n'a pas marché : vérifie le réseau et réessaie. Rien n'est perdu."); }
        finally { occupe = false; d.classList.remove("occupe"); }
      }
      d.addEventListener("click", (e) => { const id = e.target.closest("dialog") === d && !occupe && e.target.closest("[data-barre]")?.dataset.barre; if (!id) return; v[id] = v[id] !== true; change = true; d.dataset.sur = ""; montrerBarres(); });
      d.addEventListener("click", (e) => { if (e.target.closest("dialog") !== d) return; const f = e.target.closest("[data-f]")?.dataset.f || (e.target.closest("[data-signer]") ? "signer" : ""); if (f) agir(f); });
      addEventListener("beforeunload", partir);
      d.addEventListener("close", (e) => { if (e.target !== d) return; removeEventListener("beforeunload", partir); d.remove(); if (enregistre) depart.fini?.({ ...v }); });
      document.body.append(d); d.showModal(); ouverture = false; montrerBarres(); d.querySelectorAll("textarea").forEach(longueur);
      try {
        const tache = window.pdfjsLib.getDocument({ data: new Uint8Array(octets.slice(0)), isEvalSupported: false }); d.addEventListener("close", (e) => { if (e.target === d) tache.destroy().catch(() => {}); });
        const doc = await tache.promise, cv = d.querySelectorAll(".dr-page > canvas");
        await Promise.all([...cv].map(async (c, i) => { const p = await doc.getPage(i + 1), vp = p.getViewport({ scale: 1800 / p.getViewport({ scale: 1 }).width }); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; }));
      } catch (e) { if (d.open) montrerErreur(e, "Le document ne s'affiche pas : ferme et réessaie."); }
    }
    // depuis la convention : ses devis d'abord (même numéro, puis même client), et la possibilité d'en faire un
    function choisirDevis(parent, v) {
      const cle = (t) => propre(t).trim().toLowerCase(), rang = (x) => (rempli(v.devis) && cle(x.valeurs?.num) === cle(v.devis) ? 0 : rempli(v.cli_nom) && cle(x.client) === cle(v.cli_nom) ? 1 : 2);
      const l = [...brouillons(), ...archives()].filter((x) => x.modele === "DV-1").sort((a, b) => rang(a) - rang(b));
      return new Promise((fin) => {
        const d = document.createElement("dialog"); d.className = "dr-sign dr-devis"; d.setAttribute("aria-label", "Devis"); let rendu = null;
        d.innerHTML = `<b>Devis de cette convention</b>${l.length ? `<div class="list">${l.map((x) => `<div class="row" style="flex-wrap:wrap"><span class="main"><span class="t">${esc(propre(x.valeurs?.num).trim() || "Sans numéro")}${x.client ? " – " + esc(x.client) : ""}${rang(x) === 0 ? ` <span class="tag">Noté sur la convention</span>` : ""}</span><span class="m">${esc([x.valeurs?.intitule, x.valeurs?.total, x.type === "brouillon" ? "brouillon" : "archivé le " + jour(x.archiveLe)].filter(Boolean).join(" · "))}</span></span>
          <button type="button" class="btn" data-x="${x.type === "brouillon" ? "brouillon" : "voir"}" data-id="${esc(x.id)}">${x.type === "brouillon" ? "✏️ Modifier" : "👁 Ouvrir"}</button><button type="button" class="btn primary" data-x="reprendre" data-id="${esc(x.id)}">Reprendre dans la convention</button></div>`).join("")}</div>` : `<p class="notice">Aucun devis pour le moment.</p>`}
          <p class="dr-info ko" role="status"></p><div class="bar"><button type="button" class="btn${l.length ? "" : " primary"}" data-x="neuf">＋ Nouveau devis</button><span class="grow"></span><button type="button" class="btn" data-x="non">Annuler</button></div>`;
        d.addEventListener("click", (e) => {
          const b = e.target.closest("[data-x]"); if (!b) return; const x = b.dataset.x, choisi = l.find((y) => y.id === b.dataset.id);
          if (x === "voir") { voir(choisi.assetId, choisi.nomFichier, "application/pdf").catch((err) => { console.error(err); d.querySelector(".dr-info").textContent = "Le devis ne s'ouvre pas : vérifie le réseau."; }); return; }
          if (x !== "non") rendu = { [x]: choisi || true }; d.close();
        });
        d.addEventListener("close", (e) => { if (e.target !== d) return; d.remove(); fin(rendu); }); parent.append(d); d.showModal();
      });
    }
    // devis et factures : référence proposée, à changer si besoin
    function avecNumero(code, valeurs) {
      const { numero: c, lettre } = MODELES[code]; if (!c) return valeurs;
      return { ...valeurs, [c]: referenceSuivante(lettre, ctx.todayISO().slice(0, 4), [...brouillons(), ...archives()].filter((x) => x.modele === code).map((x) => x.valeurs?.[c])) };
    }
    const neuf = (code, prest = null) => ouvrir(code, { neuf: true, valeurs: avecNumero(code, preremplir(code, reglages(), prest, ctx.todayISO(), modele(code)?.version)), prestation: prest ? { type: prest.type, id: prest.id || "", nom: prest.nom || "", date: prest.date || "" } : null });
    // devis → facture : même client, même détail, n° du devis noté ; la facture garde sa propre suite de numéros.
    // L'acompte n'est pas repris : sur le devis il est demandé, pas forcément versé.
    const facturesDe = (d) => { const n = propre(d.valeurs?.num).trim(); return n ? [...brouillons(), ...archives()].filter((x) => x.modele === "FA-1" && propre(x.valeurs?.devis).trim() === n) : []; };
    function facturer(d) {
      const propres = ["num", "date", "acompte"], repris = MODELES["FA-1"].champs.map((c) => c.id).filter((id) => !propres.includes(id) && propre(d.valeurs[id]).trim());
      const ouvrirFacture = () => ouvrir("FA-1", { neuf: true, prestation: d.prestation || null, valeurs: avecNumero("FA-1", { ...preremplir("FA-1", reglages(), null, ctx.todayISO()), ...Object.fromEntries(repris.map((id) => [id, d.valeurs[id]])), devis: propre(d.valeurs.num).trim() }) });
      const lancer = () => (modele("FA-1") ? ouvrirFacture() : demanderModele("FA-1", ouvrirFacture)), deja = facturesDe(d);
      if (!deja.length) return lancer();
      const nums = deja.map((x) => (propre(x.valeurs.num).trim() || "sans numéro") + (x.type === "brouillon" ? " (brouillon)" : "")).join(", ");
      sheet("Devis déjà facturé", `<p>Ce devis a déjà ${deja.length > 1 ? "des factures" : "une facture"} : ${esc(nums)}.</p><p class="notice">Continue seulement s'il faut une facture de plus.</p>`, { saveLabel: "Faire une autre facture", onSave: () => { setTimeout(lancer); } });
    }
    // sur la page d'une animation : ses brouillons à reprendre, puis ses documents archivés
    function docsDe(type, id) {
      const siens = (l) => l.filter((d) => d.prestation?.id && d.prestation.type === type && d.prestation.id === id), B = siens(brouillons()), A = siens(archives());
      const ligne = (d, quand, action, libelle) => `<div class="row"><span class="main"><span class="t">${esc(titre(d))}</span><span class="m">${esc(quand)}</span></span><button type="button" class="btn${action === "reprendre" ? " primary" : ""}" data-dr="${action}" data-id="${esc(d.id)}">${libelle}</button></div>`;
      return (B.length ? `<h4 class="dr-etape">📝 Brouillons</h4><div class="list">${B.map((d) => ligne(d, "modifié le " + jour(d.updatedAt), "reprendre", "Reprendre")).join("")}</div>` : "")
        + (A.length ? `<h4 class="dr-etape">📁 Documents archivés</h4><div class="list">${A.map((d) => ligne(d, "archivé le " + jour(d.archiveLe), "voir", "👁 Ouvrir")).join("")}</div>` : "");
    }
    // depuis un stage ou une animation : quel document ?
    function choisir(prest) {
      const deposes = Object.keys(MODELES).filter(modele), utile = utiles(prest.type), autres = deposes.filter((c) => !utile.includes(c)), manque = utile.filter((c) => !modele(c));
      const liste = (codes) => parEtape(codes).map(([nom, l]) => `<h4 class="dr-etape">${nom}</h4><div class="list">${l.map((c) => `<button type="button" class="row" data-dr-pour="${c}"><span class="main"><span class="t">${esc(MODELES[c].nom)}</span><span class="m">${c}</span></span></button>`).join("")}</div>`).join("");
      sheet("Documents pour « " + prest.nom + " »", `${liste(deposes.filter((c) => utile.includes(c)))}${autres.length ? `<details><summary>Autres documents (${autres.length})</summary>${liste(autres)}</details>` : ""}${manque.length ? `<p class="notice">${deposes.length ? "Il manque des modèles" : "Dépose d'abord tes modèles"} dans l'onglet « 📁 Modèles et archives ».</p>` : ""}`, { saveLabel: "Ouvrir l'onglet", onSave: () => { filtre = PRESTATIONS.some(([k]) => k === prest.type) ? prest.type : ""; ctx.go("remplir"); } });
      document.querySelectorAll("#sheet [data-dr-pour]").forEach((b) => b.addEventListener("click", () => { document.querySelector("#sheet .acts [data-close]").click(); remplirPour(prest, b.dataset.drPour); }));
    }

    // --- page d'un stage : ses documents dans l'ordre, où en est chacun, et la prochaine chose à faire
    let courante = null; // prestation affichée
    function suivi(p) {
      const siens = [...brouillons(), ...archives()].filter((d) => MODELES[d.modele] && d.prestation?.id && d.prestation.type === p.type && d.prestation.id === p.id);
      const finie = !!p.fin && p.fin < ctx.todayISO(), codes = [...new Set([...utiles(p.type), ...siens.map((d) => d.modele)])];
      const etapes = parEtape(codes).map(([nom, l]) => [nom, l.map((code) => ({ code, docs: siens.filter((d) => d.modele === code), non: (p.docsNon || []).includes(code) }))]);
      const manque = (x) => !x.docs.length && !x.non && !MODELES[x.code].sensible, aFaire = etapes.filter(([nom]) => (nom === "Après") === finie).flatMap(([, l]) => l).find(manque);
      const bilan = !finie ? "Tout est prêt pour le stage" : etapes.some(([, l]) => l.some(manque)) ? "Plus rien à faire après le stage" : "Tout est fait";
      return { etapes, bilan, finie, commence: siens.length > 0, brouillon: siens.find((d) => d.type === "brouillon"), aFaire };
    }
    const etat = (d) => (d.type === "brouillon" ? ["cours", "Brouillon"] : ["ok", d.signe ? "Signé" : d.envoyeLe ? "Envoyé" : "Archivé"]);
    const boutonRemplir = (code, classe = "btn") => `<button type="button" class="${classe}" data-dr="remplir" data-code="${code}">Remplir</button>`;
    function ligneDoc(d) {
      const [classe, mot] = etat(d), M = MODELES[d.modele], quand = d.type === "brouillon" ? "modifié le " + jour(d.updatedAt) : d.envoyeLe ? `envoyé le ${jour(d.envoyeLe)} à ${d.envoyeA}` : "archivé le " + jour(d.archiveLe);
      return `<div class="row"><span class="main"><span class="t">${esc(M.nom)}</span><span class="m">${esc([M.numero && d.valeurs?.num ? "n° " + d.valeurs.num : "", quand].filter(Boolean).join(" · "))}</span></span><span class="dr-et ${classe}">${mot}</span>
        <button type="button" class="btn" data-dr="${d.type === "brouillon" ? "reprendre" : "voir"}" data-id="${esc(d.id)}">${d.type === "brouillon" ? "Reprendre" : "Ouvrir"}</button><button type="button" class="btn ghost" data-dr="plus" data-id="${esc(d.id)}" aria-label="Autres actions : ${esc(M.nom)}">⋯</button></div>`;
    }
    function ligneVide({ code }) {
      const M = MODELES[code];
      return `<div class="row"><span class="main"><span class="t">${esc(M.nom)}</span>${M.sensible ? `<span class="m">Jamais enregistrée en ligne</span>` : ""}</span><span class="dr-et">${M.sensible ? "Si accident" : "À faire"}</span>${boutonRemplir(code)}${M.sensible ? "" : `<button type="button" class="btn ghost" data-dr="pas-besoin" data-code="${code}" aria-label="Pas besoin : ${esc(M.nom)}">Pas besoin</button>`}</div>`;
    }
    function page(p) {
      courante = p; if (!S.loaded.docsRemplis) return `<p class="notice">Chargement…</p>`;
      const { etapes, bilan, brouillon, aFaire } = suivi(p), inutiles = etapes.flatMap(([, l]) => l).filter((x) => x.non && !x.docs.length);
      const suivant = brouillon ? [`Terminer : ${MODELES[brouillon.modele].nom}`, `<button type="button" class="btn primary" data-dr="reprendre" data-id="${esc(brouillon.id)}">Reprendre</button>`]
        : aFaire ? [`Remplir : ${MODELES[aFaire.code].nom}`, boutonRemplir(aFaire.code, "btn primary")] : ["✅ " + bilan, ""];
      return `<div class="dr-page-st">${p.statut === "annule" ? "" : `<div class="card dr-suite"><span class="grow"><span class="tirline" style="margin:0">À faire maintenant</span><b>${esc(suivant[0])}</b></span>${suivant[1]}</div>`}
        ${etapes.map(([nom, l]) => [nom, l.filter((x) => x.docs.length || !x.non)]).filter(([, l]) => l.length).map(([nom, l]) => `<h2 class="sec">${nom}</h2><div class="list">${l.map((x) => (x.docs.length ? x.docs.map(ligneDoc).join("") : ligneVide(x))).join("")}</div>`).join("")}
        <div class="bar"><button type="button" class="btn" data-dr="autre">+ Autre document</button></div>
        ${inutiles.length ? `<details class="an-reg"><summary>Pas besoin (${inutiles.length})</summary><div class="list">${inutiles.map((x) => `<div class="row"><span class="main"><span class="t">${esc(MODELES[x.code].nom)}</span></span><button type="button" class="btn" data-dr="besoin" data-code="${x.code}" aria-label="Remettre dans la liste : ${esc(MODELES[x.code].nom)}">Remettre</button></div>`).join("")}</div></details>` : ""}</div>`;
    }
    // dans la liste des prestations ; un stage passé sans aucun document ne réclame rien
    function suite(p) {
      if (!S.loaded.docsRemplis) return "";
      const { bilan, finie, commence, brouillon, aFaire } = suivi(p); if (!brouillon && (p.statut === "annule" || (finie && !commence))) return "";
      return brouillon ? `📝 À terminer : ${esc(MODELES[brouillon.modele].nom)}` : aFaire ? `➜ À faire : ${esc(MODELES[aFaire.code].nom)}` : `✅ ${bilan}`;
    }
    // la facture d'une prestation reprend son devis s'il y en a un
    function remplirPour(p, code) {
      const devis = code === "FA-1" && archives().find((d) => d.modele === "DV-1" && d.prestation?.type === p.type && d.prestation.id === p.id);
      if (devis) return facturer(devis);
      return modele(code) ? neuf(code, p) : demanderModele(code, () => neuf(code, p));
    }
    const pasBesoin = (p, code, non) => ctx.patch("stages", p.id, { docsNon: [...(p.docsNon || []).filter((c) => c !== code), ...(non ? [code] : [])] });
    function plus(d) {
      sheet(MODELES[d.modele].nom, d.type === "brouillon" ? `<div class="bar"><button type="button" class="btn danger" data-dr="supprimer" data-id="${esc(d.id)}">Supprimer ce brouillon</button></div>` : `<div class="list">${ligneArchive(d)}</div>`, { saveLabel: "Fermer", onSave: () => true });
      document.querySelectorAll("#sheet [data-dr]").forEach((b) => b.addEventListener("click", () => document.querySelector("#sheet .acts [data-close]").click()));
    }

    // modèle pas encore déposé : on le demande, puis le document s'ouvre tout seul
    function demanderModele(code, suite = () => neuf(code)) {
      sheet(MODELES[code].nom, `<p>Pour remplir ce document, l'ADMIN a besoin de ton PDF vide, une seule fois.</p><p class="notice">Choisis « ${esc(code)} – ${esc(MODELES[code].nom)} » dans tes Téléchargements. Tu peux en prendre plusieurs d'un coup, avec Ctrl appuyé.</p>`, {
        saveLabel: "Choisir le PDF",
        onSave() { parcourir("application/pdf,.pdf", true, async (l) => { await deposerModeles(l); if (modele(code) && !document.querySelector("#sheet form")) suite(); }); },
      });
    }

    // --- onglet
    const ligneArchive = (d) => `<div class="row" style="flex-wrap:wrap"><span class="main"><span class="t">${esc(titre(d))}${d.signe ? ` <span class="tag">Signé</span>` : ""}${d.modele === "DV-1" && facturesDe(d).some((x) => x.type === "archive") ? ` <span class="tag">Facturé</span>` : ""}</span>
      <span class="m">${esc([MODELES[d.modele]?.numero && d.valeurs?.num ? "n° " + d.valeurs.num : "", d.prestation?.nom, "archivé le " + jour(d.archiveLe), d.envoyeLe ? `envoyé le ${jour(d.envoyeLe)} à ${d.envoyeA}` : "pas envoyé d'ici", d.drive ? "copie dans Drive" : ""].filter(Boolean).join(" · "))}</span></span>
      <span class="bar" style="flex-wrap:wrap"><button type="button" class="btn" data-dr="voir" data-id="${esc(d.id)}">👁 Ouvrir</button>${d.signe ? `<button type="button" class="btn" data-dr="voir-signe" data-id="${esc(d.id)}">👁 Signé</button>` : ""}<button type="button" class="btn" data-dr="envoyer" data-id="${esc(d.id)}">✉️ Envoyer</button><button type="button" class="btn" data-dr="refaire" data-id="${esc(d.id)}">⧉ Refaire</button>${d.modele === "DV-1" ? `<button type="button" class="btn" data-dr="facturer" data-id="${esc(d.id)}">🧾 Faire la facture</button>` : ""}<button type="button" class="btn" data-dr="signe" data-id="${esc(d.id)}">📎 ${d.signe ? "Remplacer le signé" : "Ajouter le signé"}</button><button type="button" class="btn ghost" data-dr="supprimer" data-id="${esc(d.id)}" aria-label="Supprimer ${esc(titre(d))}">🗑</button></span></div>`;
    function listeArchives() {
      const cle = (t) => String(t).toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""), mots = cle(q).split(/\s+/).filter(Boolean), l = archives().filter((d) => { const t = cle([titre(d), d.modele, MODELES[d.modele]?.numero ? d.valeurs?.num : "", d.prestation?.nom, d.envoyeA, jour(d.archiveLe)].join(" ")); return mots.every((m) => t.includes(m)); });
      if (!l.length) return `<p class="notice">${q ? "Aucun document trouvé." : "Tes documents terminés seront rangés ici, par année."}</p>`;
      return [...new Set(l.map(annee))].map((a) => `<h2 class="sec">📁 ${a}</h2><div class="list">${l.filter((d) => annee(d) === a).map(ligneArchive).join("")}</div>`).join("");
    }
    function driveCarte() {
      if (!Drive.possible()) return `<div class="card"><b>📂 Copie dans Google Drive</b><span class="tirline" style="margin:0">Ouvre l'ADMIN avec Chrome ou Edge pour copier tes documents dans ton Drive.</span></div>`;
      const reste = archives().filter((d) => !d.drive || (d.signe && !d.signe.drive)).length;
      return `<div class="card"><b>📂 Copie dans Google Drive</b>${dossier ? `<span class="tirline" style="margin:0">Dossier choisi sur cet ordinateur : <b>${esc(dossier.name)}</b>. Chaque document archivé y est copié, rangé par année et par client.</span>
        <div class="bar">${reste ? `<button type="button" class="btn primary" data-dr="copier">Copier ${reste > 1 ? `les ${reste} documents manquants` : "le document manquant"}</button>` : ""}<button type="button" class="btn" data-dr="dossier">Changer de dossier</button><button type="button" class="btn ghost" data-dr="oublier">Ne plus copier</button></div>`
        : `<span class="tirline" style="margin:0">Installe « Google Drive pour ordinateur », crée un dossier dans ton Drive, puis choisis-le ici. À faire une fois par ordinateur.</span><div class="bar"><button type="button" class="btn primary" data-dr="dossier">Choisir le dossier</button><a class="btn" href="https://www.google.com/intl/fr/drive/download/" target="_blank" rel="noopener">Installer Google Drive</a></div>`}</div>`;
    }
    const ligneModele = (c) => `<button type="button" class="row" data-dr="neuf" data-id="${c}"><span class="main"><span class="t">${esc(MODELES[c].nom)}</span><span class="m">${c}${modele(c) ? "" : " · modèle à déposer"}${MODELES[c].sensible ? " · seulement en cas d'accident · jamais enregistrée en ligne" : ""}</span></span><span class="pill">${modele(c) ? "Remplir" : "Déposer le PDF"}</span></button>`;
    function vue() {
      if (dossier === undefined) { dossier = null; lireDossier(); }
      const B = brouillons(), nMod = Object.keys(MODELES).filter(modele).length, r = reglages();
      return `<div class="bar"><div class="head"><h2>📁 Modèles et archives</h2><span class="m">Retrouve un document, change un modèle, ou remplis un document sans prestation. Pour un stage, passe par sa page dans 🎯 Prestations.</span></div><span class="grow"></span><button type="button" class="btn" data-dr="reglages">${r.nom ? "" : "⚠️ "}Mes coordonnées</button><button type="button" class="btn${nMod < NB_MODELES ? " primary" : ""}" data-dr="modeles">${nMod < NB_MODELES ? "Déposer mes modèles" : "Changer un modèle"}</button></div>
        ${nMod < NB_MODELES ? `<div class="card"><b>Pour commencer : dépose tes modèles PDF (${nMod} sur ${NB_MODELES})</b><span class="tirline" style="margin:0">Touche « Déposer mes modèles » et choisis les PDF ensemble. À faire une seule fois : ils restent dans ton espace privé.</span></div>` : ""}
        <h2 class="sec">Nouveau document</h2><div class="chips" role="group" aria-label="Type de prestation">${[["", "Tous"], ...PRESTATIONS].map(([k, l]) => `<button type="button" class="chip" data-dr="filtrer" data-type="${k}" aria-pressed="${k === filtre}">${l}</button>`).join("")}</div>
        ${parEtape(utiles(filtre)).map(([nom, l]) => `<h3 class="dr-etape">${nom}</h3><div class="list">${l.map(ligneModele).join("")}</div>`).join("")}
        ${B.length ? `<h2 class="sec">Brouillons</h2><div class="list">${B.map((d) => `<div class="row"><span class="main"><span class="t">${esc(titre(d))}</span><span class="m">${esc([d.prestation?.nom, "modifié le " + jour(d.updatedAt)].filter(Boolean).join(" · "))}</span></span><button type="button" class="btn primary" data-dr="reprendre" data-id="${esc(d.id)}">Reprendre</button><button type="button" class="btn ghost" data-dr="supprimer" data-id="${esc(d.id)}" aria-label="Supprimer le brouillon ${esc(titre(d))}">🗑</button></div>`).join("")}</div>` : ""}
        <h2 class="sec">Archives</h2>${archives().length > 5 || q ? `<label class="f" for="dr-q">Rechercher<input type="search" id="dr-q" value="${esc(q)}" placeholder="Client, document, stage, date…"></label>` : ""}<div id="dr-arch">${listeArchives()}</div>
        ${driveCarte()}`;
    }
    const parcourir = (accept, multiple, faire) => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = multiple; i.addEventListener("change", () => { if (i.files.length) faire([...i.files]); }); i.click(); };
    async function supprimer(d) {
      if (d.type !== "archive") { await effacer(d.id); toast("Brouillon supprimé"); return; }
      await effacer(d.id); for (const a of [d.assetId, d.signe?.assetId].filter(Boolean)) await S.assets?.delete(a).catch(console.error);
      toast("Document supprimé des archives");
    }
    const ACTIONS = {
      reglages: formReglages, copier: copierManquants,
      modeles: () => parcourir("application/pdf,.pdf", true, deposerModeles),
      dossier: async () => { try { dossier = await Drive.choisir(); toast("Dossier choisi"); render(); } catch (e) { if (e.name !== "AbortError") dire(e, "Ce dossier ne peut pas être utilisé : crée un dossier dans ton Drive"); } },
      oublier: async () => { await Drive.oublier(); dossier = null; render(); toast("Les documents ne sont plus copiés dans Drive"); },
      neuf: (d, id) => (modele(id) ? neuf(id) : demanderModele(id)),
      filtrer: (d, id, t) => { filtre = t.dataset.type; render(); document.querySelector(`[data-dr="filtrer"][data-type="${filtre}"]`)?.focus(); },
      reprendre: (d) => ouvrir(d.modele, d),
      remplir: (d, id, t) => remplirPour(courante, t.dataset.code),
      autre: () => choisir(courante),
      plus,
      "pas-besoin": (d, id, t) => pasBesoin(courante, t.dataset.code, true), besoin: (d, id, t) => pasBesoin(courante, t.dataset.code, false),
      refaire: (d) => ouvrir(d.modele, { neuf: true, valeurs: avecNumero(d.modele, d.valeurs), prestation: d.prestation }),
      facturer,
      voir: (d) => voir(d.assetId, d.nomFichier, "application/pdf"), "voir-signe": (d) => voir(d.signe.assetId, d.signe.nom, d.signe.type),
      envoyer: async (d) => envoyer(d, await fichier(d.assetId)),
      signe: (d) => parcourir("application/pdf,image/jpeg,image/png", false, ([f]) => ajouterSigne(d, f).catch((e) => dire(e, "La version signée n'a pas pu être enregistrée"))),
      supprimer: (d) => confirmer("Supprimer ?", `« ${esc(titre(d))} » sera supprimé définitivement${d.type === "archive" ? " des archives de l'ADMIN. Si une copie est dans ton Drive, elle y reste" : ""}.`, "Supprimer", () => supprimer(d)),
    };
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-dr]"); if (!t || !ACTIONS[t.dataset.dr]) return;
      const d = tous().find((x) => x.id === t.dataset.id); if (t.dataset.id && !d && t.dataset.dr !== "neuf") return;
      Promise.resolve().then(() => ACTIONS[t.dataset.dr](d, t.dataset.id, t)).catch((x) => dire(x, "Ça n'a pas marché : vérifie le réseau et réessaie"));
    });
    document.addEventListener("input", (e) => { if (e.target.id !== "dr-q") return; q = e.target.value; document.getElementById("dr-arch").innerHTML = listeArchives(); });
    const st = document.createElement("style"); st.textContent = `
      .dr-ed { width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #5b6472; color: var(--ink, #111); overflow: auto; }
      .dr-tete { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 16px; background: var(--surface, #fff); border-bottom: 1px solid var(--line, #ccc); } .dr-tete .grow { flex: 1; }
      .dr-info { font-size: .9rem; } .dr-info.ko { color: #c62828; font-weight: 700; } .dr-ed.occupe .dr-tete .btn { opacity: .5; }
      .dr-note { max-width: 1000px; margin: 14px auto 0; padding: 10px 14px; border-radius: 10px; background: #fff3e0; color: #5d3200; }
      .dr-page { position: relative; width: min(1000px, 96vw); aspect-ratio: 595.276 / 841.89; margin: 16px auto; background: #fff; box-shadow: 0 4px 18px #0006; container-type: inline-size; } .dr-page > canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
      .dr-page input, .dr-page textarea, .dr-g { position: absolute; box-sizing: border-box; margin: 0; border-radius: 2px; color: #122a6b !important; color-scheme: light; } .dr-page input[type=text], .dr-page textarea, .dr-g { background: #2f7fc11f !important; } .dr-page input[type=text], .dr-page textarea { border: 0 !important; border-radius: 2px !important; box-shadow: none !important; }
      .dr-page input[type=text], .dr-page textarea { font: ${((TAILLE / LARGEUR) * 100).toFixed(3)}cqw Arial, Helvetica, sans-serif !important; padding: 0 ${((2 / LARGEUR) * 100).toFixed(3)}cqw !important; min-height: 0 !important; } .dr-page textarea { resize: none; overflow: hidden auto; scrollbar-width: none; }
      .dr-page :is(input, textarea):focus, .dr-g:focus-visible { outline: 2px solid #f07d1e; } .dr-page .ko { background: #e5393540 !important; outline: 2px solid #e53935; } .dr-page input[type=checkbox] { accent-color: #122a6b; min-width: 0; min-height: 0; background: none; cursor: pointer; }
      .dr-b { position: absolute; pointer-events: none; } .dr-b svg { position: absolute; left: 0; width: 100%; display: none; } .dr-b.oui svg { display: block; } .dr-b path { stroke: #122a6b; stroke-width: 2; fill: none; }
      .dr-b button { position: absolute; right: 1.4cqw; pointer-events: auto; cursor: pointer; padding: 0 1.4cqw; border: 1px solid #fff; border-radius: 99px; background: #0003; color: #fff; font: 600 max(11px, 1.5cqw) Arial, sans-serif; } .dr-b.oui button { background: #fff; color: #122a6b; } .dr-b button:focus-visible { outline: 3px solid #2f7fc1; }
      .card.dr-suite { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; border: 2px solid var(--accent); } .dr-suite .grow { flex: 1; min-width: 200px; display: grid; gap: 2px; } .dr-page-st { display: grid; gap: 12px; } .dr-page-st .row { flex-wrap: wrap; } .dr-page-st .row > .btn:not(.ghost) { min-width: 104px; }
      .dr-et { font-size: .8rem; font-weight: 700; padding: 3px 10px; border-radius: 99px; background: var(--sunk); color: var(--ink); white-space: nowrap; } .dr-et.ok { background: color-mix(in srgb, #2e9d4f 26%, transparent); } .dr-et.cours { background: color-mix(in srgb, #f0a020 30%, transparent); }
      .dr-etape { margin: 12px 0 6px; font-size: .9rem; color: var(--muted, #667); } .dr-devis { max-height: 86vh; overflow: auto; } .dr-devis .list { margin: 10px 0; }
      .dr-g { font: 600 14px Arial, sans-serif; border: 1px dashed #2f7fc1; cursor: pointer; } .dr-g img { display: block; max-width: 100%; max-height: 100%; }
      .dr-sign { width: min(760px, 94vw); padding: 16px; border: 1px solid var(--line, #ccc); border-radius: 14px; background: var(--surface, #fff); color: inherit; } .dr-sign canvas { display: block; width: 100%; margin: 10px 0; border: 2px dashed #8aa; border-radius: 10px; background: #fff; touch-action: none; cursor: crosshair; }`;
    document.head.append(st);
    return { vue, choisir, docsDe, page, suite };
  };
})();
