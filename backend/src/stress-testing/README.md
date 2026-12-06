# Module Stress Testing — Phase 9 (M10/M11, lecture seule)

Expose les sorties du moteur de stress testing Phase 9 à l'interface Game
Master. Le module **ne calcule rien** : il lit les fichiers M10/M11, vérifie
leur intégrité, puis les sert tels quels. Aucune formule, aucun agrégat et
aucune valeur ne sont recalculés, additionnés ou convertis.

## Accès

Toutes les routes sont protégées par `@Auth(UserRole.GAME_MASTER)` : seuls les
comptes dont le rôle en base est `game_master` sont autorisés. Les traders, les
administrateurs et les visiteurs non authentifiés sont refusés.

## Routes

Préfixe global : `/api`.

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/api/stress-testing/overview` | Compteurs, dimensions, couverture, intégrité et garde-fous |
| GET | `/api/stress-testing/scenarios` | Scénarios, variantes, périodes, indicateurs et couverture d'agrégats |
| GET | `/api/stress-testing/banks` | Banques conventionnelles et islamiques, filtres `bankCategory`, `countryIso2`, `isIslamic`, `search`, pagination |
| GET | `/api/stress-testing/results` | Positions M10, filtres métier, pagination ; alias F-16 exclus par défaut |
| GET | `/api/stress-testing/aggregates` | Agrégats `median`/`p90` du fichier summary, filtres et pagination |
| GET | `/api/stress-testing/validation` | Contrôles M10, M11 et verdicts F-53, filtres `kind`, `result`, `formulaId`, `scope`, `checkId` |
| GET | `/api/stress-testing/metadata` | Manifestes, fichiers chargés (noms logiques), cache et configuration |

`/results` accepte notamment `scenarioId`, `period`, `indicator`, `bankId`,
`bankCategory`, `countryIso2`, `entityLevel`, `formulaId`, `status`, `currency`,
`unit`, `valueType`, `search` et `includeAliases`. Aucun paramètre ne désigne un
fichier : le repository n'ouvre que les fichiers de sa liste blanche.

## Fichiers consommés

Sous `STRESS_TESTING_DATA_DIR` (ou, en développement, sous
`../stress_testing_data_preparation/phase_9/outputs` depuis `backend/`) :

| Fichier | Rôle |
| --- | --- |
| `m10/run_manifest.json` | Compteurs, statuts, méthodes d'agrégation, hashes de sortie |
| `m10/bank_stress_results.csv` | Positions longues (résultats M10) |
| `m10/scenario_impact_summary.csv` | Agrégats `median`/`p90` |
| `m10/calculation_log.csv` | Journal de calcul, cohérent avec les résultats |
| `m10/m10_validation.csv` | Contrôles M10 |
| `m11/run_manifest.json` | Gate final, compteurs de validation, hashes d'entrée/sortie |
| `m11/validation_report.csv` | Contrôles M11 et verdicts F-53 |

Les SHA-256 des fichiers M10 et du rapport de validation M11 sont comparés aux
manifestes. Le manifeste M11 lui-même n'a pas de hash de référence : il est
chargé mais marqué non vérifiable.

## Garde-fous

- `is_additive=false` est vérifié sur toutes les lignes ; aucune somme n'est
  exposée et les agrégats par somme sont refusés.
- Les alias F-16 de F-13 sont exclus par défaut, marqués `isAlias`, et leur
  égalité avec la ligne F-13 est contrôlée.
- F-53 reste un **verdict de validation** : aucune ligne F-53 n'est acceptée
  dans les résultats ou le journal.
- Les devises et unités sont conservées telles quelles ; une devise ambiguë
  (plusieurs jetons) est refusée et aucun mélange de devises n'est effectué.
- Les statuts, périodes, scénarios, variantes, sources et hashes de traçabilité
  sont conservés. Les valeurs absentes restent `null`, jamais `0`.
- La couverture islamique reste sparse : les banques islamiques sont exposées,
  mais aucun agrégat islamique n'est inventé.

## Erreurs

Les fichiers absents ou illisibles renvoient `503` avec un code stable :

| Code | Cause |
| --- | --- |
| `STRESS_TESTING_DATA_UNAVAILABLE` | Répertoire ou fichier attendu absent |
| `STRESS_TESTING_DATA_CORRUPTED` | CSV/JSON invalide, en-têtes ou valeurs incohérentes |
| `STRESS_TESTING_INTEGRITY_FAILED` | Hash divergent, compteurs incohérents, garde-fou violé |

Les messages ne contiennent que des noms logiques (`m10/...`), jamais un chemin
absolu de l'hôte.

## Configuration et déploiement

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `STRESS_TESTING_DATA_DIR` | candidats de développement | Répertoire des sorties M10/M11 |
| `STRESS_TESTING_VERIFY_HASHES` | `true` | Désactiver avec `false` uniquement pour un diagnostic |

Les données Phase 9 sont **hors** des contextes Docker `./backend` et
`./frontend`. Pour un déploiement conteneurisé, monter le répertoire des sorties
en lecture seule et pointer `STRESS_TESTING_DATA_DIR` dessus, par exemple :

```yaml
volumes:
  - ../stress_testing_data_preparation/phase_9/outputs:/data/phase_9/outputs:ro
environment:
  STRESS_TESTING_DATA_DIR: /data/phase_9/outputs
```

Le `docker-compose` n'est pas modifié dans ce lot : ce montage reste à faire
lors de l'étape de déploiement.
