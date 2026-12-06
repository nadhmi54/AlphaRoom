import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TechnicalAnalysisPanel from './TechnicalAnalysisPanel.jsx';

const ok = (value, unit = 'USD par once troy (oz)') => ({ status: 'ok', value, unit, required: 20, available: 130 });
const missing = (required, available) => ({ status: 'insufficient', value: null, unit: 'USD', required, available, message: 'x' });

const full = {
  available: true,
  symbol: 'XAU/USD',
  interval: 'day',
  asOf: '2026-12-05',
  generatedAt: '2026-12-06T10:00:00.000Z',
  source: 'Yahoo Finance',
  proxy: false,
  priceUnit: 'USD par once troy (oz)',
  candles: 130,
  rsiReading: 'overbought',
  indicators: {
    rsi14: { status: 'ok', value: 72.4, unit: '/100', required: 15, available: 130 },
    sma20: ok(2650.5),
    sma50: ok(2600.25),
    atr14: ok(31.4),
    support20: ok(2580),
    resistance20: ok(2720),
  },
  disclaimer: 'Indicateurs calculés sur des données passées : ce sont des repères de lecture, pas des prévisions.',
};

describe('TechnicalAnalysisPanel', () => {
  it('affiche RSI, SMA 20 / 50, ATR, support et résistance avec date, source et unité', () => {
    render(<TechnicalAnalysisPanel data={full} />);
    expect(screen.getByTestId('ta-rsi14')).toHaveTextContent('72,4');
    expect(screen.getByTestId('ta-sma20')).toHaveTextContent('2 650,5');
    expect(screen.getByTestId('ta-sma50')).toHaveTextContent('2 600,25');
    expect(screen.getByTestId('ta-atr14')).toHaveTextContent('31,4');
    expect(screen.getByTestId('ta-support20')).toHaveTextContent('2 580');
    expect(screen.getByTestId('ta-resistance20')).toHaveTextContent('2 720');
    expect(screen.getByText(/Zone de surachat/)).toBeInTheDocument();
    expect(screen.getByText(/dernière bougie du/)).toHaveTextContent(/source Yahoo Finance/);
    expect(screen.getByText(/dernière bougie du/)).toHaveTextContent(/USD par once troy \(oz\)/);
    expect(screen.getByText(/pas des prévisions/)).toBeInTheDocument();
  });

  it('écrit « Données insuffisantes » au lieu d’une valeur quand un indicateur manque', () => {
    const partial = { ...full, rsiReading: null, indicators: { ...full.indicators, rsi14: missing(15, 9), sma50: missing(50, 30) } };
    render(<TechnicalAnalysisPanel data={partial} />);
    expect(screen.getByTestId('ta-sma50')).toHaveTextContent('Données insuffisantes');
    expect(screen.getByTestId('ta-sma50')).toHaveTextContent('30 bougies sur 50');
    expect(screen.getByTestId('ta-rsi14')).toHaveTextContent('Données insuffisantes');
    expect(screen.getByTestId('ta-rsi14')).toHaveTextContent('9 bougies sur 15');
    expect(screen.getByTestId('ta-sma20')).toHaveTextContent('2 650,5');
    expect(screen.queryByText(/Zone de/)).not.toBeInTheDocument();
  });

  it('état de chargement, d’erreur (avec « Réessayer ») et d’indisponibilité', () => {
    const { rerender } = render(<TechnicalAnalysisPanel loading data={null} symbolLabel="AAPL" />);
    expect(screen.getByText(/Calcul des indicateurs/)).toBeInTheDocument();

    const retry = vi.fn();
    rerender(<TechnicalAnalysisPanel error="Serveur injoignable." onRetry={retry} data={null} symbolLabel="AAPL" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Serveur injoignable.');
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }));
    expect(retry).toHaveBeenCalled();

    rerender(<TechnicalAnalysisPanel data={{ available: false, symbol: 'AAPL', reason: 'Historique indisponible pour le moment.' }} symbolLabel="AAPL" />);
    expect(screen.getByTestId('ta-unavailable')).toHaveTextContent('Historique indisponible');
    expect(screen.queryByTestId('ta-rsi14')).not.toBeInTheDocument();
  });

  it('invite à choisir un actif tant qu’aucun n’est sélectionné', () => {
    render(<TechnicalAnalysisPanel idle data={null} />);
    expect(screen.getByText(/Choisis un actif/)).toBeInTheDocument();
  });

  it('sélecteur de fenêtre : appelle onRangeChange', () => {
    const onRangeChange = vi.fn();
    render(
      <TechnicalAnalysisPanel
        data={full}
        ranges={[{ id: '1m', label: '1 mois' }, { id: '6m', label: '6 mois' }]}
        range="6m"
        onRangeChange={onRangeChange}
      />,
    );
    expect(screen.getByRole('button', { name: '6 mois' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '1 mois' }));
    expect(onRangeChange).toHaveBeenCalledWith('1m');
  });

  it('version salle : minute de simulation et unité, sans date de calcul', () => {
    const room = { ...full, interval: 'minute', asOfMinute: 12, durationMinutes: 30, priceUnit: '$US', note: 'Calculé sur les prix de la séance déjà joués.' };
    render(<TechnicalAnalysisPanel data={room} />);
    expect(screen.getByText(/jusqu’à la minute 12 sur 30/)).toBeInTheDocument();
    expect(screen.getByText(/déjà joués/)).toBeInTheDocument();
  });
});
