import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMarketNews } from '../../services/marketService.js';
import FundamentalNewsPanel from './FundamentalNewsPanel.jsx';
import useMarketNews from './useMarketNews.js';

vi.mock('../../services/marketService.js', () => ({ getMarketNews: vi.fn() }));

const ok = {
  status: 'ok',
  provider: 'Finnhub',
  scopeLabel: 'Actualité de AAPL',
  items: [
    { id: '1', publishedAt: '2026-12-05T10:00:00.000Z', source: 'Reuters', title: 'Apple publie ses résultats', url: 'https://x.test/1', summary: 'Un résumé de la source.', sentiment: null },
    { id: '2', publishedAt: '2026-12-04T10:00:00.000Z', source: 'Bloomberg', title: 'Un autre titre', url: 'https://x.test/2', summary: '', sentiment: 'negative' },
  ],
  disclaimer: 'Actualités réelles fournies par une source externe, distinctes des news scénarisées de la Game Room.',
};

describe('FundamentalNewsPanel', () => {
  it('affiche date, source, titre (lien externe sécurisé) et « sentiment non fourni » quand la source n’en donne pas', () => {
    render(<FundamentalNewsPanel data={ok} />);
    const link = screen.getByRole('link', { name: 'Apple publie ses résultats' });
    expect(link).toHaveAttribute('href', 'https://x.test/1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Reuters')).toBeInTheDocument();
    expect(screen.getByText('Sentiment non fourni')).toBeInTheDocument();
    expect(screen.getByText('Sentiment négatif')).toBeInTheDocument();
    expect(screen.getByText(/Source : Finnhub/)).toBeInTheDocument();
    expect(screen.getByText(/distinctes des news scénarisées/)).toBeInTheDocument();
  });

  it('source non configurée : le dit, sans aucune actualité', () => {
    render(<FundamentalNewsPanel data={{ status: 'not_configured', provider: 'Finnhub', scopeLabel: 'Actualité de AAPL', items: [], message: 'Ajoute FINNHUB_API_KEY dans backend/.env.' }} />);
    expect(screen.getByTestId('news-not-configured')).toHaveTextContent('Source non configurée');
    expect(screen.getByTestId('news-not-configured')).toHaveTextContent('FINNHUB_API_KEY');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('source indisponible : message et bouton Réessayer', () => {
    const retry = vi.fn();
    render(<FundamentalNewsPanel data={{ status: 'unavailable', provider: 'Finnhub', scopeLabel: 'x', items: [], message: 'Finnhub ne répond pas.' }} onRetry={retry} />);
    expect(screen.getByTestId('news-unavailable')).toHaveTextContent('Source indisponible');
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('aucune actualité récente, chargement et erreur réseau', () => {
    const { rerender } = render(<FundamentalNewsPanel data={{ ...ok, items: [] }} />);
    expect(screen.getByTestId('news-empty')).toBeInTheDocument();
    rerender(<FundamentalNewsPanel loading data={null} />);
    expect(screen.getByText(/Chargement des actualités/)).toBeInTheDocument();
    rerender(<FundamentalNewsPanel error="Serveur injoignable." data={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Serveur injoignable.');
  });
});

function Harness({ symbol }) {
  const state = useMarketNews(symbol);
  return <FundamentalNewsPanel {...state} onRetry={state.reload} />;
}

describe('useMarketNews', () => {
  beforeEach(() => {
    vi.mocked(getMarketNews).mockReset();
  });

  it('charge les actualités de l’actif choisi et recharge quand il change', async () => {
    vi.mocked(getMarketNews).mockResolvedValue(ok);
    const { rerender } = render(<Harness symbol="AAPL" />);
    expect(await screen.findByRole('link', { name: 'Apple publie ses résultats' })).toBeInTheDocument();
    expect(getMarketNews).toHaveBeenCalledWith('AAPL');
    rerender(<Harness symbol="XAU/USD" />);
    await screen.findByRole('link', { name: 'Apple publie ses résultats' });
    expect(getMarketNews).toHaveBeenLastCalledWith('XAU/USD');
  });

  it('erreur de l’API : message et nouvel essai', async () => {
    vi.mocked(getMarketNews).mockRejectedValueOnce(new Error('Erreur 500')).mockResolvedValueOnce(ok);
    render(<Harness symbol="AAPL" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur 500');
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }));
    expect(await screen.findByRole('link', { name: 'Apple publie ses résultats' })).toBeInTheDocument();
  });
});
