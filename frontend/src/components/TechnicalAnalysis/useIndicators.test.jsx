import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/apiClient.js';
import { getAiIndicators } from '../../services/gameRoomService.js';
import { getMarketIndicators } from '../../services/marketService.js';
import RoomTechnicalPanel from './RoomTechnicalPanel.jsx';
import TechnicalAnalysisPanel from './TechnicalAnalysisPanel.jsx';
import { useMarketIndicators } from './useIndicators.js';

vi.mock('../../services/marketService.js', () => ({ getMarketIndicators: vi.fn() }));
vi.mock('../../services/gameRoomService.js', () => ({ getAiIndicators: vi.fn() }));

function Harness({ symbol }) {
  const state = useMarketIndicators(symbol, '6m');
  return <TechnicalAnalysisPanel idle={!symbol} {...state} symbolLabel={symbol ?? undefined} onRetry={state.reload} />;
}

const response = {
  available: true,
  symbol: 'AAPL',
  interval: 'day',
  asOf: '2026-12-05',
  generatedAt: '2026-12-06T10:00:00.000Z',
  source: 'Yahoo Finance',
  priceUnit: 'USD par action',
  rsiReading: 'neutral',
  indicators: {
    rsi14: { status: 'ok', value: 55, unit: '/100', required: 15, available: 130 },
    sma20: { status: 'ok', value: 220.5, unit: 'USD par action', required: 20, available: 130 },
    sma50: { status: 'insufficient', value: null, unit: 'USD par action', required: 50, available: 30 },
    atr14: { status: 'ok', value: 4.2, unit: 'USD par action', required: 15, available: 130 },
    support20: { status: 'ok', value: 210, unit: 'USD par action', required: 20, available: 130 },
    resistance20: { status: 'ok', value: 230, unit: 'USD par action', required: 20, available: 130 },
  },
  disclaimer: 'pas des prévisions',
};

describe('indicateurs du marché (hook)', () => {
  beforeEach(() => {
    vi.mocked(getMarketIndicators).mockReset();
    vi.mocked(getAiIndicators).mockReset();
  });

  it('ne fait aucun appel sans actif', () => {
    render(<Harness symbol={null} />);
    expect(getMarketIndicators).not.toHaveBeenCalled();
    expect(screen.getByText(/Choisis un actif/)).toBeInTheDocument();
  });

  it('charge puis affiche les indicateurs de l’actif', async () => {
    vi.mocked(getMarketIndicators).mockResolvedValue(response);
    render(<Harness symbol="AAPL" />);
    expect(await screen.findByTestId('ta-sma20')).toHaveTextContent('220,5');
    expect(getMarketIndicators).toHaveBeenCalledWith('AAPL', '6m');
    expect(screen.getByTestId('ta-sma50')).toHaveTextContent('Données insuffisantes');
  });

  it('erreur serveur : message et nouvel essai', async () => {
    vi.mocked(getMarketIndicators).mockRejectedValueOnce(new ApiError(500, 'Erreur interne.')).mockResolvedValueOnce(response);
    render(<Harness symbol="AAPL" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur interne.');
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }));
    expect(await screen.findByTestId('ta-sma20')).toBeInTheDocument();
  });

  it('actif hors registre (404) : message « pas d’historique » et non une panne', async () => {
    vi.mocked(getMarketIndicators).mockRejectedValue(new ApiError(404, 'Actif inconnu : BNBUSDT.'));
    render(<Harness symbol="BNBUSDT" />);
    expect(await screen.findByTestId('ta-unavailable')).toHaveTextContent(/Pas d’historique journalier/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('RoomTechnicalPanel (Game Room)', () => {
  beforeEach(() => {
    vi.mocked(getAiIndicators).mockReset();
  });

  it('reste fermé et muet tant qu’on ne l’ouvre pas, puis interroge la salle', async () => {
    vi.mocked(getAiIndicators).mockResolvedValue({
      available: true,
      symbol: 'XAU/USD',
      interval: 'minute',
      asOfMinute: 12,
      durationMinutes: 30,
      priceUnit: '$US',
      rsiReading: null,
      indicators: {
        rsi14: { status: 'insufficient', value: null, unit: '/100', required: 15, available: 13 },
        sma20: { status: 'insufficient', value: null, unit: '$US', required: 20, available: 13 },
        sma50: { status: 'insufficient', value: null, unit: '$US', required: 50, available: 13 },
        atr14: { status: 'insufficient', value: null, unit: '$US', required: 15, available: 13 },
        support20: { status: 'insufficient', value: null, unit: '$US', required: 20, available: 13 },
        resistance20: { status: 'insufficient', value: null, unit: '$US', required: 20, available: 13 },
      },
      note: 'Calculé sur les prix de la séance déjà joués.',
      disclaimer: 'pas des prévisions',
    });
    render(<RoomTechnicalPanel roomId="room-1" symbol="XAU/USD" />);
    expect(getAiIndicators).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /analyse technique de la salle/i }));
    });
    await waitFor(() => expect(getAiIndicators).toHaveBeenCalledWith('room-1', 'XAU/USD'));
    expect(await screen.findByText(/jusqu’à la minute 12 sur 30/)).toBeInTheDocument();
    expect(screen.getByTestId('ta-sma50')).toHaveTextContent('Données insuffisantes');
  });

  it('affiche l’erreur de la salle sans casser la page', async () => {
    vi.mocked(getAiIndicators).mockRejectedValue(new Error('Tu ne participes pas à cette séance.'));
    render(<RoomTechnicalPanel roomId="room-1" symbol="XAU/USD" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /analyse technique de la salle/i }));
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu ne participes pas');
  });
});
