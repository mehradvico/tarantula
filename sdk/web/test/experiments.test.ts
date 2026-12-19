import { afterEach, expect, it, vi } from 'vitest';
import { TarantulaClient } from '../src/client';
import { ExperimentClient } from '../src/experiments';
import { memoryStore } from '../src/store';
import type { WireEvent } from '../src/types';

afterEach(() => vi.unstubAllGlobals());

it('gates assignment on consent, validates the selected revision, and records only rendered variants', async () => {
  const projectId = 'demo';
  const experiment = {
    key: 'checkout',
    enabled: true,
    salt: 'testing-salt',
    conditions: { countries: ['IR'], languages: ['fa'], appVersions: [] },
    variants: [{ key: 'control', weight: 55 }, { key: 'update', weight: 45 }],
  };
  let version = 6;
  const fetcher = vi.fn(async () => Response.json({ schemaVersion: 1, projectId, version, experiments: [experiment] }));
  vi.stubGlobal('fetch', fetcher);
  const sent: WireEvent[] = [];
  const client = new TarantulaClient({
    now: Date.now, store: memoryStore(),
    sender: async batch => { sent.push(...batch); return true; },
  });
  const experiments = new ExperimentClient(client, 'https://collect.example', 'test-key');
  const context = { country: 'ir', language: 'fa-IR' };

  expect(await experiments.fetch()).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
  client.setConsent('analytics');
  expect(await experiments.fetch()).toBe(true);
  expect(fetcher).toHaveBeenCalledWith(
    new URL('https://collect.example/client/experiments?k=test-key'),
    expect.objectContaining({ credentials: 'omit', cache: 'no-store' }),
  );
  expect(experiments.assignment('checkout', { country: 'US', language: 'fa' })).toBe(null);
  const assigned = experiments.assignment('checkout', context);
  expect(assigned).toEqual({ experiment: 'checkout', variant: expect.any(String), revision: 6 });
  expect(client.pending).toBe(0);
  expect(experiments.expose(assigned!, context)).toBe(true);
  expect(experiments.expose(assigned!, context)).toBe(false);
  await client.flush();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ name: 'experiment_exposure', consent: 'analytics', properties: assigned });

  version = 7;
  expect(await experiments.fetch()).toBe(true);
  expect(experiments.expose(assigned!, context)).toBe(false);
  client.setConsent('none');
  expect(experiments.assignment('checkout', context)).toBe(null);
});
