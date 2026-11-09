import type { PageSignals } from './types';

/**
 * Runs inside the page, injected with chrome.scripting.executeScript({ func }).
 * It must stay self-contained: it cannot use imports or outer variables.
 * It only reads. It returns raw facts, and detect.ts interprets them.
 */
export function collectPageSignals(): PageSignals {
  const meta = (property: string): string => {
    const el =
      document.querySelector(`meta[property="${property}"]`) ?? document.querySelector(`meta[name="${property}"]`);
    return el?.getAttribute('content') ?? '';
  };
  const jsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
    .slice(0, 10)
    .map((el) => (el.textContent ?? '').slice(0, 200000));
  return {
    url: location.href,
    title: document.title,
    jsonLd,
    ogSiteName: meta('og:site_name'),
    ogTitle: meta('og:title'),
  };
}
