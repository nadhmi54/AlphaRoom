import { describe, expect, it } from 'vitest';
import {
  ADDITIVITY_POLICY,
  LEVEL_ANCHORS,
  PROFILE_CATALOGUE,
  assertProfileComposition,
  findProfile,
  hasAggregateGuardViolation,
  inspectAggregates,
  inspectResults,
  partitionAggregates,
} from './profiles.js';

describe('catalogue de profils', () => {
  it('expose des identifiants uniques et au moins un scénario par profil', () => {
    const ids = PROFILE_CATALOGUE.map((profile) => profile.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const profile of PROFILE_CATALOGUE) {
      expect(profile.scenarios.length).toBeGreaterThan(0);
      expect(profile.disclaimers.length).toBeGreaterThan(0);
    }
  });

  it('mappe les trois ancrages approuvés', () => {
    const low = LEVEL_ANCHORS.find((anchor) => anchor.id === 'low');
    const medium = LEVEL_ANCHORS.find((anchor) => anchor.id === 'medium');
    const severe = LEVEL_ANCHORS.find((anchor) => anchor.id === 'severe');

    expect(low.profileIds).toEqual(['P_BASE']);
    expect(medium.profileIds).toEqual(['P_ADVERSE']);
    expect(severe.profileIds).toEqual(['P_SEVERE_P90', 'P_COMBINED']);
    expect(findProfile('P_BASE').level).toBe('low');
    expect(findProfile('P_ADVERSE').level).toBe('medium');
    expect(findProfile('P_COMBINED').level).toBe('severe');
  });

  it('aligne les libellés principaux sur les scénarios Phase 9', () => {
    expect(findProfile('P_BASE').label).toBe('EBA Baseline — pas un stress');
    expect(findProfile('P_ADVERSE').label).toBe('EBA adverse / S6 central');
    expect(findProfile('P_SEVERE_P90').label).toBe('S6 sévère — variante p90');
    expect(findProfile('P_COMBINED').label).toBe(
      'S7 combiné — macro + exposition descriptive',
    );

    // Low / Medium / Severe ne restent que des libellés secondaires.
    expect(findProfile('P_BASE').levelLabel).toBe('Low (ancrage)');
    expect(findProfile('P_ADVERSE').levelLabel).toBe('Medium (ancrage)');
    expect(findProfile('P_SEVERE_P90').levelLabel).toBe('Severe (variante)');
    expect(findProfile('P_COMBINED').levelLabel).toBe('Severe (combiné)');
  });

  it('interdit de mélanger S6 et S7 ou un canal macro et S6', () => {
    for (const profile of PROFILE_CATALOGUE) {
      expect(assertProfileComposition(profile)).toBe(true);
    }
    expect(() =>
      assertProfileComposition({
        id: 'INVALID',
        scenarios: [{ scenarioId: 'S6_ASSET_QUALITY' }, { scenarioId: 'S7_COMBINED_SEVERE' }],
      }),
    ).toThrow(/S6 et S7/);
    expect(() =>
      assertProfileComposition({
        id: 'INVALID',
        scenarios: [{ scenarioId: 'S1_RECESSION' }, { scenarioId: 'S6_ASSET_QUALITY' }],
      }),
    ).toThrow(/canal macro/);
  });

  it('interdit toute agrégation par somme ou additive', () => {
    expect(ADDITIVITY_POLICY).toEqual({
      additive: false,
      sumsAllowed: false,
      crossCurrencyAggregation: false,
      currencyConversion: false,
      interpolation: false,
      scaling: false,
      zeroSubstitution: false,
    });
  });

  it('ne propose que des indicateurs réellement présents par scénario', () => {
    const base = findProfile('P_BASE').scenarios[0];
    const adverse = findProfile('P_ADVERSE').scenarios[0];
    const severe = findProfile('P_SEVERE_P90').scenarios[0];
    const islamic = findProfile('P_ISLAMIC').scenarios[0];
    const observed = findProfile('P_ISLAMIC').scenarios[1];

    expect(base.indicators).toHaveLength(15);
    expect(base.indicators).toContain('cet1_baseline');
    expect(adverse.indicators).toHaveLength(25);
    expect(adverse.indicators).not.toContain('cet1_baseline');
    expect(adverse.indicators).toContain('coverage_stage3_stress');
    expect(severe.indicators).toEqual([
      'stage3_share_severe',
      'stage3_exposure_severe',
      'provisions_stage3_severe',
    ]);
    expect(islamic.indicators).toEqual(['npl_stress', 'delta_npl', 'e_npl_stress']);
    expect(observed.indicators).toEqual(['lcr', 'nsfr']);
  });

  it('ne décrit F-51 que comme indisponible et ne contient aucun coefficient', () => {
    const serialized = JSON.stringify(PROFILE_CATALOGUE);
    expect(serialized).toMatch(/F-51/);
    expect(serialized).toMatch(/UNAVAILABLE/);
    expect(serialized).not.toMatch(/elasticity|coefficient|beta/i);
  });
});

