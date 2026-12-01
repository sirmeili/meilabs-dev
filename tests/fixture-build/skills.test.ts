// The Skills Section: Installable Skills found in meiskills (fixture repo
// sirmeili/meiskills in the `site` case).
import { describe, expect, it } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('site')).page(sitePath);
}

describe('Skills index', () => {
  it('lists every Skill in meiskills, with its description, linking to its page', async () => {
    const doc = await page('/skills/');
    const rows = [...doc.querySelectorAll('.skill-list li')].map((li) => ({
      name: text(li.querySelector('a.skill-name')),
      href: li.querySelector('a.skill-name')?.getAttribute('href'),
      description: text(li.querySelector('.skill-desc')),
    }));

    expect(rows).toEqual([
      { name: '3d-model', href: '/skills/3d-model/', description: 'Design a printable parametric OpenSCAD model.' },
      { name: 'red-check', href: '/skills/red-check/', description: "Check that a branch's new tests fail without its source changes." },
      { name: 'test-integrity', href: '/skills/test-integrity/', description: "Check a branch's diff for tests weakened to get to green." },
    ]);
  });

  it('links to the meiskills repo and shows the command to add the marketplace', async () => {
    const doc = await page('/skills/');

    expect(doc.querySelector('a[href="https://github.com/sirmeili/meiskills"]')).not.toBeNull();
    expect(text(doc.querySelector('.marketplace-add code'))).toBe('/plugin marketplace add sirmeili/meiskills');
  });
});

describe('Skill page', () => {
  const skillPage = () => page('/skills/red-check/');

  it('shows the name and description from the SKILL.md frontmatter', async () => {
    const doc = await skillPage();

    expect(text(doc.querySelector('h1'))).toBe('red-check');
    expect(text(doc.querySelector('.page-lead'))).toBe("Check that a branch's new tests fail without its source changes.");
  });

  it('shows its home in meiskills with an Installable badge', async () => {
    const doc = await skillPage();
    const home = doc.querySelector('.skill-home-fact');

    expect(text(home?.querySelector('.badge'))).toBe('Installable');
    expect(text(home)).toContain('meiskills-agentic-engineering');
    expect(home?.querySelector('a')?.getAttribute('href')).toBe(
      'https://github.com/sirmeili/meiskills/tree/HEAD/plugins/meiskills-agentic-engineering/skills/red-check',
    );
  });

  it('shows the commands to add the marketplace, install the plugin and run the Skill', async () => {
    const doc = await skillPage();
    const commands = [...doc.querySelectorAll('.install .command code')].map(text);

    expect(commands).toEqual([
      '/plugin marketplace add sirmeili/meiskills',
      '/plugin install meiskills-agentic-engineering@meiskills',
      '/meiskills-agentic-engineering:red-check',
    ]);
  });

  it('links where it came from', async () => {
    const doc = await skillPage();
    const links = [...doc.querySelectorAll('.came-from a')].map((a) => ({ text: text(a), href: a.getAttribute('href') }));

    expect(links).toEqual([
      { text: 'Agentic engineering', href: '/learning/agentic-engineering/' },
      { text: 'widget', href: '/projects/widget/' },
    ]);
  });

  it('credits who it was adapted from', async () => {
    const doc = await skillPage();
    const adapted = doc.querySelector('.adapted-from');

    expect(text(adapted)).toBe('Adapted from Matt Pocock\'s tdd skill');
    expect(adapted?.querySelector('a')?.getAttribute('href')).toBe('https://github.com/mattpocock/skills');
  });

  it('shows no "Adapted from" for a Skill that isn’t credited', async () => {
    const doc = await page('/skills/test-integrity/');

    expect(doc.querySelector('.adapted-from')).toBeNull();
  });

  it('renders the SKILL.md, without its frontmatter, collapsed', async () => {
    const doc = await skillPage();
    const details = doc.querySelector('details.skill-md');

    expect(details).not.toBeNull();
    expect(details?.hasAttribute('open')).toBe(false);
    expect(text(details?.querySelector('h1'))).toBe('Red check');
    expect(text(details?.querySelector('strong'))).toBe('new tests');
    expect(text(details)).not.toContain('description:');
  });

  it('shows its history: the plugin version and recent commits to its folder, linked to GitHub', async () => {
    const doc = await skillPage();
    const history = doc.querySelector('.skill-history');
    const commits = [...(history?.querySelectorAll('.history li') ?? [])].map((li) => ({
      date: text(li.querySelector('.when')),
      message: text(li.querySelector('.msg')),
      href: li.querySelector('a')?.getAttribute('href'),
    }));

    expect(text(history?.querySelector('.plugin-version'))).toBe('meiskills-agentic-engineering v2.0.0');
    expect(commits).toEqual([
      { date: '20 NOV 2026', message: 'red-check: handle renamed files', href: 'https://github.com/sirmeili/meiskills/commit/c3c3c3c3c3c3c3c3' },
      { date: '02 NOV 2026', message: 'Add red-check', href: 'https://github.com/sirmeili/meiskills/commit/a1a1a1a1a1a1a1a1' },
    ]);
  });

  it('lists the Entries that cite it as a Source, newest first', async () => {
    const doc = await skillPage();
    const cited = [...doc.querySelectorAll('.cited-by .row a.ttl')].map((a) => a.getAttribute('href'));

    expect(cited).toEqual(['/entries/tests-in-ci/', '/entries/drawer-lands/']);
  });

  it('is linked from the "Based on" footer of an Entry that cites it', async () => {
    const doc = await page('/entries/drawer-lands/');
    const link = doc.querySelector('.sources a');

    expect(link?.getAttribute('href')).toBe('/skills/red-check/');
  });
});

describe('Skills navigation', () => {
  it('lists the Skills in the Skills bay’s drawer and under Skills in the site menu', async () => {
    const doc = await page('/');
    const drawer = doc.getElementById('drawer-spec-skills');
    const box = doc.createElement('div');
    box.innerHTML = drawer?.innerHTML ?? '';
    const drawerLinks = [...box.querySelectorAll('.drawer-list a')].map((a) => a.getAttribute('href'));
    const skillsInMenu = [...doc.querySelectorAll('nav[aria-label="Site menu"] a[href="/skills/"] + ul a')].map((a) =>
      a.getAttribute('href'),
    );
    const expected = ['/skills/3d-model/', '/skills/red-check/', '/skills/test-integrity/'];

    expect(drawerLinks).toEqual(expected);
    expect(skillsInMenu).toEqual(expected);
  });
});
