import { describe, expect, it } from 'vitest';
import { AiStressTestingService } from './ai-stress-testing.service.js';
import type { StressGridBankPrediction } from './ai-stress-testing.types.js';
import {
  CALIBRATION,
  CATALOG,
  COMPARISON,
  STRESS_GRID,
  TRAINING,
  XAI_EXPLANATIONS,
} from './lab-snapshot.js';

const GRID_ENTRY_NAMES = [
  'mean',
  'median',
  'ridge',
  'lasso',
  'random_forest',
  'xgboost',
  'gradient_boosting',
];

const GRID_TARGET_NAMES = [
  'stage3_share_total',
  'npl_ratio',
  'coverage_ratio',
  'cet1_ratio',
  'cost_of_risk',
  'roa',
  'roe',
];

describe('AiStressTestingService', () => {
  const service = new AiStressTestingService();

  it('expose un catalogue UX conforme aux 9 points validés', () => {
    const catalog = service.getCatalog();
    expect(catalog.snapshot.snapshotId).toBe('SNAPSHOT_2026-12-05');
    expect(catalog.snapshot.backendNeverComputes).toBe(true);
    expect(catalog.features).toHaveLength(6);
    expect(catalog.features.map((f) => f.name)).toEqual([
      'gdp_growth',
      'unemployment_rate',
      'real_estate_growth',
      'long_term_rate',
      'log_total_exposure',
      'irb_share',
    ]);
    expect(catalog.stressLevels).toHaveLength(3);
    expect(catalog.bankCategories).toHaveLength(2);
    expect(catalog.targets.filter((t) => t.exposed)).toHaveLength(7);
    expect(catalog.targets.map((t) => t.column)).toEqual(GRID_TARGET_NAMES);
    const synthetic = catalog.targets.find((t) => t.column === 'npl_ratio');
    expect(synthetic?.trainingData).toContain('never calibrated on real data');
    expect(catalog.models.filter((m) => m.kind !== 'baseline')).toHaveLength(5);
  });

  it('documente les chocs numériques des 3 niveaux de stress (pas de simples étiquettes)', () => {
    const catalog = service.getCatalog();
    const severe = catalog.stressLevels.find((l) => l.level === 'severe');
    expect(severe?.shocks).toEqual({
      gdpGrowth: -6.0,
      unemploymentRate: 5.0,
      realEstateGrowth: -8.0,
      longTermRate: 1.5,
    });
    expect(severe?.calibration).toBe('PROPOSED');
    expect(severe?.rationale).toContain('not calibrated on real data');
    const medium = catalog.stressLevels.find((l) => l.level === 'medium');
    expect(medium?.shocks.gdpGrowth).toBe(-3.0);
    const low = catalog.stressLevels.find((l) => l.level === 'low');
    expect(low?.shocks.gdpGrowth).toBe(-1.0);
  });

  it('reste dans la gouvernance : flags PENDING, aucune validation réelle', () => {
    const catalog = service.getCatalog();
    expect(catalog.governance).toEqual({
      p2bU14_1: 'PENDING',
      p2bU12: 'PENDING',
      p2bU08: 'PENDING',
      p2bC52_54_55: 'PENDING',
      realDataValidated: false,
    });
  });

  it('sert la comparaison scope A avec deltas signés synthétique - réel', () => {
    const comparison = service.getComparison();
    expect(comparison.status).toBe('DESIGN_COMPARISON');
    expect(comparison.realDataValidated).toBe(false);
    expect(comparison.synthetic.n).toBe(576);
    expect(comparison.real.n).toBe(448);
    expect(comparison.deltas.mean).toBeCloseTo(0.026009, 6);
    expect(comparison.perPeriod).toHaveLength(4);
    expect(comparison.perPeriod[0]).toMatchObject({
      period: 2024,
      deltaMean: 0.038933,
    });
    expect(comparison.provenance.noPersistence).toBe(true);
  });

  it('sert la calibration scope B avec les 7 coefficients exacts', () => {
    const calibration = service.getCalibration();
    expect(calibration.status).toBe('SCOPE_B_OLS_LOGIT');
    expect(calibration.coefficients.alpha).toBeCloseTo(-10.346054, 6);
    expect(calibration.coefficients.beta_gdp).toBeCloseTo(0.050163, 6);
    expect(calibration.coefficients.beta_irb_share).toBeCloseTo(-0.546438, 6);
    expect(calibration.residualStd).toBeCloseTo(0.795124, 6);
    expect(calibration.rows).toEqual({
      total: 64,
      used: 62,
      excludedShareDomain: 2,
      excludedNonFinite: 0,
    });
    expect(calibration.optIn).toBe(true);
    expect(calibration.defaultConfigUntouched).toBe(true);
  });

  it('sert les métriques scope C avec réconciliation MATCH', () => {
    const training = service.getTraining();
    expect(training.status).toBe('SCOPE_C_REAL_TRAINING');
    expect(training.split).toEqual({
      strategy: 'bank_holdout',
      trainBanks: 32,
      testBanks: 32,
      seed: 20261205,
    });
    expect(training.reconciliation).toBe('MATCH');
    expect(training.entries).toHaveLength(7);
    const forest = training.entries.find((e) => e.entry === 'random_forest');
    expect(forest?.mae).toBeCloseTo(0.00481, 6);
    expect(forest?.r2).toBeCloseTo(0.466341, 6);
    const mean = training.entries.find((e) => e.entry === 'mean');
    expect(mean?.kind).toBe('baseline');
    expect(training.guardrails.noTuning).toBe(true);
    expect(training.guardrails.noPersistence).toBe(true);
  });

  it('retourne des copies : muter la réponse ne modifie pas le snapshot', () => {
    const first = service.getCatalog();
    first.features[0].name = 'MUTATED';
    first.stressLevels.pop();
    const second = service.getCatalog();
    expect(second.features[0].name).toBe('gdp_growth');
    expect(second.stressLevels).toHaveLength(3);
  });

  it('sert la grille de stress figée du scope E : 46 scénarios précalculés', () => {
    const grid = service.getStressGrid();
    expect(grid.status).toBe('SCOPE_E_STRESS_GRID');
    expect(grid.targetNames).toEqual(GRID_TARGET_NAMES);
    expect(grid.scenarioCount).toBe(46);
    expect(grid.subsetCount).toBe(15);
    expect(grid.bankCategories).toEqual(['conventional', 'islamic']);
    expect(grid.conventionalBanks).toBe(64);
    expect(grid.islamicBanks).toBe(11);
    expect(grid.baselinesConstantAcrossShocks).toBe(true);
    expect(grid.entryNames).toEqual(GRID_ENTRY_NAMES);
    expect(grid.scenarios).toHaveLength(46);

    const conventional = grid.scenarios.filter(
      (s) => s.bankCategory === 'conventional',
    );
    const islamic = grid.scenarios.filter(
      (s) => s.bankCategory === 'islamic',
    );
    expect(conventional).toHaveLength(45);
    expect(islamic).toHaveLength(1);
    const combos = new Set(
      conventional.map(
        (s) => `${s.level}|${[...s.shockedFeatures].sort().join('+')}`,
      ),
    );
    expect(combos.size).toBe(45);
    for (const scenario of conventional) {
      expect(scenario.banks).toHaveLength(64);
      const ids = scenario.banks.map((b) => b.bankId);
      expect(new Set(ids).size).toBe(64);
      for (const bank of scenario.banks) {
        expect(bank.bankId.length).toBeGreaterThan(0);
        expect(bank.countryId.length).toBeGreaterThan(0);
        expect(bank.targets.map((t) => t.target)).toEqual(GRID_TARGET_NAMES);
        for (const target of bank.targets) {
          expect(target.entries.map((e) => e.entry)).toEqual(GRID_ENTRY_NAMES);
          for (const entry of target.entries) {
            expect(Number.isFinite(entry.value)).toBe(true);
          }
        }
      }
    }
    const s6 = islamic[0];
    expect(s6.level).toBe('s6');
    expect(s6.shockedFeatures).toEqual([]);
    expect(s6.banks.map((b) => b.bankId)).toEqual([
      'ALRAJHI',
      'DIB',
      'KFH',
      'ALINMA',
      'ALBILAD',
      'ADIB',
      'SIB',
      'BOUBYAN',
      'QIB',
      'MASRAF',
      'ALBARAKA',
    ]);
    expect(s6.banks.map((b) => b.countryId)).toEqual([
      'SA',
      'AE',
      'KW',
      'SA',
      'SA',
      'AE',
      'AE',
      'KW',
      'QA',
      'QA',
      'BH',
    ]);
    for (const scenario of grid.scenarios) {
      expect(scenario.targets.map((t) => t.target)).toEqual(GRID_TARGET_NAMES);
      for (const target of scenario.targets) {
        expect(target.entries.map((e) => e.entry)).toEqual(GRID_ENTRY_NAMES);
        for (const entry of target.entries) {
          expect(
            entry.aggregatedMean === null ||
              Number.isFinite(entry.aggregatedMean),
          ).toBe(true);
          expect(
            entry.aggregatedMedian === null ||
              Number.isFinite(entry.aggregatedMedian),
          ).toBe(true);
        }
      }
    }
  }, 30000);

  it('porte les prédictions par banque : 64 LEI réels + 11 banques islamiques réelles', () => {
    const grid = service.getStressGrid();
    const first = grid.scenarios.find(
      (s) => s.bankCategory === 'conventional',
    );
    expect(first).toBeDefined();
    const ids = first?.banks.map((b) => b.bankId);
    expect(grid.provenance.perBank.conventional).toContain('64 real banks');
    expect(ids).toHaveLength(64);

    const stage3Of = (bank: StressGridBankPrediction) =>
      bank.targets.find((t) => t.target === 'stage3_share_total')?.entries;
    const entryValue = (
      bank: StressGridBankPrediction,
      entry: string,
    ) => stage3Of(bank)?.find((e) => e.entry === entry)?.value;

    const meanConstant = entryValue(first!.banks[0], 'mean');
    const medianConstant = entryValue(first!.banks[0], 'median');
    for (const scenario of grid.scenarios.filter(
      (s) => s.bankCategory === 'conventional',
    )) {
      for (const bank of scenario.banks) {
        expect(entryValue(bank, 'mean')).toBe(meanConstant);
        expect(entryValue(bank, 'median')).toBe(medianConstant);
      }
    }
    const ridgeValues = first?.banks.map(
      (b) => entryValue(b, 'ridge') ?? 0,
    );
    expect(new Set(ridgeValues).size).toBeGreaterThan(1);
    expect(grid.provenance.perBank.islamic).toContain('11 real islamic banks');
    expect(grid.provenance.perBank.islamic).toContain('aggregated option');

    const islamicScenario = grid.scenarios.find(
      (s) => s.bankCategory === 'islamic',
    );
    expect(islamicScenario?.banks.map((b) => b.bankId)).toEqual([
      'ALRAJHI',
      'DIB',
      'KFH',
      'ALINMA',
      'ALBILAD',
      'ADIB',
      'SIB',
      'BOUBYAN',
      'QIB',
      'MASRAF',
      'ALBARAKA',
    ]);
    expect(islamicScenario?.banks.map((b) => b.countryId)).toEqual([
      'SA',
      'AE',
      'KW',
      'SA',
      'SA',
      'AE',
      'AE',
      'KW',
      'QA',
      'QA',
      'BH',
    ]);
    const nplOf = (bank: StressGridBankPrediction) =>
      bank.targets.find((t) => t.target === 'npl_ratio')?.entries;
    const nplMean = (bank: StressGridBankPrediction) =>
      nplOf(bank)?.find((e) => e.entry === 'mean')?.value;
    expect(nplMean(islamicScenario!.banks[0])).toBe(0.95);
    expect(nplMean(islamicScenario!.banks[1])).toBe(6.52);
    expect(nplMean(islamicScenario!.banks[2])).toBe(2.58);
    const stage3Ridge = (bank: StressGridBankPrediction) =>
      stage3Of(bank)?.find((e) => e.entry === 'ridge')?.value;
    expect(Number.isFinite(stage3Ridge(islamicScenario!.banks[0]))).toBe(true);
    const dibStage3Mean = stage3Of(islamicScenario!.banks[1])?.find(
      (e) => e.entry === 'mean',
    )?.value;
    expect(dibStage3Mean).toBeNull();
    expect(grid.provenance.s6Npl).toEqual({
      ALRAJHI: { baseline: 0.75, stressed: 0.95 },
      DIB: { baseline: 2.65, stressed: 6.52 },
      KFH: { baseline: 1.51, stressed: 2.58 },
      ALINMA: { baseline: 0.92, stressed: 2.49 },
      ALBILAD: { baseline: 0.98, stressed: 1.47 },
      ADIB: { baseline: 2.8, stressed: 8.9 },
      SIB: { baseline: 5.9, stressed: 7.06 },
      BOUBYAN: { baseline: 1.1, stressed: 1.1 },
      QIB: { baseline: 1.65, stressed: 1.86 },
      MASRAF: { baseline: 5.11, stressed: 5.99 },
      ALBARAKA: { baseline: 4.01, stressed: 6.13 },
    });
  });

  it('fige les baselines de la grille : constantes pour les scénarios conventionnels', () => {
    const grid = service.getStressGrid();
    const first = grid.scenarios.find(
      (s) => s.bankCategory === 'conventional',
    );
    const baselineByTarget = new Map<string, number>();
    for (const target of first!.targets) {
      baselineByTarget.set(
        target.target,
        target.entries.find((e) => e.entry === 'mean')?.aggregatedMean ?? 0,
      );
    }
    for (const scenario of grid.scenarios.filter(
      (s) => s.bankCategory === 'conventional',
    )) {
      for (const target of scenario.targets) {
        const mean = target.entries.find((e) => e.entry === 'mean');
        const median = target.entries.find((e) => e.entry === 'median');
        const constant = baselineByTarget.get(target.target);
        expect(mean?.aggregatedMean).toBe(constant);
        expect(mean?.aggregatedMedian).toBe(constant);
        expect(median?.aggregatedMean).toBe(median?.aggregatedMedian);
      }
    }
  });

  it('garde la gouvernance du scope E : flags PENDING, aucune validation réelle', () => {
    const grid = service.getStressGrid();
    expect(grid.governance).toEqual({
      p2bU14_1: 'PENDING',
      p2bU12: 'PENDING',
      p2bU08: 'PENDING',
      p2bC52_54_55: 'PENDING',
      realDataValidated: false,
    });
    expect(grid.provenance.noTuning).toBe(true);
    expect(grid.provenance.noSelection).toBe(true);
    expect(grid.provenance.noRanking).toBe(true);
    expect(grid.provenance.noPersistence).toBe(true);
    expect(grid.provenance.shockTable.severe).toEqual({
      gdpGrowth: -6.0,
      unemploymentRate: 5.0,
      realEstateGrowth: -8.0,
      longTermRate: 1.5,
    });
    expect(grid.provenance.shockTable.s6).toEqual({
      gdpGrowth: 0,
      unemploymentRate: 0,
      realEstateGrowth: 0,
      longTermRate: 0,
    });
    expect(grid.provenance.s6Npl.KFH).toEqual({
      baseline: 1.51,
      stressed: 2.58,
    });
    expect(grid.provenance.targets).toEqual(GRID_TARGET_NAMES);
    expect(grid.provenance.syntheticTargets).toContain(
      'never calibrated on real data',
    );
    expect(grid.snapshot.backendNeverComputes).toBe(true);
    expect(grid.snapshot.authorizedScopes).toContain('SCOPE_E');
  });

  it('retourne des copies de la grille : muter la réponse ne modifie pas le snapshot', () => {
    const first = service.getStressGrid();
    first.scenarios[0].targets[0].entries[0].aggregatedMean = -999;
    first.scenarios.pop();
    const second = service.getStressGrid();
    expect(second.scenarios).toHaveLength(46);
    expect(second.scenarios[0].targets[0].entries[0].aggregatedMean).not.toBe(
      -999,
    );
  });

  it('gèle les constantes sources', () => {
    expect(Object.isFrozen(COMPARISON)).toBe(true);
    expect(Object.isFrozen(TRAINING)).toBe(true);
    expect(Object.isFrozen(CALIBRATION)).toBe(true);
    expect(Object.isFrozen(CATALOG)).toBe(true);
    expect(Object.isFrozen(STRESS_GRID)).toBe(true);
    expect(Object.isFrozen(XAI_EXPLANATIONS)).toBe(true);
  });

  it('sert les explications XAI figées du scope F : 7 cibles x 5 familles x 6 features', () => {
    const xai = service.getXaiExplanations();
    expect(xai.status).toBe('SCOPE_F_XAI_FROZEN');
    expect(xai.stamp).toBe('2026-12-06T00:00:00+00:00');
    expect(xai.level).toBe('global_and_local');
    expect(xai.modelFeatures).toEqual([
      'gdp_growth',
      'unemployment_rate',
      'real_estate_growth',
      'long_term_rate',
      'log_total_exposure',
      'irb_share',
    ]);
    expect(xai.conventional.map((t) => t.target)).toEqual(GRID_TARGET_NAMES);
    for (const target of xai.conventional) {
      expect(Object.keys(target.families).sort()).toEqual([
        'gradient_boosting',
        'lasso',
        'random_forest',
        'ridge',
        'xgboost',
      ]);
      for (const family of Object.values(target.families)) {
        expect(family.features.map((f) => f.feature)).toEqual(
          xai.modelFeatures,
        );
        if (family.kind === 'linear') {
          expect(typeof family.intercept).toBe('number');
          for (const feature of family.features) {
            expect(typeof feature.coefficient).toBe('number');
            expect(['positive', 'negative', 'zero']).toContain(
              feature.direction,
            );
            expect(feature.importance).toBeGreaterThanOrEqual(0);
          }
        } else {
          expect(family.kind).toBe('tree_ensemble');
          expect(family.intercept).toBeNull();
          for (const feature of family.features) {
            expect(feature.coefficient).toBeNull();
            expect(feature.direction).toBeNull();
          }
          const sum = family.features.reduce(
            (acc, f) => acc + f.importance,
            0,
          );
          expect(sum).toBeCloseTo(1, 5);
        }
        expect(family.method.length).toBeGreaterThan(0);
      }
    }
  });

  it('documente baselines et provenance dentraînement par cible XAI', () => {
    const xai = service.getXaiExplanations();
    const stage3 = xai.conventional[0];
    expect(stage3.trainedOn).toContain('real BASE_2024');
    expect(stage3.trainedOn).toContain('bank_holdout 32/32');
    expect(stage3.baselines.mean.value).toBeCloseTo(0.014535, 6);
    expect(stage3.baselines.median.value).toBeCloseTo(0.015541, 6);
    expect(stage3.baselines.mean.rule).toContain('32 real training banks');
    for (const target of xai.conventional.slice(1)) {
      expect(target.trainedOn).toContain(
        'SYN-RUN-SCOPE-E-MULTITARGET',
      );
      expect(target.trainedOn).toContain(
        'never calibrated on real data',
      );
      expect(target.baselines.mean.rule).toContain(
        '18 synthetic training banks',
      );
      expect(Number.isFinite(target.baselines.mean.value)).toBe(true);
      expect(Number.isFinite(target.baselines.median.value)).toBe(true);
    }
  });

  it('porte les règles islamiques réelles du scope F : 11 banques, pics NPL S6', () => {
    const xai = service.getXaiExplanations();
    expect(xai.islamic.banks.map((b) => b.bankId)).toEqual([
      'ALRAJHI',
      'DIB',
      'KFH',
      'ALINMA',
      'ALBILAD',
      'ADIB',
      'SIB',
      'BOUBYAN',
      'QIB',
      'MASRAF',
      'ALBARAKA',
    ]);
    expect(xai.islamic.banks.map((b) => b.countryId)).toEqual([
      'SA',
      'AE',
      'KW',
      'SA',
      'SA',
      'AE',
      'AE',
      'KW',
      'QA',
      'QA',
      'BH',
    ]);
    expect(xai.islamic.modelsNote).toContain('pooled');
    expect(xai.islamic.modelsNote).toContain('11 banks');
    expect(xai.islamic.modelsNote).toContain('BANK-14');

    const s6Of = (bankId: string) =>
      xai.islamic.banks
        .find((b) => b.bankId === bankId)!
        .targets.find((t) => t.target === 'npl_ratio')!.s6;
    expect(s6Of('ALRAJHI')).toEqual({
      baseline: 0.75,
      baselineYear: 2025,
      stressed: 0.95,
      peakYear: 2018,
    });
    expect(s6Of('DIB')).toEqual({
      baseline: 2.65,
      baselineYear: 2025,
      stressed: 6.52,
      peakYear: 2021,
    });
    expect(s6Of('KFH')).toEqual({
      baseline: 1.51,
      baselineYear: 2025,
      stressed: 2.58,
      peakYear: 2016,
    });

    for (const bank of xai.islamic.banks) {
      expect(bank.targets.map((t) => t.target)).toEqual(GRID_TARGET_NAMES);
      for (const target of bank.targets) {
        if (target.n === 0) {
          expect(target.mean).toBeNull();
          expect(target.median).toBeNull();
          expect(target.yearMin).toBeNull();
          expect(target.yearMax).toBeNull();
        } else {
          expect(target.n).toBeGreaterThanOrEqual(1);
          expect(Number.isFinite(target.mean)).toBe(true);
          expect(Number.isFinite(target.median)).toBe(true);
          expect(target.yearMin).toBeLessThanOrEqual(target.yearMax!);
        }
        if (target.target === 'npl_ratio') {
          expect(target.s6).not.toBeNull();
          expect(target.s6!.baselineYear).toBe(target.yearMax);
          expect(target.s6!.stressed).toBeGreaterThanOrEqual(
            target.s6!.baseline,
          );
        } else {
          expect(target.s6).toBeNull();
        }
      }
    }
    const dibStage3 = xai.islamic.banks[1].targets[0];
    expect(dibStage3.n).toBe(0);
    expect(dibStage3.mean).toBeNull();
  });

  it('garde la gouvernance et la provenance du scope F : aucun calcul à la requête', () => {
    const xai = service.getXaiExplanations();
    expect(xai.governance).toEqual({
      p2bU14_1: 'PENDING',
      p2bU12: 'PENDING',
      p2bU08: 'PENDING',
      p2bC52_54_55: 'PENDING',
      realDataValidated: false,
    });
    expect(xai.provenance.hasShap).toBe(true);
    expect(xai.provenance.hasLime).toBe(true);
    expect(xai.provenance.hasLocalExplanations).toBe(true);
    expect(xai.provenance.conventionalLocalBanks).toBe(64);
    expect(xai.provenance.islamicLocalBanks).toBe(11);
    expect(xai.provenance.noLiveInference).toBe(true);
    expect(xai.provenance.noTuning).toBe(true);
    expect(xai.provenance.noSelection).toBe(true);
    expect(xai.provenance.noRanking).toBe(true);
    expect(xai.provenance.noPersistence).toBe(true);
    expect(xai.provenance.modelsIdenticalToGrid).toBe(true);
    expect(xai.provenance.frozen).toBe(true);
    expect(xai.provenance.shapVersion).toBe('0.54.1');
    expect(xai.provenance.limeVersion).toBe('0.2.0.1');
    expect(xai.provenance.shapSeed).toBe(20261206);
    expect(xai.provenance.limeSeed).toBe(20261206);
    expect(xai.provenance.limeNumSamples).toBe(500);
    expect(xai.provenance.computedAtLab).toContain('2026-12-06');
    expect(xai.provenance.mechanism).toContain('SHAP');
    expect(xai.provenance.mechanism).toContain('LIME');
    expect(xai.provenance.mechanism).toContain('64 real conventional banks');
    expect(xai.provenance.mechanism).toContain('11 real islamic banks');
    expect(xai.provenance.mechanism).toContain('No computation at request time');
    expect(xai.snapshot.backendNeverComputes).toBe(true);
    expect(xai.snapshot.authorizedScopes).toContain('SCOPE_F');
  });

  it('sert les explications SHAP et LIME figées pour les 7 cibles et 5 familles', () => {
    const xai = service.getXaiExplanations();
    const features = [
      'gdp_growth',
      'unemployment_rate',
      'real_estate_growth',
      'long_term_rate',
      'log_total_exposure',
      'irb_share',
    ];
    for (const target of xai.conventional) {
      for (const family of Object.values(target.families)) {
        expect(family.shap.method).toContain('SHAP');
        expect(family.lime.method).toContain('LIME');
        expect(family.shap.globalImportance.map((f) => f.feature)).toEqual(
          features,
        );
        for (const item of family.shap.globalImportance) {
          expect(item.importance).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(item.importance)).toBe(true);
        }
        expect(family.shap.localExplanations.length).toBeGreaterThan(0);
        expect(family.lime.localExplanations).toHaveLength(
          family.shap.localExplanations.length,
        );
        for (
          let i = 0;
          i < family.shap.localExplanations.length;
          i += 1
        ) {
          const shapLocal = family.shap.localExplanations[i];
          const limeLocal = family.lime.localExplanations[i];
          expect(limeLocal.instanceId).toBe(shapLocal.instanceId);
          expect(shapLocal.features.map((f) => f.feature)).toEqual(features);
          expect(shapLocal.contributions.map((f) => f.feature)).toEqual(
            features,
          );
          expect(limeLocal.contributions.map((f) => f.feature)).toEqual(
            features,
          );
          const reconstructed =
            shapLocal.baseValue +
            shapLocal.contributions.reduce((sum, f) => sum + f.value, 0);
          expect(reconstructed).toBeCloseTo(shapLocal.prediction, 3);
          expect(limeLocal.r2).toBeGreaterThanOrEqual(0);
          expect(limeLocal.r2).toBeLessThanOrEqual(1);
        }
      }
    }
    const expectedConventionalBanks = [
      ...new Set(
        xai.conventional[0].families.ridge.shap.localExplanations.map(
          (item) => item.bankId,
        ),
      ),
    ].sort();
    expect(expectedConventionalBanks).toHaveLength(64);
    for (const target of xai.conventional) {
      for (const family of Object.values(target.families)) {
        expect(family.shap.localExplanations).toHaveLength(64);
        expect(family.lime.localExplanations).toHaveLength(64);
        expect(
          [
            ...new Set(
              family.shap.localExplanations.map((item) => item.bankId),
            ),
          ].sort(),
        ).toEqual(expectedConventionalBanks);
      }
    }
  });

  it('porte les SHAP et LIME locaux des 11 banques islamiques', () => {
    const xai = service.getXaiExplanations();
    const features = [
      'gdp_growth',
      'unemployment_rate',
      'real_estate_growth',
      'long_term_rate',
      'log_total_exposure',
      'irb_share',
    ];
    expect(xai.islamic.targets.map((t) => t.target)).toEqual(GRID_TARGET_NAMES);
    const expectedBanks = xai.islamic.banks.map((b) => b.bankId).sort();
    expect(expectedBanks).toHaveLength(11);
    for (const target of xai.islamic.targets) {
      expect(target.trainedOn).toContain('pooled islamic panel');
      expect(Object.keys(target.families).sort()).toEqual([
        'gradient_boosting',
        'lasso',
        'random_forest',
        'ridge',
        'xgboost',
      ]);
      for (const family of Object.values(target.families)) {
        expect(family.shap.method).toContain('SHAP');
        expect(family.lime.method).toContain('LIME');
        expect(family.shap.globalImportance.map((f) => f.feature)).toEqual(
          features,
        );
        expect(family.shap.localExplanations).toHaveLength(11);
        expect(family.lime.localExplanations).toHaveLength(11);
        expect(
          [
            ...new Set(
              family.shap.localExplanations.map((item) => item.bankId),
            ),
          ].sort(),
        ).toEqual(expectedBanks);
        for (let i = 0; i < 11; i += 1) {
          const shapLocal = family.shap.localExplanations[i];
          const limeLocal = family.lime.localExplanations[i];
          expect(limeLocal.instanceId).toBe(shapLocal.instanceId);
          expect(shapLocal.features.map((f) => f.feature)).toEqual(features);
          const reconstructed =
            shapLocal.baseValue +
            shapLocal.contributions.reduce((sum, f) => sum + f.value, 0);
          expect(reconstructed).toBeCloseTo(shapLocal.prediction, 3);
          expect(limeLocal.r2).toBeGreaterThanOrEqual(0);
          expect(limeLocal.r2).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('retourne des copies XAI : muter la réponse ne modifie pas le snapshot', () => {
    const first = service.getXaiExplanations();
    first.conventional[0].families.ridge.features[0].importance = -999;
    first.conventional.pop();
    first.islamic.banks[0].targets[1].s6!.stressed = -1;
    first.islamic.targets[0].families.ridge.features[0].importance = -888;
    const second = service.getXaiExplanations();
    expect(second.conventional).toHaveLength(7);
    expect(
      second.conventional[0].families.ridge.features[0].importance,
    ).not.toBe(-999);
    expect(second.islamic.banks[0].targets[1].s6!.stressed).toBe(0.95);
    expect(
      second.islamic.targets[0].families.ridge.features[0].importance,
    ).not.toBe(-888);
  });
});
