// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppBar from './AppBar.jsx';
import { useAuth } from '../../context/useAuth.js';

vi.mock('../../context/useAuth.js', () => ({ useAuth: vi.fn() }));

function renderBar(role, session = true) {
  useAuth.mockReturnValue({
    session: session ? { user: { email: `${role}@alpharoom.test` } } : null,
    profile: role ? { role, fullName: 'Utilisateur Test' } : null,
    signOut: vi.fn(),
  });
  return render(
    <MemoryRouter>
      <AppBar />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AppBar — entrée Stress Testing', () => {
  it('affiche l’entrée au meneur de jeu avec le bon chemin', () => {
    renderBar('game_master');
    const link = screen.getByRole('link', { name: 'Stress Testing' });
    expect(link).toHaveAttribute('href', '/stress-testing');
  });

  it('masque l’entrée aux traders', () => {
    renderBar('trader');
    expect(screen.queryByRole('link', { name: 'Stress Testing' })).not.toBeInTheDocument();
  });

  it('masque l’entrée aux administrateurs', () => {
    renderBar('admin');
    expect(screen.queryByRole('link', { name: 'Stress Testing' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'IA enseignant' })).toBeInTheDocument();
  });

  it('masque l’entrée aux visiteurs non connectés', () => {
    renderBar(null, false);
    expect(screen.queryByRole('link', { name: 'Stress Testing' })).not.toBeInTheDocument();
  });
});
