import { capturePageview, installAutocapture } from './autocapture';
import { TarantulaClient } from './client';
import { ExperimentClient } from './experiments';
import { browserStore } from './store';
import { createSender } from './transport';
import { cleanUrl } from './url';
import type { AutocaptureOptions, Consent, ExperimentAssignment, ExperimentContext, TarantulaOptions } from './types';

export type { Consent, ExperimentAssignment, ExperimentContext, TarantulaOptions } from './types';

const checkoutReasons = ['shipping_cost', 'price', 'delivery_time', 'payment_method', 'changed_mind', 'other_feedback'] as const;
export type CheckoutFeedbackReason = typeof checkoutReasons[number];

let client: TarantulaClient | null = null;
let experiments: ExperimentClient | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let uninstall: (() => void) | undefined;
let pageviewOnConsent = false;

function current(): TarantulaClient | null {
  return client;
}

export const tarantula = {
  /** Starts the SDK. Nothing is tracked until the user has given consent (see setConsent). */
  init(options: TarantulaOptions): void {
    if (client) return;
    const c = new TarantulaClient({
      store: browserStore(),
      now: () => Date.now(),
      sender: createSender({ endpoint: options.endpoint, key: options.key }),
      maxBatchSize: options.maxBatchSize,
      initialConsent: options.consent,
      page: () => ({
        url: cleanUrl(globalThis.location?.href, options.captureQuery === true),
        referrer: cleanUrl(globalThis.document?.referrer || undefined, false),
      }),
    });
    client = c;
    if (options.experiments) experiments = new ExperimentClient(c, options.experiments.endpoint ?? options.endpoint, options.key);

    timer = setInterval(() => void c.flush(), options.flushIntervalMs ?? 5000);

    const auto = options.autocapture ?? true;
    if (auto && typeof window !== 'undefined') {
      const capture: AutocaptureOptions = auto === true ? {} : auto;
      pageviewOnConsent = capture.pageviews !== false;
      uninstall = installAutocapture(c, capture);
    }
  },

  track(name: string, properties?: Record<string, unknown>): void {
    current()?.track(name, properties);
  },

  fetchExperiments(): Promise<boolean> {
    return experiments?.fetch() ?? Promise.resolve(false);
  },

  getExperiment(key: string, context?: ExperimentContext): ExperimentAssignment | null {
    return experiments?.assignment(key, context) ?? null;
  },

  /** Queue an exposure after the assigned variant has been rendered. */
  exposeExperiment(assignment: ExperimentAssignment, context?: ExperimentContext): boolean {
    return experiments?.expose(assignment, context) ?? false;
  },

  /** Records a reason the visitor explicitly selected. No text or payment details are sent. */
  trackCheckoutFeedback(reason: CheckoutFeedbackReason): void {
    if (checkoutReasons.includes(reason)) current()?.track(`checkout_feedback_${reason}`);
  },

  /** Link this device to a signed-in User (and optionally a Vendor). Only used with 'full' consent. */
  identify(userId: string, vendorId?: string): void {
    current()?.identify(userId, vendorId);
  },

  setConsent(consent: Consent): void {
    const active = current();
    if (!active) return;
    const firstView = pageviewOnConsent && active.getConsent() === 'none' && consent !== 'none';
    active.setConsent(consent);
    if (consent === 'none' || consent === 'anonymous') experiments?.clear();
    if (firstView) capturePageview(active, window.location);
  },

  getConsent(): Consent {
    return current()?.getConsent() ?? 'none';
  },

  /** Call on sign-out. */
  reset(): void {
    experiments?.clear();
    current()?.reset();
  },

  flush(): Promise<boolean> {
    return current()?.flush() ?? Promise.resolve(true);
  },

  /** Stops timers and listeners. Mostly for tests and single-page app teardown. */
  shutdown(): void {
    if (timer) clearInterval(timer);
    uninstall?.();
    timer = undefined;
    uninstall = undefined;
    pageviewOnConsent = false;
    experiments?.clear();
    experiments = undefined;
    client = null;
  },
};

if (typeof window !== 'undefined') {
  (window as unknown as { tarantula: typeof tarantula }).tarantula = tarantula;
}

export default tarantula;
