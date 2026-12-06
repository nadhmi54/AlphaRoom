// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfilesSection from './ProfilesSection.jsx';
import {
  getStressTestingAggregates,
  getStressTestingResults,
} from './api/stressTestingApi.js';

vi.mock('./api/stressTestingApi.js', () => ({
  getStressTestingAggregates: vi.fn(),
  getStressTestingResults: vi.fn(),
}));

const BASE_AGGREGATES = {
  items: [
    {
      scenarioId: 'EBA_BASELINE',
      scenarioComponent: 'eba_declared',
      scenarioVariant: 'none',
      period: '2027',
      indicator: 'cet1_ratio',
      valueType: 'level',
      bankCategory: 'conventional',
      aggregationMethod: 'median',
      value: 17.39,
      unit: '%',
      currency: 'EUR',
      nCalculated: 64,
      nPartial: 0,
      nUnavailable: 0,
      nNotApplicable: 0,
      bankCount: 64,
      bankIdsHash: 'bankhash',
      isAdditive: false,
      warnings: '',
      traceabilityHash: 'agghash-median',
    },
    {
      scenarioId: 'EBA_BASELINE',
      scenarioComponent: 'eba_declared',
      scenarioVariant: 'none',
      period: '2027',
      indicator: 'cet1_ratio',
      valueType: 'level',
      bankCategory: 'conventional',
      aggregationMethod: 'p90',
      value: 18.2,
      unit: '%',
      currency: 'EUR',
      nCalculated: 64,
      nPartial: 0,
      nUnavailable: 0,
      nNotApplicable: 0,
      bankCount: 64,
      bankIdsHash: 'bankhash',
      isAdditive: false,
      warnings: '',
      traceabilityHash: 'agghash-p90',
    },
  ],
};

const BASE_RESULTS = {
  items: [
    {
      resultId: 'R-BASE',
      bankId: 'B1',
      entityId: 'B1',
      entityName: 'Banque Un',
      bankCategory: 'conventional',
      countryIso2: 'FR',
      entityLevel: 'bank',
      scenarioId: 'EBA_BASELINE',
      scenarioComponent: 'eba_declared',
      scenarioVariant: 'none',
      period: '2027',
      indicator: 'cet1_ratio',
      valueType: 'level',
      baselineValue: 17.1,
      stressedValue: 17.4,
      absoluteChange: 0.29,
      relativeChange: 0.017,
      unit: '%',
      currency: 'EUR',
      formulaId: 'F-07',
      calculationStatus: 'CALCULATED',
      isEbaDeclared: true,
      isAdditive: false,
      isAlias: false,
      duplicateOf: null,
      severityWarning: false,
      traceabilityHash: 'reshash-base',
    },
    {
      resultId: 'R-ALIAS',
      bankId: 'B1',
      entityId: 'B1',
      entityName: 'Banque Un',
      bankCategory: 'conventional',
      countryIso2: 'FR',
      entityLevel: 'bank',
      scenarioId: 'EBA_BASELINE',
      scenarioComponent: 'eba_declared',
      scenarioVariant: 'none',
      period: '2027',
      indicator: 'cet1_ratio',
      valueType: 'level',
      baselineValue: 17.1,
      stressedValue: 17.4,
      absoluteChange: 0.29,
      relativeChange: 0.017,
      unit: '%',
      currency: 'EUR',
      formulaId: 'F-16',
      calculationStatus: 'CALCULATED',
      isEbaDeclared: true,
      isAdditive: false,
      isAlias: true,
      duplicateOf: 'F-13',
      severityWarning: false,
      traceabilityHash: 'reshash-alias',
    },
  ],
};

const SEVERE_AGGREGATES = {
  items: [
    {
      scenarioId: 'S6_ASSET_QUALITY',
      scenarioComponent: 'bank',
      scenarioVariant: 'severe',
      period: '2027',
      indicator: 'stage3_share_severe',
      valueType: 'level',
      bankCategory: 'conventional',
      aggregationMethod: 'median',
      value: 8.34,
      unit: '%',
      currency: 'EUR',
      nCalculated: 64,
      nPartial: 0,
      nUnavailable: 0,
      nNotApplicable: 0,
      bankCount: 64,
      bankIdsHash: 'severehash',
      isAdditive: false,
      warnings: 'severity_warning',
      traceabilityHash: 'agghash-severe',
    },
    {
      scenarioId: 'S6_ASSET_QUALITY',
      scenarioComponent: 'bank',
      scenarioVariant: 'severe',
      period: '2027',
      indicator: 'stage3_share_severe',
      valueType: 'level',
      bankCategory: 'conventional',
      aggregationMethod: 'sum',
      value: 9999,
      unit: '%',
      currency: 'EUR',
      nCalculated: 64,
      nPartial: 0,
      nUnavailable: 0,
      nNotApplicable: 0,
      bankCount: 64,
      bankIdsHash: 'severehash',
      isAdditive: false,
      warnings: '',
      traceabilityHash: 'agghash-sum',
    },
  ],
};

