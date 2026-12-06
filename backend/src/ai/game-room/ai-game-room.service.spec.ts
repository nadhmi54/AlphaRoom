import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Profile } from '../../users/profile.entity.js';
import { InMemorySessionDataProvider } from '../contract/session-data-provider.js';
import type { SessionData } from '../contract/session-data.js';
import { AiGameRoomService } from './ai-game-room.service.js';

const session = (run: number): SessionData => ({
  sessionId: 'room-1',
  title: 'Salle 1',
  run,
  initialCash: 100000,
  durationMinutes: 30,
  symbols: ['XAU/USD'],
  prices: [{ minute: 0, symbol: 'XAU/USD', price: 2700 }],
  events: [],
  participants: [{ id: 'u1', displayName: 'Amine', trades: [], protections: [], equity: [] }],
});

const student = { id: 'u1', role: 'trader' } as Profile;
const outsider = { id: 'u9', role: 'trader' } as Profile;

function build() {
  const coach = { ask: vi.fn().mockResolvedValue({ answer: 'ok', source: 'llm' }) };
  const analysis = { marketForParticipant: vi.fn().mockResolvedValue({ analysis: { highlights: [] }, commentary: null }) };
  const reports = { list: vi.fn(async (_p: Profile, q: { run: number }) => (q.run === 1 ? [{ id: 'r1', run: 1 }] : [])) };
  const sessions = new InMemorySessionDataProvider([session(1), session(2)]);
  const service = new AiGameRoomService(sessions, coach as never, analysis as never, reports as never);
  return { service, coach, analysis, reports };
}

describe('AiGameRoomService', () => {
  it('l’analyste utilise le dernier passage de la salle', async () => {
    const { service, analysis } = build();
    const out = await service.analyst(student, 'room-1');
    expect(analysis.marketForParticipant).toHaveBeenCalledWith(student, { sessionId: 'room-1', run: 2 });
    expect(out).toMatchObject({ role: 'AI Market Analyst', run: 2 });
  });

  it('l’analyse technique de la salle est réservée aux participants et à l’enseignant, et reste vide sans prix', async () => {
    const { service } = build();
    const out = (await service.indicators(student, 'room-1')) as any;
    expect(out).toMatchObject({ role: 'AI Technical Indicators', run: 2, available: true, symbol: 'XAU/USD', candles: 1 });
    expect(out.indicators.rsi14.status).toBe('insufficient');
    expect(out.indicators.rsi14.value).toBeNull();
    await expect(service.indicators(outsider, 'room-1')).rejects.toBeInstanceOf(NotFoundException);
    const teacher = { id: 't1', role: 'game_master' } as Profile;
    await expect(service.indicators(teacher, 'room-1')).resolves.toMatchObject({ available: true });
  });

  it('le coach reçoit la salle, le dernier passage et la question', async () => {
    const { service, coach } = build();
    const out = await service.askCoach(student, 'room-1', 'Pourquoi ?');
    expect(coach.ask).toHaveBeenCalledWith(student, { question: 'Pourquoi ?', sessionId: 'room-1', run: 2, history: undefined });
    expect(out).toMatchObject({ role: 'AI Trading Coach', answer: 'ok' });
  });

  it('le bilan réunit les passages publiés, sinon explique qu’il n’est pas encore publié', async () => {
    const { service, reports } = build();
    const out = await service.evaluation(student, 'room-1');
    expect(reports.list).toHaveBeenCalledTimes(2);
    expect(out.reports).toEqual([{ id: 'r1', run: 1 }]);
    expect(out.message).toBeUndefined();

    reports.list.mockResolvedValue([]);
    expect((await service.evaluation(student, 'room-1')).message).toContain('pas encore publié');
  });

  it('la projection après choc : null sans choc, sinon éventail + texte, et l’étudiant voit sa position', async () => {
    const { service } = build();
    expect(await service.shock(student, 'room-1')).toMatchObject({ role: 'AI Shock Projection', run: 2, projection: null, text: null });

    const shocked: SessionData = {
      ...session(1),
      prices: Array.from({ length: 15 }, (_, m) => ({ minute: m, symbol: 'XAU/USD', price: (m < 11 ? 2700 : 2619) + (m % 2) * 3 })),
      events: [{ id: 'ev-shock', minute: 11, type: 'price_shock', label: 'Choc de prix : -3 %' }],
    };
    const provider = new InMemorySessionDataProvider([shocked]);
    const coach = { ask: vi.fn() };
    const withShock = new AiGameRoomService(provider, coach as never, {} as never, {} as never);
    const out = await withShock.shock(student, 'room-1');
    expect(out.projection?.choc.minute).toBe(11);
    expect(out.text).toContain('pas une prévision');
    await expect(withShock.shock(outsider, 'room-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuse un utilisateur qui ne participe pas à la salle', async () => {
    const { service } = build();
    await expect(service.analyst(outsider, 'room-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.askCoach(outsider, 'room-1', 'x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.evaluation(outsider, 'room-1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
