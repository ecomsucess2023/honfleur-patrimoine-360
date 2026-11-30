# HONFLEUR — Patrimoine 360°

Application Next.js privée, en français, pour comparer une vente, un changement de mode locatif, une vente différée et un réinvestissement. Les douze écrans permettent de corriger le dossier prérempli, tracer les hypothèses, simuler un arbitrage et exporter le rapport.

## Démarrer en local

Prérequis : Node.js 22 ou supérieur et npm. Placez le fichier privé `private-profile.json` à la racine du projet, à côté de `package.json`. Gardez-le local ou fournissez son emplacement à `npm run setup -- /chemin/prive/profil.json`.

```bash
npm ci
npm run setup
npm run dev
```

Ouvrez `http://localhost:3000` et utilisez la valeur `AUDIT_PASSWORD` de `.env.local`. Le script génère un code aléatoire et un secret de session indépendants. Si `.env.local` existe déjà, le script le conserve. Sans profil valide, la connexion donne accès à un dossier vierge. Le profil privé contient les données du cahier des charges et les valeurs attendues du test de référence. Une alternative consiste à compléter `.env.example` dans un nouveau fichier `.env.local`.

- L’historique annuel et les registres sont éditables. Les documents restent chez vous. L’échéancier accepte un CSV UTF-8 avec l’en-tête `date;balance;principal;interest;insurance`, des dates ISO et des montants positifs ou nuls. Chaque ligne représente une échéance et un capital après paiement. Un tableau importé est utilisé lorsque les échéances et la ventilation couvrent la période demandée.
- Pour imprimer le dossier sur papier ou enregistrer un PDF, ouvrez **Rapport & exports**, sélectionnez **Imprimer / PDF**, puis choisissez l’enregistrement PDF proposé par le navigateur. JSON et CSV passent par une route authentifiée. Les demandes aux professionnels sont des fichiers texte à relire et à adresser séparément.
- Le brouillon est facultatif et conservé en clair dans le stockage de ce navigateur. Activez-le seulement sur un appareil qui vous est réservé. Il survit à la déconnexion et peut être supprimé depuis le pied de page. La réinitialisation recharge le profil serveur. L’application ne stocke aucun justificatif bancaire ou fiscal.

## Déploiement privé sur Vercel

1. Créez un projet Vercel de type Next.js. Utilisez un dépôt privé ou le déploiement CLI depuis le dossier source. Excluez le profil privé et les fichiers `.env*` réels. Le fichier `.gitignore` couvre ces fichiers.
2. Configurez les variables **côté serveur**, en Production et éventuellement en Preview si cette instance doit charger le profil. Vercel fournit HTTPS. L’authentification utilise un compte propriétaire unique, des cookies signés HttpOnly/SameSite=Strict, un cookie Secure sur HTTPS et une durée de quatre heures.
3. Associez un Redis Upstash privé. Sur Vercel, la connexion exige Redis pour la limitation de tentatives. En local, la connexion peut utiliser le compteur en mémoire. Pour l’envoi, Redis est requis dans tous les environnements et conserve uniquement des compteurs et des marqueurs d’envoi.
4. Lancez le déploiement dans Vercel. Ouvrez la racine du site pour accéder au dossier privé, ou `/formulaire` pour commencer un questionnaire vierge. Vérifiez qu’un navigateur déconnecté arrive sur **Espace privé** avant d’utiliser le projet avec le profil réel.

| Variable | Contenu |
| --- | --- |
| `AUDIT_PASSWORD` | Code aléatoire unique de 24 caractères minimum en mode mot de passe. |
| `AUDIT_LINK_TOKEN_SHA256` | Empreinte SHA-256 d’un jeton aléatoire de 32 octets encodé en base64url. Prioritaire sur le mot de passe. |
| `SESSION_SECRET` | Secret aléatoire indépendant de 32 caractères minimum. Une rotation invalide les sessions. |
| `HONFLEUR_PROFILE_B64` | Profil privé encodé en Base64. Générez la valeur avec `node scripts/profile.mjs /chemin/prive/private-profile.json`, dans un terminal privé. Base64 est un encodage, à traiter comme du texte privé. |
| `UPSTASH_REDIS_REST_URL` | URL REST Upstash. |
| `UPSTASH_REDIS_REST_TOKEN` | Jeton REST Upstash. |
| `WEB3FORMS_ACCESS_KEY` | Clé Web3Forms fournie dans le cahier des charges. Facultative pour les simulations. Configurez-la seulement là où l’envoi est souhaité. |

En mode lien privé, le formulaire s’ouvre depuis `/acces?retour=formulaire#ouvrir=JETON`. Gardez le lien pour vous. Enregistrez uniquement l’empreinte du jeton dans Vercel. Le jeton reste dans le fragment de l’adresse jusqu’au chargement de la page, puis il est retiré de l’adresse et transmis au serveur par POST sécurisé. Pour révoquer un lien, changez son empreinte et redéployez. Pour révoquer les sessions existantes, changez également `SESSION_SECRET`.

Le récapitulatif repose sur les champs structurés saisis et sur les calculs recalculés côté serveur. Après aperçu et consentement, Web3Forms reçoit le résumé sous le champ `message`. Aucun document brut n’est joint. Le serveur exige un succès explicite de Web3Forms. En cas de résultat incertain, il réserve le résumé jusqu’à 24 heures pour limiter la réémission. Vérifiez la réception avant de tenter un nouvel envoi. Le projet contient des tests avec un faux transport et exige une configuration réelle pour vérifier l’acheminement dans votre boîte.

## Vérifications

```bash
npm test
npm run check
npm run build
npm run test:http
```

Le test du cas personnel s’exécute lorsque `private-profile.json` est présent à la racine. Les tests HTTP lancent localement le build de production avec un profil synthétique. Ils couvrent l’accès anonyme, la connexion, l’origine des requêtes, la présence du profil uniquement après connexion, le cache, les exports protégés et la déconnexion. Les tests Web3Forms vérifient le consentement, la taille, le contenu de la requête et la réponse du prestataire simulé.

## Organisation

- `src/lib/fields.ts` — questionnaire, champs et statuts, validation Zod.
- `src/lib/finance.ts` et `src/lib/model.ts` — calculs et scénarios purs.
- `src/lib/rules.ts` — paramètres et sources fiscales datés.
- `src/lib/dvf.ts` — extrait public DGFiP/data.gouv.fr, licence ouverte 2.0.
- `src/app/api` — connexion, exports et transmission.
- `FORMULES.md` — paramètres, calculs, hypothèses et limites.

## Formulaire en accès direct

Ouvrez `/formulaire` sur le domaine du projet. Cette page démarre sur « Bien & financement » avec un dossier vierge. Les simulations, le brouillon facultatif et les exports JSON, CSV et PDF fonctionnent dans le navigateur. Les envois Web3Forms et le profil prérempli sont accessibles dans l’espace privé à la racine du site.
