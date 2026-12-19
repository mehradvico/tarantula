const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id'] as const;
const publicLabel = /^[\p{L}\p{N} _./+\-]+$/u;
const longNumber = /\p{Nd}{6,}/u;

/** Keeps public campaign labels, without copying unrelated URL fields into the event. */
export function campaignProperties(href: string): Record<string, string> {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return {};
  }
  const tags: Record<string, string> = {};
  for (const key of KEYS) {
    const value = url.searchParams.get(key)?.trim() ?? '';
    if (value.length <= 100 && publicLabel.test(value) && !longNumber.test(value)) tags[key] = value;
  }
  return tags.utm_source ? tags : {};
}
