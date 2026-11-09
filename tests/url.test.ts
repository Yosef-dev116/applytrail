import { describe, expect, it } from 'vitest';
import { isSavableUrl, normalizeUrl } from '../src/url';

describe('normalizeUrl', () => {
  it('strips the hash and utm_* parameters', () => {
    expect(normalizeUrl('https://example.com/jobs/1?utm_source=x&utm_medium=y#apply')).toBe('https://example.com/jobs/1');
  });
  it('keeps meaningful parameters, sorted', () => {
    expect(normalizeUrl('https://example.com/j?b=2&UTM_Campaign=z&a=1')).toBe('https://example.com/j?a=1&b=2');
  });
  it('removes common click trackers', () => {
    expect(normalizeUrl('https://example.com/j?gh_jid=9&fbclid=abc&gclid=def&trackingId=1&refId=2')).toBe(
      'https://example.com/j?gh_jid=9',
    );
  });
  it('removes a trailing slash but keeps the root', () => {
    expect(normalizeUrl('https://example.com/jobs/1/')).toBe('https://example.com/jobs/1');
    expect(normalizeUrl('https://example.com/')).toBe('https://example.com/');
  });
  it('treats equal postings as equal', () => {
    expect(normalizeUrl('https://Example.com/jobs/1?utm_source=a#top')).toBe(normalizeUrl('https://example.com/jobs/1/'));
  });
  it('returns trimmed text for non-URLs and empty for non-strings', () => {
    expect(normalizeUrl('  not a url ')).toBe('not a url');
    expect(normalizeUrl(null)).toBe('');
    expect(normalizeUrl(7)).toBe('');
  });
});

describe('isSavableUrl', () => {
  it('accepts http and https only', () => {
    expect(isSavableUrl('https://a.test/x')).toBe(true);
    expect(isSavableUrl('http://a.test/x')).toBe(true);
    expect(isSavableUrl('chrome://extensions')).toBe(false);
    expect(isSavableUrl('file:///tmp/a.html')).toBe(false);
    expect(isSavableUrl(undefined)).toBe(false);
    expect(isSavableUrl('nope')).toBe(false);
  });
});
