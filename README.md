# HRnet

Application interne de gestion des employés de la société fictive Wealth Health : lister,
rechercher, créer, consulter, modifier et supprimer des fiches d'employés.

**Démo en ligne : [hrnet.stephanebazze.fr](https://hrnet.stephanebazze.fr)**. Le mot de passe de
démonstration est indiqué sur mon portfolio. Les données sont fictives et remises à zéro chaque
nuit : vous pouvez tout essayer.

## Contexte

Pendant ma formation de développeur front-end, ce projet consistait à **migrer vers React une
application écrite en jQuery**, et à remplacer l'un de ses plugins jQuery par un composant React
publié sur npm. Ce composant, c'est [@zarakeye/react-table](https://github.com/zarakeye/react-table),
la table de la liste des employés : tri par colonne, recherche, pagination.

J'ai ensuite fait évoluer le projet en application complète : une API que j'ai écrite moi-même
([zarakeye/hrnet-backend](https://github.com/zarakeye/hrnet-backend) : Express, Prisma,
PostgreSQL), une authentification par jeton et un cache local chiffré.

## Stack

| Rôle | Outil |
|---|---|
| Interface | React 19, TypeScript (strict), Vite |
| Style et composants | Tailwind CSS, Ant Design |
| Routage | React Router 7 |
| État | Zustand |
| Table des employés | @zarakeye/react-table (ma bibliothèque) |
| Validation | Zod (réponses de l'API) |
| Chiffrement du cache | crypto-js : AES-256, clé dérivée par PBKDF2 |
| Mise en ligne | construction dans un conteneur Node, fichiers servis par Caddy sur mon serveur |

## Architecture

```
src/
├── main.tsx              point d'entrée : thème, routeur, chargement initial
├── app/
│   ├── App.tsx           routes : / (liste), /create-employee, /profile/:id
│   ├── api/              appels HTTP : auth, employés, cache local chiffré
│   └── hooks/            stores Zustand (session, employés) et état de la base
├── pages/                Home, CreateEmployee, Profile
├── components/           table, modales (mot de passe, modification, suppression), notifications
├── schemas/              schémas Zod des réponses de l'API
├── tools/                validation des formulaires
└── common/types.ts       types partagés (Employee, liste des États américains)
```

Les composants ne parlent jamais directement à l'API. Ils passent par les stores Zustand, qui
appellent `app/api/`. Tous les appels aux employés passent par une seule fonction,
`employeeFetch` : elle ajoute le jeton, et sur une réponse 401 ou 403 elle déconnecte
l'utilisateur, ce qui rouvre la fenêtre du mot de passe.

## Lancer le projet en local

Prérequis : Node.js 20 et l'[API](https://github.com/zarakeye/hrnet-backend) qui tourne en local.

```bash
npm ci
```

Créer un fichier `.env.development.local` :

```
VITE_API_BASE_URL=http://localhost:3000
VITE_API_URL_DEVELOPMENT=http://localhost:3000/api/employees
VITE_API_URL_DEVELOPMENT_HEALTHCHECK=http://localhost:3000/api/health
```

```bash
npm run dev        # http://localhost:5173
npm run build      # vérification TypeScript, puis construction dans dist/
```

## Choix techniques

- **Un cache local chiffré, et une clé qui ne quitte pas la mémoire.** La liste des employés est
  gardée dans le `localStorage`, chiffrée en AES-256 avec une clé dérivée du mot de passe
  (PBKDF2, 100 000 itérations, sel et vecteur d'initialisation aléatoires à chaque écriture).
  Une première version enregistrait aussi le mot de passe dans le `localStorage`, à côté du
  cache qu'il chiffrait : la clé était posée sur la serrure. Désormais, le mot de passe ne vit
  qu'en mémoire. Après un rechargement de la page, le jeton garde la session ouverte, mais le
  cache reste illisible jusqu'à la prochaine saisie, et la liste vient de l'API.
- **Une seule porte vers l'API** (`employeeFetch`) : le jeton, les en-têtes et le traitement des
  erreurs ne sont écrits qu'une fois.
- **Une mise à jour signalée, pas imposée.** Chaque minute, le front compare la date de dernière
  modification connue de l'API à la sienne. S'il y a plus récent, une notification propose de
  recharger la liste.
- **Rien de sensible dans la console ni dans les outils de développement en production** : aucun
  `console.log`, et les outils de développement de Zustand ne sont actifs qu'en développement.

## Limites connues

- L'accès repose sur un mot de passe unique partagé, sans comptes individuels.
- Pas encore de tests automatisés. Les prochains seront écrits avec Vitest et Testing Library,
  sur les stores et les formulaires.