const SEVERE_RESULTS = {
  items: [
    {
      resultId: 'R-SEVERE',
      bankId: 'B2',
      entityId: 'B2',
      entityName: 'Banque Deux',
      bankCategory: 'conventional',
      countryIso2: 'DE',
      entityLevel: 'bank',
      scenarioId: 'S6_ASSET_QUALITY',
      scenarioComponent: 'bank',
      scenarioVariant: 'severe',
      period: '2027',
      indicator: 'stage3_share_severe',
      valueType: 'level',
      baselineValue: 2.2,
      stressedValue: 7.0,
      absoluteChange: 4.8,
      relativeChange: 2.18,
      unit: '%',
      currency: 'EUR',
      formulaId: 'F-20',
      calculationStatus: 'CALCULATED',
      isEbaDeclared: false,
      isAdditive: false,
      isAlias: false,
      duplicateOf: null,
      severityWarning: true,
      traceabilityHash: 'reshash-severe',
    },
  ],
};

const MACRO_RESULTS = {
  items: [
    {
      resultId: 'R-MACRO',
      bankId: '',
      entityId: 'FR',
      entityName: 'France',
      bankCategory: 'macro',
      countryIso2: 'FR',
      entityLevel: 'country',
      scenarioId: 'S1_RECESSION',
      scenarioComponent: 'macro',
      scenarioVariant: 'central',
      period: '2027',
      indicator: 'gdp_real',
      valueType: 'shock',
      baselineValue: 1.2,
      stressedValue: -2.4,
      absoluteChange: -3.6,
      relativeChange: null,
      unit: '%',
      currency: '',
      formulaId: 'F-50',
      calculationStatus: 'CALCULATED',
      isEbaDeclared: false,
      isAdditive: false,
      isAlias: false,
      duplicateOf: null,
      severityWarning: false,
      traceabilityHash: 'reshash-macro',
    },
  ],
};

const OBSERVED_RESULTS = {
  items: [
    {
      resultId: 'R-OBSERVED',
      bankId: 'ALRAJHI',
      entityId: 'ALRAJHI',
      entityName: 'Al Rajhi',
      bankCategory: 'islamic',
      countryIso2: 'SA',
      entityLevel: 'bank',
      scenarioId: 'OBSERVED_HISTORY',
      scenarioComponent: 'observed',
      scenarioVariant: 'none',
      period: '2025',
      indicator: 'lcr',
      valueType: 'level',
      baselineValue: 168.7,
      stressedValue: null,
      absoluteChange: null,
      relativeChange: null,
      unit: '%',
      currency: 'SAR',
      formulaId: 'F-41',
      calculationStatus: 'CALCULATED',
      isEbaDeclared: false,
      isAdditive: false,
      isAlias: false,
      duplicateOf: null,
      severityWarning: false,
      traceabilityHash: 'reshash-observed',
    },
  ],
};

function renderSection() {
  return render(<ProfilesSection />);
}

beforeEach(() => {
  vi.clearAllMocks();

  getStressTestingAggregates.mockImplementation(async ({ scenarioId }) => {
    if (scenarioId === 'S6_ASSET_QUALITY') return SEVERE_AGGREGATES;
    if (scenarioId === 'S1_RECESSION') return { items: [] };
    return BASE_AGGREGATES;
  });

  getStressTestingResults.mockImplementation(async ({ scenarioId }) => {
    if (scenarioId === 'S6_ASSET_QUALITY') return SEVERE_RESULTS;
    if (scenarioId === 'S1_RECESSION') return MACRO_RESULTS;
    return BASE_RESULTS;
  });
});

