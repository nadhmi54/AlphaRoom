# Module AI Stress Testing — consultation labo (lecture seule)

Expose à l'interface Game Master le catalogue de l'UX AI Stress Testing, le
snapshot des résultats du labo Phase 2B (scopes A, B, C du 2026-12-05), la
grille de stress figée du scope E (calculée par le labo le 2026-12-06) et les
explications XAI globales et locales (SHAP/LIME) figées du scope F (calculées
par le labo le 2026-12-06). Le module **ne calcule rien** : il sert des constantes figées
produites en mémoire par le labo Python
(`stress_testing_data_preparation/phase_2b`). Aucune prédiction, aucun
ré-entraînement, aucune lecture de fichier.

## Accès

Toutes les routes sont protégées par `@Auth(UserRole.GAME_MASTER)` : seuls les
comptes dont le rôle en base est `game_master` sont autorisés. Les traders, les
administrateurs et les visiteurs non authentifiés sont refusés.

## Routes

Préfixe global : `/api`.

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/api/ai-stress-testing/catalog` | Catalogue UX : 6 variables X, 3 intensités avec chocs numériques documentés, 2 catégories de banques, 7 cibles Y exposées (stage3 sur réel + 6 cibles M8-B sur synthétique), 5 familles de modèles + 2 baselines |
| GET | `/api/ai-stress-testing/comparison` | Scope A : comparaison distributionnelle synthétique vs réel (F-02), deltas signés, par période |
| GET | `/api/ai-stress-testing/calibration` | Scope B : les 7 coefficients OLS-logit estimés sur BASE_2024 (opt-in, en mémoire) |
| GET | `/api/ai-stress-testing/training` | Scope C : métriques des 5 familles sur 32 banques de test (bank_holdout, seed 20261205), réconciliation M7-D `MATCH` |
| GET | `/api/ai-stress-testing/grid` | Scope E : grille figée de **46 scénarios** (45 conventionnels = 15 sous-ensembles de variables macro × 3 niveaux, + 1 scénario islamique `s6`), **7 cibles × 7 entrées** agrégées moyenne/médiane par cible ; chaque scénario porte en plus les prédictions par banque — 64 LEI réels (conventional) et **11 banques islamiques réelles** ALRAJHI/DIB/KFH + ALINMA/ALBILAD/ADIB/SIB/BOUBYAN/QIB/MASRAF/ALBARAKA (baselines réelles moyenne/médiane par cible quand disponibles, NPL stressé au pic historique S6, prédictions finies des 5 familles entraînées sur le panneau poolé réel 2015–2025) |
| GET | `/api/ai-stress-testing/xai` | Scope F : explications XAI **globales et locales figées** (`level: 'global_and_local'`) — 7 cibles conventionnelles × 5 familles × 6 features (coefficients bruts ridge/lasso + importance `\|coef\| × écart-type`, importances Gini/gain des arbres, baselines mean/median avec leur règle, `trainedOn` réel vs synthétique) ; pour chaque famille, `shap` (base value, importance globale `mean(\|SHAP\|)` sur le train, explications locales des **64 banques conventionnelles réelles**) et `lime` (poids locaux signés + intercept, prédiction locale et R² pour les mêmes 64 banques, graine 20261206, `num_samples: 500`) ; cibles islamiques `islamic.targets` : 7 cibles × 5 familles avec les mêmes explications globales et SHAP/LIME locaux pour les **11 banques islamiques réelles** (dernière année complète par banque : 2025, banques AE 2024) ; + règles islamiques réelles 2015–2025 par banque et par cible (`mean/median/yearMin/yearMax/n`, NPL `s6 = {baseline, baselineYear, stressed, peakYear}`) + `modelsNote` ; aucun calcul à la requête (`hasShap: true`, `hasLime: true`, `hasLocalExplanations: true`, `conventionalLocalBanks: 64`, `islamicLocalBanks: 11`, `noLiveInference: true`, `modelsIdenticalToGrid: true`, versions `shap 0.54.1` / `lime 0.2.0.1`) |

## Snapshot et gouvernance

Les valeurs servies sont datées (`snapshotId: SNAPSHOT_2026-12-05`, grille
`gridStamp: 2026-12-06T00:00:00+00:00`) et accompagnées des drapeaux de
gouvernance : `P2B-U-14.1`, `P2B-U-12`, `P2B-U-08`, `P2B-C52/C54/C55` restent
`PENDING`, et `realDataValidated` reste `false`. Toute mise à jour des valeurs
exige une nouvelle exécution du labo puis une édition explicite de
`lab-snapshot.ts`.

## Garde-fous

- Le service retourne une copie profonde à chaque appel : muter la réponse
  n'altère jamais le snapshot.
- Les constantes sources sont gelées (`Object.freeze`).
- Aucune variable d'environnement, aucun fichier, aucune table : le module est
  hermétique et déterministe.
- La grille est **précalculée** : le backend la sert telle quelle et le
  frontend filtre côté client. Aucune prédiction n'est exécutée ni sur le
  serveur ni dans le navigateur (`P2B-U-14.1` reste `PENDING`).
- Les baselines `mean`/`median` conventionnelles de la grille sont constantes
  par construction (statistiques des banques d'entraînement **de chaque
  cible** : 32 banques réelles pour `stage3_share_total`, 18 banques
  synthétiques pour les 6 autres), y compris dans les prédictions par banque ;
  pour les 11 banques islamiques réelles ce sont les statistiques réelles
  **par banque et par cible** (2015–2025, `n/d` sans données).
- Les prédictions par banque couvrent les 64 banques conventionnelles
  réelles (LEI + pays ISO2) **et** les 11 banques islamiques réelles
  ALRAJHI · SA, DIB · AE, KFH · KW, ALINMA · SA, ALBILAD · SA, ADIB · AE,
  SIB · AE, BOUBYAN · KW, QIB · QA, MASRAF · QA, ALBARAKA · BH. Les 5 familles
  islamiques sont entraînées sur le panneau poolé réel (11 banques × 2015–2025,
  bank_holdout 8/3, `min_train_rows = 5`) ; seules les baselines moyenne/médiane
  restent `null` quand la banque n'a pas d'observation réelle pour la cible.
  Le payload figé porte toujours les agrégats par cible (`aggregatedMean` /
  `aggregatedMedian`) et la mention de l'option agrégée islamique calculée
  par le labo, mais **l'interface ne les expose plus** : le bloc « Agrégats
  de la catégorie » et l'option « Agrégée » du menu banques ont été retirés
  du Simulateur le 2026-12-06 (« ça sert à rien »).
- Le scénario islamique est unique : niveau `s6`, aucune case macro requise
  (TRACE-16 — pas de choc macro), NPL au pic historique par banque
  (`provenance.s6Npl` : KFH 1.51→2.58, ALRAJHI 0.75→0.95, DIB 2.65→6.52,
  BANK-14) et `shockTable.s6` à zéros.
- Les 6 cibles autres que `stage3_share_total` sont des constructions M8-B
  PROPOSED entraînées sur le panneau synthétique mixte
  `SYN-RUN-SCOPE-E-MULTITARGET` : **jamais calibrées sur le réel**, étiquetées
  comme telles dans l'interface (`provenance.syntheticTargets`). Leurs
  explications locales SHAP/LIME figées portent sur les features BASE_2024
  des 64 banques conventionnelles réelles, avec le pipeline et les modèles
  synthétiques figés de la grille.
- Le bouton « Prédire » de l'interface ne déclenche aucun calcul : il filtre
  la grille figée côté client.
- Le bloc « Pourquoi ce résultat ? » (Simulateur) et la section « Explication
  du modèle (XAI figé) » (Labo IA) relisent le snapshot XAI figé du scope F :
  même mécanique que la grille, aucune explication calculée à la requête.
  Le Simulateur affiche, pour la banque sélectionnée (64 conventionnelles ou
  11 islamiques), les explications locales SHAP et LIME figées par cible et
  par famille, en plus des explications globales conventionnelles et des
  règles réelles islamiques. Le Labo IA affiche les explications locales SHAP
  et LIME figées pour les 64 banques conventionnelles et, via
  `islamic.targets`, pour les 11 banques islamiques (sélecteur d'instance par
  cible et par catégorie).
- Les 4 niveaux d'intensité de la maquette initiale (Low/Medium/High/Severe)
  sont réduits aux **3 niveaux validés** (Low/Medium/Severe) pour le
  conventionnel ; le niveau `High` n'existe pas. Le niveau `s6` n'existe que
  pour le scénario islamique (pic historique NPL, pas un niveau d'intensité
  macro).
