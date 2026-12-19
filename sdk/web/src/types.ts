import type {ConfigContext} from '../../../console/shared/growth/config';
/** What the end user agreed to. Mirrors the server's ConsentLevel. */
export type Consent = 'none' | 'anonymous' | 'analytics' | 'full';

export interface AutocaptureOptions {
  pageviews?: boolean;
  /** Cumulative visible-page timing; requires analytics/full consent. No extra timer. */
  pageTiming?: boolean;
  clicks?: boolean;
  scroll?: boolean;
  /** Capture the kind of uncaught browser errors. Message, stack, and rejection details are omitted. */
  errors?: boolean;
  /** Keeps readers counted as "online". On by default. */
  heartbeat?: boolean;
  heartbeatMs?: number;
}

export interface DiagnosticsOptions {
  errors?: boolean;
  performance?: boolean;
  /**0..100; defaults to5 percent of page initializations. */
  performanceSamplePercent?: number;
  appVersion?: string;
}

export interface TarantulaOptions {
  /** Public write key of the project. */
  key: string;
  /** Base URL of the ingest API, for example https://collect.example.com */
  endpoint: string;
  /** Starting consent. Defaults to the stored choice, or 'none'. Nothing is tracked until the user agrees. */
  consent?: Consent;
  /** Keep query strings and fragments in collected addresses. Off by default: they often hold tokens or search text. */
  captureQuery?: boolean;
  /** Optional public console endpoint/context for explicit fetchConfig()/getValue() calls. */
  /** Opt-in structured error locations and numeric performance timings. Raw messages/stacks are never sent. */
  diagnostics?: boolean | DiagnosticsOptions;
  messages?: false | {endpoint?:string;context?:ConfigContext};
  push?: false | {endpoint?:string;revokeToken?:()=>Promise<void>};
  experiments?: false | { endpoint?: string };
  remoteConfig?: false | { endpoint?: string; context?: ConfigContext };
  flushIntervalMs?: number;
  maxBatchSize?: number;
  autocapture?: boolean | AutocaptureOptions;
}

export interface ExperimentContext { country?: string; language?: string; appVersion?: string }
export interface ExperimentAssignment { experiment: string; variant: string; revision: number }

/** One event exactly as the server's /v1/collect expects it. */
export interface WireEvent {
  /** Random event identity retained by the queue across retries. */
  eventId?: string;
  name: string;
  timestamp: string;
  anonymousId: string;
  sessionId: string;
  userId?: string;
  vendorId?: string;
  url?: string;
  referrer?: string;
  consent: Consent;
  properties?: Record<string, unknown>;
}

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export type Clock = () => number;

/** Sends a batch. Resolves true when the batch is done (sent or permanently refused), false to retry later. */
export type Sender = (batch: WireEvent[], options: { unloading: boolean }) => Promise<boolean>;
