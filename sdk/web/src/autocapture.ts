import type { TarantulaClient } from './client';
import { type ClickPoint, type ElementLike, isRageClick, newScrollMilestones, selectorFor } from './heatmap';
import { createPageTiming } from './page-timing';
import { startHeartbeat } from './heartbeat';
import type { AutocaptureOptions } from './types';
import { campaignProperties } from './campaign';

const SCROLL_THROTTLE_MS = 250;
const ERROR_THROTTLE_MS = 10000;

/** Hooks page views, clicks (for heatmaps), scroll depth and page-leave flushing. Returns a function that removes them. */
export function installAutocapture(
  client: TarantulaClient,
  options: AutocaptureOptions,
  win: Window = window,
): () => void {
  const doc = win.document;
  const cleanups: Array<() => void> = [];
  const timing=options.pageviews!==false&&options.pageTiming!==false?createPageTiming(client,win):null;
  if(timing)cleanups.push(()=>timing.stop());
  let resetScroll=()=>{};
  let lastCampaign='';
  const captureCampaign=()=>{
    if(client.getConsent()!=='analytics'&&client.getConsent()!=='full'){lastCampaign='';return}
    const properties=campaignProperties(win.location.href),signature=properties?JSON.stringify([client.assignmentSession(),properties]):'';
    if(properties&&signature!==lastCampaign)client.track('$campaign',properties);
    lastCampaign=signature;
  };

  if (options.pageviews !== false) {
    // Consent may be granted after initialization while the same UTM URL is still open.
    const trackView = () => client.track('$pageview', {
      path: win.location.pathname,
      ...campaignProperties(win.location.href),
    });
    let previousConsent = client.getConsent();
    cleanups.push(client.onStateChange(() => {
      const currentConsent = client.getConsent();
      const justGranted = previousConsent === 'none' && currentConsent !== 'none';
      previousConsent = currentConsent;
      if (!timing && justGranted) trackView();
      captureCampaign();
    }));
    const view = () => {
      if (timing) timing.navigate();
      else trackView();
      captureCampaign();
      resetScroll();
    };
    view();

    // Single-page apps change the address without reloading, so hook the History API too.
    const history = win.history;
    const push = history.pushState.bind(history);
    const replace = history.replaceState.bind(history);
    history.pushState = (...args) => {
      timing?.beforeNavigation(args[2]);
      push(...args);
      view();
    };
    history.replaceState = (...args) => {
      timing?.beforeNavigation(args[2]);
      const previous=win.location.pathname;replace(...args);
      if(win.location.pathname!==previous)view();else captureCampaign();
    };
    const onPop = () => view();
    win.addEventListener('popstate', onPop);
    cleanups.push(() => {
      history.pushState = push;
      history.replaceState = replace;
      win.removeEventListener('popstate', onPop);
    });
  }

  if (options.clicks !== false) {
    const recent: ClickPoint[] = [];
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || typeof target.tagName !== 'string') return;
      const point: ClickPoint = { t: Date.now(), x: e.pageX, y: e.pageY };
      const root = doc.documentElement;
      // Keyboard activation can dispatch a click with no pointer location.
      const hasPosition = !(e.detail === 0 && e.clientX === 0 && e.clientY === 0);
      const props = {
        selector: selectorFor(target as unknown as ElementLike),
        ...(hasPosition ? {
          x: Math.floor(point.x),
          y: Math.floor(point.y),
          pageWidth: root.scrollWidth,
          pageHeight: root.scrollHeight,
        } : {}),
        viewportWidth: win.innerWidth,
        viewportHeight: win.innerHeight,
        path: win.location.pathname,
      };
      client.track('$click', props);
      if (!hasPosition) return;
      if (isRageClick(recent, point)) client.track('$rageclick', props);
      recent.push(point);
      while (recent.length > 10) recent.shift();
    };
    doc.addEventListener('click', onClick, { capture: true, passive: true });
    cleanups.push(() => doc.removeEventListener('click', onClick, { capture: true }));
  }

  if (options.scroll !== false) {
    let reached = new Set<number>();
    let last = 0;
    let pending: number | undefined;
    let scrollPath = win.location.pathname;
    const measure = () => {
      pending = undefined;
      if (win.location.pathname !== scrollPath) return;
      last = Date.now();
      const root = doc.documentElement;
      for (const depth of newScrollMilestones(win.scrollY, win.innerHeight, root.scrollHeight, reached)) {
        client.track('$scroll', { depth, viewportWidth: win.innerWidth, path: win.location.pathname });
      }
    };
    const onNavigate = () => {
      if (pending !== undefined) win.clearTimeout(pending);
      pending = undefined;
      last = 0;
      scrollPath = win.location.pathname;
      reached = new Set();
    };
    const onScroll = () => {
      if (client.getConsent() === 'none') return;
      if (win.location.pathname !== scrollPath) onNavigate();
      const delay = last + SCROLL_THROTTLE_MS - Date.now();
      if (delay <= 0) {
        if (pending !== undefined) win.clearTimeout(pending);
        measure();
      } else if (pending === undefined) {
        pending = win.setTimeout(measure, delay);
      }
    };
    resetScroll=onNavigate;
    cleanups.push(client.onStateChange(onNavigate));
    win.addEventListener('scroll', onScroll, { passive: true });
    win.addEventListener('popstate', onNavigate);
    cleanups.push(() => {
      if (pending !== undefined) win.clearTimeout(pending);
      win.removeEventListener('scroll', onScroll);
      win.removeEventListener('popstate', onNavigate);
    });
  }

  if (options.errors !== false) {
    const trackError = (name: string) => {
      let lastPath = '';
      let lastAt = -Infinity;
      return () => {
        if (client.getConsent() === 'none') return;
        const path = win.location.pathname;
        const now = win.performance.now();
        if (path === lastPath && now - lastAt < ERROR_THROTTLE_MS) return;
        lastPath = path;
        lastAt = now;
        client.track(name);
      };
    };
    const onError = trackError('$javascript_error');
    const onRejection = trackError('$unhandled_rejection');
    win.addEventListener('error', onError);
    win.addEventListener('unhandledrejection', onRejection);
    cleanups.push(() => {
      win.removeEventListener('error', onError);
      win.removeEventListener('unhandledrejection', onRejection);
    });
  }

  if (options.heartbeat !== false) {
    cleanups.push(
      startHeartbeat(
        {
          track: (name) => {timing?.checkpoint();client.track(name)},
          isVisible: () => doc.visibilityState === 'visible',
          setIntervalFn: (cb, ms) => win.setInterval(cb, ms),
          clearIntervalFn: (h) => win.clearInterval(h as number),
        },
        options.heartbeatMs,
      ),
    );
  }

  // Send what is queued when the page is hidden or closed; sendBeacon survives unloading.
  const onHide = () => {
    if (doc.visibilityState === 'hidden') void client.flush(true);
  };
  const onPageHide = () => {timing?.hide();void client.flush(true)};
  doc.addEventListener('visibilitychange', onHide);
  win.addEventListener('pagehide', onPageHide);
  cleanups.push(() => {
    doc.removeEventListener('visibilitychange', onHide);
    win.removeEventListener('pagehide', onPageHide);
  });

  return () => cleanups.forEach((fn) => fn());
}
