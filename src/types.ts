export const STATUSES = ['Saved', 'Applied', 'Interviewing', 'Offer', 'Rejected'] as const;
export type Status = (typeof STATUSES)[number];

export interface Job {
  id: string;
  /** Normalized URL. This is the identity used by the duplicate guard. */
  url: string;
  title: string;
  company: string;
  hostname: string;
  pageTitle: string;
  status: Status;
  notes: string;
  /** Local date, YYYY-MM-DD. */
  savedDate: string;
  /** Local date, YYYY-MM-DD, or empty until the job is marked Applied. */
  appliedDate: string;
  updatedAt: number;
}

/** Raw facts read from the page. The page script collects them and detect.ts interprets them. */
export interface PageSignals {
  url: string;
  title: string;
  jsonLd: string[];
  ogSiteName: string;
  ogTitle: string;
}

export interface Detected {
  company: string;
  title: string;
}
