// Words the Owner edits by hand.

/** The hero lead's first two sentences. They are also the meta and og descriptions. */
export const SITE_PURPOSE = [
  'A test bench for whatever I’m learning.',
  'I build, break and ship things here, and keep the dead ends next to the wins.',
] as const;

/** The "Right now" clause: what I'm focused on. Change this one line when that changes. */
export const RIGHT_NOW = 'agentic engineering';

export const SITE_NAME = 'meiLabs';
export const SITE_URL = 'https://meilabs.dev';
export const SITE_DESCRIPTION = SITE_PURPOSE.join(' ');
