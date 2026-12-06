import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BacktestPanel from './BacktestPanel.jsx';
import { getMarketBacktest } from '../../services/marketService.js';

vi.mock('../../services/marketService.js', () => ({ getMarketBacktest: vi.fn() }));

const result = {
  available: true,
  source: 'historique',
  strategy: 'buy_hold',
  strategyLabel: 'Achat-conservation (poids égaux, aucune transaction ensuite)',
  symbols: ['XAU/USD', 'AAPL', 'WTI/USD'],
  period: { from: '2026-06-01', to: '2026-10-08', steps: 100, stepUnit: 'jour' },
  parameters: { reservePercent: 0, rebalanceEvery: null, initialCapital: 100000 },
  metrics: {
    initialValue: 100000, finalValue: 108450, returnPercent: 8.45, volatilityPercent: 14.2, volatilityAnnualized: true,
    maxDrawdownPercent: -6.3, sharpe: 0.82, transactions: 3, exposureAveragePercent: 100, exposureFinalPercent: 100,
  },
  equityCurve: [{ step: 0, value: 100000, exposurePercent: 100 }, { step: 1, value: 101000, exposurePercent: 100 }, { step: 2, value: 108450, exposurePercent: 100 }],
  trades: [{ step: 0, symbol: 'AAPL', side: 'buy', quantity: 12.5, price: 180, amount: 2250 }],
  dataSource: 'Historique journalier réel (Yahoo Finance)',
  assumptions: ['À chaque pas, la stratégie ne voit que les prix connus jusque-là : aucune donnée du futur n’est utilisée.'],
  disclaimer: 'Simulation pédagogique, pas une prévision : un résultat passé ne garantit rien pour la suite.',
};

beforeEach(() => {
  vi.mocked(getMarketBacktest).mockReset();
});

describe('BacktestPanel', () => {
  it('rappelle d’emblée que c’est une simulation sans ordre réel et ne calcule rien avant le clic', () => {
    render(<BacktestPanel />);
    expect(screen.getByText(/Simulation pédagogique, pas une prévision\. Aucun ordre n’est envoyé/)).toBeInTheDocument();
    expect(getMarketBacktest).not.toHaveBeenCalled();
  });

  it('lance le backtest et affiche toutes les métriques demandées', async () => {
    vi.mocked(getMarketBacktest).mockResolvedValue(result);
    render(<BacktestPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Lancer le backtest/ }));
    await waitFor(() => expect(screen.getByTestId('bt-return')).toBeInTheDocument());
    expect(getMarketBacktest).toHaveBeenCalledWith({ source: 'historique', strategy: 'buy_hold' });
    expect(screen.getByTestId('bt-initial')).toHaveTextContent('100 000');
    expect(screen.getByTestId('bt-final')).toHaveTextContent('108 450');
    expect(screen.getByTestId('bt-return')).toHaveTextContent('+8,45 %');
    expect(screen.getByTestId('bt-volatility')).toHaveTextContent('14,2 %');
    expect(screen.getByTestId('bt-volatility')).toHaveTextContent('annualisée');
    expect(screen.getByTestId('bt-drawdown')).toHaveTextContent('-6,3');
    expect(screen.getByTestId('bt-sharpe')).toHaveTextContent('0,82');
    expect(screen.getByTestId('bt-transactions')).toHaveTextContent('3');
    expect(screen.getByTestId('bt-exposure')).toHaveTextContent('100');
    expect(screen.getByRole('img', { name: /Valeur du portefeuille simulé/ })).toBeInTheDocument();
    expect(screen.getByText(/pas une prévision : un résultat passé/)).toBeInTheDocument();
    expect(screen.getByText(/aucune donnée du futur/)).toBeInTheDocument();
  });

  it('allocation cible : envoie la réserve et la fréquence de rééquilibrage choisies', async () => {
    vi.mocked(getMarketBacktest).mockResolvedValue({ ...result, strategy: 'target_allocation' });
    render(<BacktestPanel />);
    fireEvent.change(screen.getByLabelText('Stratégie'), { target: { value: 'target_allocation' } });
    fireEvent.change(screen.getByLabelText(/Réserve de cash/), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText(/Rééquilibrage tous les/), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Lancer le backtest/ }));
    await waitFor(() => expect(getMarketBacktest).toHaveBeenCalled());
    expect(getMarketBacktest).toHaveBeenCalledWith({ source: 'historique', strategy: 'target_allocation', reserve: 15, rebalance: 5 });
  });

  it('scénario : volatilité non annualisée et rééquilibrage en minutes', async () => {
    vi.mocked(getMarketBacktest).mockResolvedValue({ ...result, source: 'scenario', metrics: { ...result.metrics, volatilityAnnualized: false }, period: { ...result.period, stepUnit: 'minute' } });
    render(<BacktestPanel />);
    fireEvent.change(screen.getByLabelText('Données'), { target: { value: 'scenario' } });
    fireEvent.change(screen.getByLabelText('Stratégie'), { target: { value: 'target_allocation' } });
    expect(screen.getByText('minutes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lancer le backtest/ }));
    await waitFor(() => expect(screen.getByTestId('bt-volatility')).toHaveTextContent('par minute'));
    expect(getMarketBacktest).toHaveBeenCalledWith(expect.objectContaining({ source: 'scenario', rebalance: 10 }));
  });

  it('historique indisponible : message du serveur, aucune métrique inventée', async () => {
    vi.mocked(getMarketBacktest).mockResolvedValue({ available: false, reason: 'Historique indisponible pour AAPL : le backtest n’est pas calculé.' });
    render(<BacktestPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Lancer le backtest/ }));
    expect(await screen.findByText(/Historique indisponible pour AAPL/)).toBeInTheDocument();
    expect(screen.queryByTestId('bt-return')).not.toBeInTheDocument();
  });

  it('erreur réseau : alerte affichée', async () => {
    vi.mocked(getMarketBacktest).mockRejectedValue(new Error('Serveur injoignable'));
    render(<BacktestPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Lancer le backtest/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Serveur injoignable');
  });

  it('Sharpe non calculable : le dit au lieu d’afficher un nombre', async () => {
    vi.mocked(getMarketBacktest).mockResolvedValue({ ...result, metrics: { ...result.metrics, sharpe: null } });
    render(<BacktestPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Lancer le backtest/ }));
    await waitFor(() => expect(screen.getByTestId('bt-sharpe')).toHaveTextContent('Non calculable'));
  });
});
