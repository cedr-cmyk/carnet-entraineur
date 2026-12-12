# Carnet d'entraînement

Application de suivi des entraînements de tir à l'arc, pour un entraîneur qui intervient dans plusieurs clubs (FFTA et UFOLEP) :
séances et pointage, suivi individuel et feuilles de marque, évaluations techniques, carnets d'entraînement des archers,
bibliothèque d'exercices, concours et résultats, matériel prêté, parcours campagne et run-archery,
animations (avec lien public et QR codes), espace des archers (badges Testeur et Archer partenaire).

## Installation sur la tablette ou l'ordinateur
Ouvre l'adresse de l'appli dans Chrome, connecte-toi, puis menu ⋮ › « Installer l'application » (ou « Ajouter à l'écran d'accueil »).
L'appli fonctionne aussi sans réseau : les modifications sont envoyées dès que la connexion revient.

## Fonctionnement
- `index.html` : l'application (même code que le carnet Claude).
- `backend.js` : données et fichiers sur Supabase, copie locale hors connexion, connexion par e-mail.
- `sw.js` : fonctionnement hors connexion et accès aux fichiers (`_blob/<id>`).
- `config.js` : adresse du projet Supabase et clé publique « anon ».

- `anim.html` : page publique d'une animation (lien et QR codes, sans compte).
- `alerte.json` : message d'alerte affiché aux archers en cas de problème (lu même si Supabase est en panne).
- `inscription.html` : formulaire d'inscription d'un nouvel archer (lien et QR code par club, sans compte), validé ensuite par l'entraîneur.
- RGPD : accord de l'archer à sa première connexion, « Mes données » dans son espace, conservation 2 saisons après le départ ; contact dumoulin-consulting@caramail.fr.
- `supabase/lot-28-a-32.sql` : les scripts 28 à 32 regroupés.
- V.1.10.79 : Noisette de Platine (distinction à part), monnaie fictive « Noisettes » et boutique fictive Dumoulin Consulting — script `supabase/34-noisettes.sql`. Administration : accueil › « 🌰 Noisette de Platine », et Paramètres › 🌰 Noisettes.

- V.1.10.80 : « ✉️ Contacter le support » dans les Paramètres de chaque archer (objet unique : Signaler un problème) : l'appli prépare l'e-mail vers dumoulin-consulting@caramail.fr avec le nom, le club et les infos utiles (version, appareil), et ouvre la messagerie de l'archer. Pas de script Supabase.

- V.1.10.81 à 1.10.95 (scripts `supabase/36` à `41`) : espaces entraîneurs (un carnet séparé par entraîneur, créé par code entraîneur), accès support (demandé par l'administrateur, accordé par l'entraîneur, lecture seule et limité dans le temps), documents partagés entre entraîneurs, Canva réservé à l'administrateur, infos importantes terminées rangées dans les archives, « Mes données » pour chaque entraîneur.
- `admin/` : **Carnet Dumoulin Archery ADMIN**, l'appli d'administration sur ordinateur (même code que le carnet, en mode administration) : tableau de bord, partenaires et badges, noisettes, comptes, documents pour les entraîneurs, thèmes et apparence, Canva, prévenir, données. Réservée à l'administrateur.

L'import des classements PDF lit directement les classements en tableau ; sinon l'appli prépare un texte à coller dans une conversation Claude, puis on recolle la réponse.

## Reprise des données
Dans le carnet Claude : Paramètres › Données › Télécharger la sauvegarde (ZIP « Données et fichiers »).
Dans cette appli : Paramètres › Données › Restaurer une sauvegarde.

## Modifier l'appli
Toute modification se fait dans `source/carnet.html` (source unique), puis `python3 source/build.py` régénère :
`index.html` (cette appli), `build/carnet-claude.html` et `build/carnet-essai.html` (versions Claude).
Les règles de la base sont dans `supabase/` : un nouveau script n'est à exécuter dans Supabase › SQL Editor que s'il est ajouté.

## Droits
© 2026 Dumoulin Consulting – Tous droits réservés. Le code est consultable mais sa réutilisation est interdite sans accord écrit (voir le fichier `LICENSE`).
