import {
  UnauthorizedException,
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SupabaseJwtGuard } from '../auth/supabase-jwt.guard.js';
import type { Profile } from '../users/profile.entity.js';
import { ProfileGuard, type AuthenticatedRequest } from '../users/profile.guard.js';
import { RolesGuard } from '../users/roles.guard.js';
import { StressTestingController } from './stress-testing.controller.js';
import { StressTestingService } from './stress-testing.service.js';

const MASTER = {
  id: 'gm-1',
  role: 'game_master',
  fullName: 'Game Master',
  isActive: true,
} as Profile;
const TRADER = { id: 'trader-1', role: 'trader', fullName: 'Trader', isActive: true } as Profile;
const ADMIN = { id: 'admin-1', role: 'admin', fullName: 'Admin', isActive: true } as Profile;

let currentProfile: Profile | null = MASTER;
let calls: Array<{ method: string; args: unknown[] }>;

function record(method: string) {
  return (...args: unknown[]) => {
    calls.push({ method, args });
    return { endpoint: method };
  };
}

const serviceStub = {
  getOverview: record('getOverview'),
  listScenarios: record('listScenarios'),
  listBanks: record('listBanks'),
  listResults: record('listResults'),
  listAggregates: record('listAggregates'),
  getValidation: record('getValidation'),
  getMetadata: record('getMetadata'),
};

let app: INestApplication;
let baseUrl: string;

async function send(path: string) {
  const response = await fetch(`${baseUrl}${path}`);
  let json: any = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

const lastCall = (method: string) => calls.filter((call) => call.method === method).at(-1);

const READ_PATHS = [
  '/overview',
  '/scenarios',
  '/banks',
  '/results',
  '/aggregates',
  '/validation',
  '/metadata',
];

beforeAll(async () => {
  const reflector = new Reflector();
  const moduleRef = await Test.createTestingModule({
    controllers: [StressTestingController],
    providers: [
      { provide: StressTestingService, useValue: serviceStub },
      { provide: RolesGuard, useValue: new RolesGuard(reflector) },
    ],
  })
    .overrideGuard(SupabaseJwtGuard)
    .useValue({
      canActivate: () => {
        if (!currentProfile) throw new UnauthorizedException('Token manquant.');
        return true;
      },
    })
    .overrideGuard(ProfileGuard)
    .useValue({
      canActivate: (context: ExecutionContext) => {
        context.switchToHttp().getRequest<AuthenticatedRequest>().profile =
          currentProfile ?? undefined;
        return true;
      },
    })
    .compile();

  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  await app.listen(0);
  baseUrl = (await app.getUrl()).replace(/\/$/, '');
});

afterAll(async () => {
  await app?.close();
});

beforeEach(() => {
  calls = [];
  currentProfile = MASTER;
});

describe('Stress Testing — autorisation', () => {
  it('autorise le Game Master sur tous les endpoints de lecture', async () => {
    for (const path of READ_PATHS) {
      const { status } = await send(`/api/stress-testing${path}`);
      expect(status).toBe(200);
    }
  });

  it('refuse les traders, les administrateurs et les visiteurs non authentifiés', async () => {
    for (const profile of [TRADER, ADMIN, null]) {
      currentProfile = profile;
      for (const path of READ_PATHS) {
        const { status } = await send(`/api/stress-testing${path}`);
        expect(status).toBe(profile === null ? 401 : 403);
      }
    }
  });

  it('ne laisse passer aucun appel de service pour un rôle refusé', async () => {
    currentProfile = TRADER;
    await send('/api/stress-testing/overview');
    expect(calls).toHaveLength(0);
  });

  it('renvoie la réponse du service sans exposer de chemin', async () => {
    const { status, json } = await send('/api/stress-testing/overview');
    expect(status).toBe(200);
    expect(json).toEqual({ endpoint: 'getOverview' });
  });
});

describe('Stress Testing — validation des requêtes', () => {
  it('transforme les nombres et les booléens des filtres', async () => {
    const { status } = await send(
      '/api/stress-testing/results?page=2&limit=10&includeAliases=true&period=2025&currency=eur&status=PARTIAL',
    );
    expect(status).toBe(200);

    const query = lastCall('listResults')!.args[0];
    expect(query).toMatchObject({
      page: 2,
      limit: 10,
      includeAliases: true,
      period: '2025',
      currency: 'eur',
      status: 'PARTIAL',
    });
  });

  it('transmet les filtres de banques et de validation', async () => {
    await send('/api/stress-testing/banks?isIslamic=true&page=1&limit=5&countryIso2=sa');
    expect(lastCall('listBanks')!.args[0]).toMatchObject({
      isIslamic: true,
      page: 1,
      limit: 5,
      countryIso2: 'sa',
    });

    await send('/api/stress-testing/validation?kind=F53&result=PASS&formulaId=F-53');
    expect(lastCall('getValidation')!.args[0]).toMatchObject({
      kind: 'F53',
      result: 'PASS',
      formulaId: 'F-53',
    });
  });

  it('rejette les paginations, filtres et booléens invalides', async () => {
    const invalidPaths = [
      '/results?page=0',
      '/results?limit=0',
      '/results?limit=201',
      '/results?page=abc',
      '/results?includeAliases=maybe',
      '/results?period=abcd',
      '/results?bankCategory=unknown',
      `/results?scenarioId=${encodeURIComponent('../../etc/passwd')}`,
      '/banks?isIslamic=maybe',
      '/validation?kind=UNKNOWN',
      '/validation?result=MAYBE',
      '/aggregates?aggregationMethod=sum',
    ];

    for (const path of invalidPaths) {
      const { status } = await send(`/api/stress-testing${path}`);
      expect(status, path).toBe(400);
    }
  });

  it('ignore les paramètres inconnus, notamment tout chemin de fichier', async () => {
    const { status } = await send(
      `/api/stress-testing/results?file=${encodeURIComponent('../../etc/passwd')}&dataDir=C%3A%2Fsecret`,
    );
    expect(status).toBe(200);

    const query = lastCall('listResults')!.args[0] as Record<string, unknown>;
    expect(query).not.toHaveProperty('file');
    expect(query).not.toHaveProperty('dataDir');
  });
});
