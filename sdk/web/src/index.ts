export { createAppAuthClient, AppAuthError } from './app-auth';
export type { AppUser, AppAuthOptions, AppTwoFactorState, AppTwoFactorChange } from './app-auth';
import { InAppClient } from './messages';
import { PushClient, type PushMetadata } from './push';
export { acknowledgePushReceipt } from './push';
export type { PushMetadata } from './push';
import { ExperimentClient, type ExperimentAssignment } from './experiments';
import { installDiagnostics } from './diagnostics';
import { RemoteConfigClient, type ConfigContext, type ConfigValue, type ConfigResult } from './remote-config';
import { installAutocapture } from './autocapture';
import { TarantulaClient } from './client';
import { browserStore } from './store';
import { createSender } from './transport';
import { cleanUrl } from './url';
import type { AutocaptureOptions, Consent, DiagnosticsOptions, TarantulaOptions } from './types';

export type { Consent, DiagnosticsOptions, TarantulaOptions } from './types';
export type { ExperimentAssignment } from './experiments';
export type { ConfigContext, ConfigValue, ConfigResult } from './remote-config';

export type { ExperimentContext } from './types';

const checkoutReasons = ['shipping_cost', 'price', 'delivery_time', 'payment_method', 'changed_mind', 'other_feedback'] as const;
export type CheckoutFeedbackReason = typeof checkoutReasons[number];

let client: TarantulaClient | null = null;
let messages:InAppClient|null=null;
let push:PushClient|null=null;
let remoteConfig: RemoteConfigClient | null = null;
let experiments: ExperimentClient | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let uninstall: (() => void) | undefined;
let uninstallDiagnostics: (() => void) | undefined;
let diagnosticOptions: boolean | DiagnosticsOptions = false;
let diagnosticExcludes: string[] = [];
function configureDiagnostics(since: number): void {
  uninstallDiagnostics?.(); uninstallDiagnostics = undefined;
  if (client && diagnosticOptions && typeof window !== 'undefined') uninstallDiagnostics = installDiagnostics(client, diagnosticOptions === true ? {} : diagnosticOptions, window, { since, excludeUrls: diagnosticExcludes });
}
const sinceNow = () => typeof window !== 'undefined' && typeof window.performance?.now === 'function' ? window.performance.now() : 1;

function current(): TarantulaClient | null {
  return client;
}