describe('ProfilesSection — explorateur de profils', () => {
  it('affiche les ancrages approuvés et les agrégats median / p90 sans somme', async () => {
    renderSection();

    expect(screen.getByText('Low')).toBeInTheDocument();
    expect(screen.getByText('Medium')).toBeInTheDocument();
    expect(screen.getByText('Severe')).toBeInTheDocument();
    expect(screen.getByText('Référence EBA — pas un stress')).toBeInTheDocument();
    expect(screen.getByText('Deux acceptions distinctes, jamais fusionnées')).toBeInTheDocument();

    // Libellés principaux : ils décrivent le scénario Phase 9, pas un niveau calibré.
    expect(screen.getAllByText('EBA Baseline — pas un stress').length).toBeGreaterThan(0);
    expect(screen.getAllByText('EBA adverse / S6 central').length).toBeGreaterThan(0);
    expect(screen.getAllByText('S6 sévère — variante p90').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('S7 combiné — macro + exposition descriptive').length,
    ).toBeGreaterThan(0);
    // Low / Medium / Severe restent explicitement secondaires et non calibrés.
    expect(screen.getByText(/Low \/ Medium \/ Severe sont secondaires/)).toBeInTheDocument();

    expect(await screen.findByText('17.39')).toBeInTheDocument();
    expect(screen.getByText('18.2')).toBeInTheDocument();
    expect(screen.getAllByText('median').length).toBeGreaterThan(0);
    expect(screen.getAllByText('p90').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Contenu EBA déclaré').length).toBeGreaterThan(0);

    const aggregateCall = getStressTestingAggregates.mock.calls[0][0];
    expect(aggregateCall).toMatchObject({
      scenarioId: 'EBA_BASELINE',
      period: '2027',
      indicator: 'cet1_ratio',
      page: 1,
      limit: 200,
    });
    expect(aggregateCall.aggregationMethod).toBeUndefined();
    expect(screen.queryByText('9999')).not.toBeInTheDocument();
  });

  it('présente S1 comme un scénario macro sans impact bancaire', async () => {
    renderSection();

    fireEvent.click(screen.getByRole('button', { name: /S1 — récession/ }));

    expect(await screen.findByText('Aucun impact bancaire transmis')).toBeInTheDocument();
    expect(screen.getByText(/F-51 \(transmission macro/)).toBeInTheDocument();
    expect(await screen.findByText('France')).toBeInTheDocument();

    const resultCall = getStressTestingResults.mock.calls.at(-1)[0];
    expect(resultCall).toMatchObject({
      scenarioId: 'S1_RECESSION',
      period: '2027',
      indicator: 'gdp_real',
      page: 1,
      limit: 200,
    });
    expect(resultCall.bankCategory).toBeUndefined();
  });

  it('masque un agrégat par somme et signale les inversions de sévérité', async () => {
    renderSection();

    fireEvent.click(screen.getAllByRole('button', { name: /S6 sévère — variante p90/ })[0]);

    expect(await screen.findByText('Agrégat bloqué par le garde-fou.')).toBeInTheDocument();
    expect(screen.getByText('Inversion de sévérité.')).toBeInTheDocument();
    expect(screen.getAllByText('severe < central').length).toBeGreaterThan(0);
    expect(screen.queryByText('9999')).not.toBeInTheDocument();
    expect(await screen.findByText('8.34')).toBeInTheDocument();
  });

  it('transmet la catégorie bancaire fixe du profil islamique', async () => {
    renderSection();

    fireEvent.click(screen.getByRole('button', { name: /Couverture islamique/ }));

    await waitFor(() => {
      expect(
        getStressTestingResults.mock.calls.some(
          ([query]) => query.scenarioId === 'S6_ASSET_QUALITY' && query.bankCategory === 'islamic',
        ),
      ).toBe(true);
    });

    const aggregateCall = getStressTestingAggregates.mock.calls.find(
      ([query]) => query.scenarioId === 'S6_ASSET_QUALITY',
    );
    expect(aggregateCall[0].bankCategory).toBe('islamic');
  });

  it('affiche une valeur observée comme observée, jamais comme un stress', async () => {
    getStressTestingResults.mockImplementation(async ({ scenarioId }) => {
      if (scenarioId === 'OBSERVED_HISTORY') return OBSERVED_RESULTS;
      if (scenarioId === 'S6_ASSET_QUALITY') return SEVERE_RESULTS;
      return BASE_RESULTS;
    });

    renderSection();
    fireEvent.click(screen.getByRole('button', { name: /Couverture islamique/ }));

    expect(await screen.findByText('168.7')).toBeInTheDocument();
    expect(screen.getAllByText('Observé').length).toBeGreaterThan(0);
    expect(screen.getByText('Al Rajhi')).toBeInTheDocument();
    // La valeur observée est portée par baseline_value ; le stressé reste absent.
  });

  it('exclut les alias par défaut puis les affiche sur demande', async () => {
    renderSection();
    await screen.findByText('17.39');

    expect(screen.getByText('Alias F-16 exclus.')).toBeInTheDocument();
    expect(screen.queryByText('alias F-16')).not.toBeInTheDocument();
    expect(getStressTestingResults.mock.calls.at(-1)[0].includeAliases).toBeUndefined();

    fireEvent.click(screen.getByLabelText(/Inclure les alias F-16/));

    await waitFor(() => {
      expect(getStressTestingResults.mock.calls.at(-1)[0].includeAliases).toBe(true);
    });
    expect(await screen.findByText('alias F-16')).toBeInTheDocument();
  });
});
