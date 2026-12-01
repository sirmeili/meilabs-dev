import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const FIRST_TWO_SENTENCES =
  'A test bench for whatever I’m learning. I build, break and ship things here, and keep the dead ends next to the wins.';

describe('front page', () => {
  it('uses the hero lead’s first two sentences as the meta and og descriptions', async () => {
    const page = await (await buildFixture('site')).page('/');

    expect(page.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(FIRST_TWO_SENTENCES);
    expect(page.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(FIRST_TWO_SENTENCES);
  });

  it('says in the hero lead what the site is and what I’m on right now', async () => {
    const page = await (await buildFixture('site')).page('/');
    const lead = page.querySelector('.hero-lead')?.textContent?.replace(/\s+/g, ' ').trim();

    expect(lead).toBe(`${FIRST_TWO_SENTENCES} Right now that’s agentic engineering.`);
    expect(page.querySelector('.hero-lead strong')?.textContent).toBe('agentic engineering');
  });
});
