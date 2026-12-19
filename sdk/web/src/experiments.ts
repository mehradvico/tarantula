import type { TarantulaClient } from './client';
import type { ExperimentAssignment, ExperimentContext } from './types';

type Variant = { key: string; weight: number };
type Experiment = {
  key: string;
  enabled: boolean;
  salt: string;
  endsAt?: string;
  variants: Variant[];
  conditions: { countries: string[]; languages: string[]; appVersions: string[] };
};
type Snapshot = { projectId: string; version: number; experiments: Experiment[] };
const maxBytes = 60_000;
const ttl = 60 * 60 * 1000;
const keyPattern = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const isList = (raw: unknown): raw is string[] => Array.isArray(raw)
  && raw.length <= 10 && raw.every(value => typeof value === 'string' && value.length <= 64);

function parseSnapshot(text: string): Snapshot | null {
  const raw = JSON.parse(text);
  if (!raw || raw.schemaVersion !== 1 || typeof raw.projectId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(raw.projectId)
    || !Number.isSafeInteger(raw.version) || raw.version < 1 || !Array.isArray(raw.experiments) || raw.experiments.length > 20) return null;
  const experiments: Experiment[] = [];
  for (const row of raw.experiments) {
    if (!row || typeof row.key !== 'string' || !keyPattern.test(row.key) || experiments.some(item => item.key === row.key)
      || typeof row.enabled !== 'boolean' || typeof row.salt !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(row.salt)
      || (row.endsAt !== undefined && (typeof row.endsAt !== 'string' || !Number.isFinite(Date.parse(row.endsAt))))
      || !row.conditions || !isList(row.conditions.countries) || !isList(row.conditions.languages) || !isList(row.conditions.appVersions)
      || !Array.isArray(row.variants) || row.variants.length < 2 || row.variants.length > 4) return null;
    const variants: Variant[] = [];
    for (const item of row.variants) {
      if (!item || typeof item.key !== 'string' || !keyPattern.test(item.key) || variants.some(variant => variant.key === item.key)
        || !Number.isInteger(item.weight) || item.weight < 1 || item.weight > 99) return null;
      variants.push({ key: item.key, weight: item.weight });
    }
    if (variants.reduce((total, item) => total + item.weight, 0) !== 100) return null;
    experiments.push({ key: row.key, enabled: row.enabled, salt: row.salt, endsAt: row.endsAt, conditions: row.conditions, variants });
  }
  return { projectId: raw.projectId, version: raw.version, experiments };
}

function rollout(projectId: string, key: string, salt: string, subject: string) {
  let hash = 2166136261;
  for (const value of [projectId, key, salt, subject]) {
    for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296 * 100;
}

async function readSnapshot(response: Response) {
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return parseSnapshot(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

export class ExperimentClient {
  private cache?: { value: Snapshot; at: number };
  private task?: AbortController;
  private readonly exposures = new Set<string>();

  constructor(private readonly analytics: TarantulaClient, private readonly endpoint: string, private readonly key: string) {}

  async fetch() {
    if (this.task || !this.analytics.experimentSubject()) return false;
    const task = new AbortController();
    this.task = task;
    const timer = setTimeout(() => task.abort(), 5_000);
    try {
      const url = new URL('/client/experiments', this.endpoint);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return false;
      url.searchParams.set('k', this.key);
      const response = await globalThis.fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: task.signal });
      const snapshot = await readSnapshot(response);
      if (!snapshot || task.signal.aborted || this.cache && (snapshot.projectId !== this.cache.value.projectId
        || snapshot.version < this.cache.value.version)) return false;
      if (this.cache?.value.version !== snapshot.version) this.exposures.clear();
      this.cache = { value: snapshot, at: Date.now() };
      return true;
    } catch { return false; }
    finally {
      clearTimeout(timer);
      if (this.task === task) this.task = undefined;
      task.abort();
    }
  }

  assignment(key: string, context: ExperimentContext = {}): ExperimentAssignment | null {
    const subject = this.analytics.experimentSubject();
    const cache = this.cache;
    if (!subject || !cache || Date.now() - cache.at >= ttl) return null;
    const { value } = cache;
    const experiment = value.experiments.find(row => row.key === key);
    if (!experiment?.enabled || experiment.endsAt && Date.parse(experiment.endsAt) <= Date.now()) return null;
    const { countries, languages, appVersions } = experiment.conditions;
    const language = context.language?.toLowerCase();
    if (countries.length && !countries.includes(context.country?.toUpperCase() ?? '')
      || languages.length && !languages.some(lang => language === lang || language?.startsWith(lang + '-'))
      || appVersions.length && !appVersions.includes(context.appVersion ?? '')) return null;
    const bucket = rollout(value.projectId, key, experiment.salt + ':' + value.version, subject);
    let edge = 0;
    for (const item of experiment.variants) {
      edge += item.weight;
      if (bucket < edge) return { experiment: key, variant: item.key, revision: value.version };
    }
    return null;
  }

  expose(assignment: ExperimentAssignment, context?: ExperimentContext) {
    if (!assignment) return false;
    const current = this.assignment(assignment.experiment, context);
    if (!current || current.revision !== assignment.revision || current.variant !== assignment.variant) return false;
    if (this.exposures.has(current.experiment)) return false;
    this.analytics.track('experiment_exposure', { ...current });
    this.exposures.add(current.experiment);
    return true;
  }

  clear() {
    this.task?.abort();
    this.task = undefined;
    this.cache = undefined;
    this.exposures.clear();
  }
}
