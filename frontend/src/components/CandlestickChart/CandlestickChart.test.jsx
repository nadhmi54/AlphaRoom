import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import CandlestickChart from './CandlestickChart.jsx';

const candles = [
  { time: 1000, open: 20.51, high: 20.74, low: 20.25, close: 20.31 },
  { time: 1005, open: 20.31, high: 20.9, low: 20.2, close: 20.8 },
];

beforeEach(() => {
  try {
    window.localStorage.clear();
  } catch {
    // ignoré
  }
});

describe('CandlestickChart', () => {
  it('affiche un message quand il n’y a pas encore de bougie', () => {
    render(<CandlestickChart candles={[]} emptyText="Rien" testId="c" />);
    expect(screen.getByTestId('c')).toHaveTextContent('Rien');
  });

  it('barre OHLC façon manuel de trading : C= O= Hi= Lo= et variation de la dernière bougie', () => {
    render(<CandlestickChart candles={candles} />);
    const bar = document.querySelector('.cs-ohlc-bar');
    expect(bar).toHaveTextContent(/C=.*20,8/);
    expect(bar).toHaveTextContent(/O=.*20,31/);
    expect(bar).toHaveTextContent(/Hi=.*20,9/);
    expect(bar).toHaveTextContent(/Lo=.*20,2/);
    expect(bar.querySelector('.cs-ohlc-var')).toHaveClass('is-up');
  });

  it('propose zoom avant / arrière, tout afficher et retour au direct, sans erreur sans canvas', () => {
    render(<CandlestickChart candles={candles} />);
    for (const name of ['Zoom avant', 'Zoom arrière']) {
      fireEvent.click(screen.getByRole('button', { name }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Direct' }));
    expect(screen.getByRole('toolbar', { name: /Zoom/ })).toBeInTheDocument();
    expect(screen.getByText(/Molette : zoom/)).toBeInTheDocument();
  });

  it('fond clair par défaut (style manuel de trading), bascule en sombre et retient le choix', () => {
    const { unmount } = render(<CandlestickChart candles={candles} testId="c" />);
    expect(screen.getByTestId('c')).toHaveClass('is-light');
    fireEvent.click(screen.getByRole('button', { name: 'Fond sombre' }));
    expect(screen.getByTestId('c')).not.toHaveClass('is-light');
    expect(screen.getByRole('button', { name: 'Fond clair' })).toHaveAttribute('aria-pressed', 'false');
    unmount();
    render(<CandlestickChart candles={candles} testId="c" />);
    expect(screen.getByTestId('c')).not.toHaveClass('is-light');
  });

  it('en-tête dans le graphique avec le nom de la période, et dates en mode journalier', () => {
    const day = [{ time: Date.UTC(2026, 9, 8) / 1000, open: 20.51, high: 20.74, low: 20.25, close: 20.31 }];
    render(<CandlestickChart candles={day} periodLabel="Journalier" timeMode="day" />);
    const bar = screen.getByTestId('ohlc-bar');
    expect(bar).toHaveTextContent('Journalier');
    expect(bar).toHaveTextContent('08/10/2026');
    expect(bar).toHaveTextContent(/-0,2 -0,98 ?%/);
    expect(bar).toHaveClass('is-down');
  });
});
