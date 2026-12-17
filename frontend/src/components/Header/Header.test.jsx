// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext } from '../../context/authContext.js';
import Header from './Header.jsx';

function renderHeader(role) {
  return render(
    <AuthContext.Provider
      value={{
        session: { user: { email: 'test@alpharoom.local' } },
        profile: role ? { role, fullName: 'Utilisateur Test' } : null,
        signOut: async () => {},
      }}
    >
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('Header — accès Stress Testing depuis la page d’accueil', () => {
  it('affiche le lien direct au meneur de jeu', () => {
    renderHeader('game_master');
    expect(screen.getByRole('link', { name: 'Stress Testing' })).toHaveAttribute(
      'href',
      '/stress-testing',
    );
  });

  it('masque le lien direct aux traders et aux administrateurs', () => {
    const trader = renderHeader('trader');
    expect(screen.queryByRole('link', { name: 'Stress Testing' })).toBeNull();
    trader.unmount();

    renderHeader('admin');
    expect(screen.queryByRole('link', { name: 'Stress Testing' })).toBeNull();
  });

  it('masque le lien direct aux visiteurs non connectés', () => {
    render(
      <AuthContext.Provider
        value={{ session: null, profile: null, signOut: async () => {} }}
      >
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.queryByRole('link', { name: 'Stress Testing' })).toBeNull();
  });
});