export const tarantula = {
  /** Starts the SDK. Nothing is tracked until the user has given consent (see setConsent). */
  init(options: TarantulaOptions): void {
    if (client) return;
    const store = browserStore();
    const c = new TarantulaClient({
      store,
      now: () => Date.now(),
      sender: createSender({ endpoint: options.endpoint, key: options.key }),
      maxBatchSize: options.maxBatchSize,
      initialConsent: options.consent,
      onEvent:name=>messages?.observe(name),
      page: () => ({
        url: cleanUrl(globalThis.location?.href, options.captureQuery === true),
        referrer: cleanUrl(globalThis.document?.referrer || undefined, false),
      }),
    });
    client = c;
    if (options.remoteConfig !== false) remoteConfig = new RemoteConfigClient({ endpoint: options.remoteConfig?.endpoint ?? options.endpoint, key: options.key, store, now: () => Date.now(), getConsent: () => c.getConsent(), subject: () => c.assignmentSubject(), context: options.remoteConfig?.context });

    if (options.experiments !== false) experiments = new ExperimentClient({endpoint:options.experiments?.endpoint ?? (options.remoteConfig !== false ? options.remoteConfig?.endpoint : undefined) ?? options.endpoint,key:options.key,store,now:()=>Date.now(),consent:()=>c.getConsent(),subject:()=>c.assignmentSubject(),session:()=>c.assignmentSession(),track:(name,properties)=>c.track(name,properties)});

    if(options.messages)messages=new InAppClient({endpoint:options.messages.endpoint??options.endpoint,key:options.key,store,now:()=>Date.now(),consent:()=>c.getConsent(),subject:()=>c.assignmentSubject(),session:()=>c.assignmentSession(),track:(name,properties)=>c.track(name,properties),context:options.messages.context,navigate:href=>{void c.flush(true);if(typeof window!=='undefined')window.location.assign(href)}});
    if(options.push){push=new PushClient({endpoint:options.push.endpoint??options.endpoint,key:options.key,store,consent:()=>c.getConsent(),revokeToken:options.push.revokeToken});void push.retryRevocation()}
    timer = setInterval(() => void c.flush(), options.flushIntervalMs ?? 5000);

    diagnosticExcludes = [options.endpoint.replace(/\/+$/, '') + '/v1/collect'];
    if (options.remoteConfig !== false) try { diagnosticExcludes.push(new URL('/client/config', options.remoteConfig?.endpoint ?? options.endpoint).href); } catch {}
    if(options.experiments !== false) try{diagnosticExcludes.push(new URL('/client/experiments',options.experiments?.endpoint ?? (options.remoteConfig !== false ? options.remoteConfig?.endpoint : undefined) ?? options.endpoint).href)}catch{}
    for(const [path,endpoint] of [[options.messages?'/client/messages':'',options.messages?options.messages.endpoint:undefined],[options.push?'/client/push':'',options.push?options.push.endpoint:undefined]])if(path)try{diagnosticExcludes.push(new URL(path,endpoint??options.endpoint).href)}catch{}
    diagnosticOptions = options.diagnostics ?? false;
    configureDiagnostics(0);
    const auto = options.autocapture ?? true;
    if (auto && typeof window !== 'undefined') {
      uninstall = installAutocapture(c, auto === true ? ({} as AutocaptureOptions) : auto);
    }
  },

  /** Fetches the published public configuration after consent; offline/default values remain available. */
  fetchConfig(): Promise<boolean> { return remoteConfig?.fetch() ?? Promise.resolve(false); },

  getValue<T extends ConfigValue>(key: string, fallback: T, context?: ConfigContext): ConfigResult<T> { return remoteConfig?.value(key, fallback, context) ?? fallback as unknown as ConfigResult<T>; },

  /** Fetches explicit published experiment definitions; never enables a live experiment itself. */
  fetchExperiments(): Promise<boolean> { return experiments?.fetch() ?? Promise.resolve(false); },
  getExperiment(key: string, context?: ConfigContext): ExperimentAssignment | null { return experiments?.assignment(key,context) ?? null; },
  /** Call after rendering; assignment alone is not an exposure. Returns true when queued, not delivered. */
  exposeExperiment(assignment: ExperimentAssignment, context?: ConfigContext): boolean { return experiments?.expose(assignment,context) ?? false; },

  fetchMessages():Promise<boolean>{return messages?.fetch()??Promise.resolve(false)},
  showMessages(event:string,context?:ConfigContext):boolean{return messages?.observe(event,context)??false},
  optOutMessages(value=true):void{messages?.optOut(value)},
  registerPush(getToken:()=>Promise<string>,metadata:PushMetadata):Promise<boolean>{return push?.register(getToken,metadata)??Promise.resolve(false)},
  unregisterPush():Promise<boolean>{return push?.disable()??Promise.resolve(true)},
  acknowledgePush(data:Record<string,unknown>,displayed:boolean):Promise<boolean>{return push?.receipt(data,displayed)??Promise.resolve(false)},

  track(name: string, properties?: Record<string, unknown>): void {
    current()?.track(name, properties);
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
    const previous = current()?.getConsent();
    current()?.setConsent(consent);
    if (previous !== consent) configureDiagnostics(sinceNow());
    if (consent === 'none' || consent === 'anonymous') { remoteConfig?.clear(); experiments?.clear(); messages?.clear();void push?.disable(); }
  },

  getConsent(): Consent {
    return current()?.getConsent() ?? 'none';
  },

  /** Call on sign-out. */
  reset(): void {
    current()?.reset();
    remoteConfig?.clear();
    experiments?.clear();
    messages?.clear();void push?.disable();
    configureDiagnostics(sinceNow());
  },

  flush(): Promise<boolean> {
    return current()?.flush() ?? Promise.resolve(true);
  },

  /** Stops timers and listeners. Mostly for tests and single-page app teardown. */
  shutdown(): void {
    if (timer) clearInterval(timer);
    uninstall?.();
    uninstallDiagnostics?.();
    uninstallDiagnostics = undefined; diagnosticOptions = false; diagnosticExcludes = [];
    messages?.shutdown();messages=null;push?.shutdown();push=null;
    experiments?.shutdown(); experiments = null;
    remoteConfig?.shutdown();
    remoteConfig = null;
    timer = undefined;
    uninstall = undefined;
    client = null;
  },
};

if (typeof window !== 'undefined') {
  (window as unknown as { tarantula: typeof tarantula }).tarantula = tarantula;
}

export default tarantula;
