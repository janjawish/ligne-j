# Ligne J

Tableau de bord de la ponctualité de la ligne Transilien J sur 12 ou 24 mois.

## Données et licences

- Données de SNCF Voyageurs, publiées sur data.gouv.fr sous licence ODbL 1.0. [Régularité mensuelle Transilien](https://www.data.gouv.fr/datasets/regularite-mensuelle-transilien) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- Code sous licence MIT. [Texte de la licence](LICENSE)

## Commandes

Utilise Node.js 22.12 ou ultérieur.

```sh
npm ci
npm run dev
```

- `npm run data` régénère `src/data/ponctualite.json`.
- `npm run build` régénère les données et produit `dist/`.
- `npm run preview` sert le contenu de `dist/` après le build.