describe('garde-fous de lecture', () => {
  it('bloque les agrégats par somme, additifs ou de méthode inconnue', () => {
    const median = { aggregationMethod: 'median', isAdditive: false, traceabilityHash: 'a' };
    const sum = { aggregationMethod: 'sum', isAdditive: false, traceabilityHash: 'b' };
    const additive = { aggregationMethod: 'p90', isAdditive: true, traceabilityHash: 'c' };
    const unknown = { aggregationMethod: 'average', isAdditive: false, traceabilityHash: 'd' };

    const inspection = inspectAggregates([median, sum, additive, unknown]);

    expect(inspection.allowed).toEqual([median]);
    expect(inspection.sumRows).toEqual([sum]);
    expect(inspection.additiveRows).toEqual([additive]);
    expect(inspection.unsupportedRows).toEqual([unknown]);
    expect(hasAggregateGuardViolation(inspection)).toBe(true);
  });

  it('bloque les positions additives et exclut les alias par défaut', () => {
    const normal = { resultId: '1', isAdditive: false, isAlias: false, severityWarning: false };
    const additive = { resultId: '2', isAdditive: true, isAlias: false, severityWarning: false };
    const alias = { resultId: '3', isAdditive: false, isAlias: true, severityWarning: false };
    const severity = { resultId: '4', isAdditive: false, isAlias: false, severityWarning: true };

    const excluded = inspectResults([normal, additive, alias, severity]);
    expect(excluded.allowed).toEqual([normal, severity]);
    expect(excluded.aliasRows).toEqual([alias]);
    expect(excluded.severityWarnings).toEqual([severity]);

    const included = inspectResults([normal, additive, alias, severity], { includeAliases: true });
    expect(included.allowed).toEqual([normal, alias, severity]);
  });

  it('sépare les unités et devises sans jamais les additionner', () => {
    const rows = [
      { indicator: 'cet1_ratio', unit: '%', currency: 'EUR', aggregationMethod: 'median' },
      { indicator: 'cet1_ratio', unit: '%', currency: 'EUR', aggregationMethod: 'p90' },
      { indicator: 'cet1_ratio', unit: '%', currency: 'USD', aggregationMethod: 'median' },
      { indicator: 'delta_cet1', unit: 'M EUR', currency: 'EUR', aggregationMethod: 'median' },
    ];

    const partitions = partitionAggregates(rows);

    expect(partitions).toHaveLength(3);
    expect(partitions.map((partition) => `${partition.unit}|${partition.currency}`)).toEqual([
      '%|EUR',
      '%|USD',
      'M EUR|EUR',
    ]);
    expect(partitions[0].rows).toHaveLength(2);
  });

  it('marque les profils macro comme sans impact bancaire et S7 comme dupliqué', () => {
    for (const profile of PROFILE_CATALOGUE.filter((item) => item.level === 'macro')) {
      expect(profile.hasBankImpact).toBe(false);
      expect(profile.disclaimers.join(' ')).toMatch(/F-51/);
    }
    expect(findProfile('P_COMBINED').duplicateOf).toBe('S6_CENTRAL');
    expect(findProfile('P_SEVERE_P90').disclaimers.join(' ')).toMatch(/severity_warning/);
    expect(findProfile('P_ISLAMIC').defaultBankCategory).toBe('islamic');
  });
});
