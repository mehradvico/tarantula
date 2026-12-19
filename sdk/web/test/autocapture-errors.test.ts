import { describe, expect, it } from 'vitest';
import { installAutocapture } from '../src/autocapture';
import { TarantulaClient } from '../src/client';
import { memoryStore } from '../src/store';
import type { WireEvent } from '../src/types';

describe('error autocapture', () => {
  it('respects consent, throttles errors, omits payloads and removes listeners', async () => {
    let time = 0;
    const sent: WireEvent[] = [];
    const browser = Object.assign(new EventTarget(), {
      document: new EventTarget(),
      location: { pathname: '/cart' },
      performance: { now: () => time },
    });
    const client = new TarantulaClient({
      store: memoryStore(),
      now: () => time,
      sender: async batch => { sent.push(...batch); return true; },
      page: () => ({ url: 'https://shop.example/cart' }),
    });
    const options = { pageviews: false, clicks: false, scroll: false, heartbeat: false };
    const uninstall = installAutocapture(client, options, browser as unknown as Window);
    browser.dispatchEvent(new Event('error'));
    expect(client.pending).toBe(0);

    client.setConsent('analytics');
    browser.dispatchEvent(new Event('error'));
    browser.dispatchEvent(new Event('error'));
    browser.dispatchEvent(new Event('unhandledrejection'));
    time += 10_000;
    browser.dispatchEvent(new Event('error'));
    uninstall();
    time += 10_000;
    browser.dispatchEvent(new Event('error'));
    await client.flush();

    expect(sent.map(event => event.name)).toEqual(['$javascript_error', '$unhandled_rejection', '$javascript_error']);
    expect(sent.every(event => event.properties === undefined)).toBe(true);
  });
});
