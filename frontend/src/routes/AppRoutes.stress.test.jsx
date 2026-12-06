// @vitest-environment jsdom
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppRoutes from './AppRoutes.jsx';
import { useAuth } from '../context/useAuth.js';

vi.mock('../context/useAuth.js', () => ({ useAuth: vi.fn() }));
vi.mock('../features/stress-testing/StressTestingPage.jsx', () => ({
  default: () => <div>page stress testing</div>,
}));

const BASE = {
  session: { user: { email: 'test@alpharoom.test' } },
  profile: null,
  loading: false,
  profileError: null,
  refreshProfile: async () => {},
  updateProfile: async () => {},
  signOut: async () => {},
};

function renderRoute(role) {
  useAuth.mockReturnValue({
    ...BASE,
    profile: { id: 'u1', role, fullName: 'Utilisateur Test' },
  });
  return render(
    <MemoryRouter initialEntries={['/stress-testing']}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Route /stress-testing', () => {
  it('ouvre la page au meneur de jeu', async () => {
    renderRoute('game_master');
    expect(await screen.findByText('page stress testing')).toBeInTheDocument();
  });

  it('refuse la page à un trader', async () => {
    renderRoute('trader');
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument();
    expect(screen.queryByText('page stress testing')).not.toBeInTheDocument();
  });

  it('refuse la page à un administrateur', async () => {
    renderRoute('admin');
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument();
    expect(screen.queryByText('page stress testing')).not.toBeInTheDocument();
  });
});
