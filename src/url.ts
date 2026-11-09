const TRACKING_PARAMS = new Set(['gclid', 'fbclid', 'trk', 'trackingid', 'refid']);

/**
 * Make two links to the same posting compare equal.
 * Removes the hash, utm_* parameters, a few other tracking parameters,
 * and a trailing slash. Sorts the remaining parameters.
 * Input that is not a URL comes back trimmed.
 */
export function normalizeUrl(input: unknown): string {
  if (typeof input !== 'string') return '';
  const raw = input.trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  url.hash = '';
  const kept = [...url.searchParams.entries()].filter(([key]) => {
    const k = key.toLowerCase();
    return !k.startsWith('utm_') && !TRACKING_PARAMS.has(k);
  });
  kept.sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  for (const [key, value] of kept) url.searchParams.append(key, value);
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.replace(/\/+$/, '');
  }
  return url.toString();
}

export function hostnameOf(input: string): string {
  try {
    return new URL(input).hostname;
  } catch {
    return '';
  }
}

export function isSavableUrl(input: unknown): input is string {
  if (typeof input !== 'string') return false;
  try {
    const { protocol } = new URL(input);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
