import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

describe('404 page', () => {
  it('is built in the site’s style, with a way back home', async () => {
    const page = await (await buildFixture('site')).page('/404.html');

    expect(page.querySelector('h1')?.textContent).toContain('404');
    expect(page.querySelector('.masthead .brand-name')?.textContent).toBe('meiLabs');
    expect(page.querySelector('#themeToggle')).not.toBeNull();
    expect(page.querySelector('main a[href="/"]')).not.toBeNull();
  });
});
