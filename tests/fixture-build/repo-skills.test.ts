// Repo skills: Skills whose home is the one repo they serve, opted in under
// `skills:` in that repo's meilabs.yaml (fixture case `repo-skills`). Its one Entry,
// shaped like /journal's output once approved, cites `skill: journal`.
import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildWarning } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('repo-skills')).page(sitePath);
}

describe('A listed Repo skill', () => {
  it('has a page with a Repo skill badge linking to its folder in its home repo, and no install commands', async () => {
    const doc = await page('/skills/deploy-widget/');
    const home = doc.querySelector('.skill-home-fact');

    expect(text(doc.querySelector('h1'))).toBe('deploy-widget');
    expect(text(doc.querySelector('.page-lead'))).toBe('Deploy the widget to staging.');
    expect(text(home?.querySelector('.badge'))).toBe('Repo skill');
    expect(home?.querySelector('a')?.getAttribute('href')).toBe(
      'https://github.com/sirmeili/widget/tree/HEAD/.claude/skills/deploy-widget',
    );
    expect(doc.querySelector('.install')).toBeNull();
    expect(text(doc.querySelector('.skill-history .history'))).toContain('Add deploy-widget');
  });

  it('is listed on the Skills index with its badge', async () => {
    const doc = await page('/skills/');
    const row = [...doc.querySelectorAll('.skill-list li')].find((li) => text(li.querySelector('a.skill-name')) === 'deploy-widget');

    expect(row?.querySelector('a.skill-name')?.getAttribute('href')).toBe('/skills/deploy-widget/');
    expect(text(row?.querySelector('.skill-home'))).toBe('Repo skill');
  });
});

describe('A private Repo skill', () => {
  it('has a page marked "private repo", with its SKILL.md shown and no link to, or name of, its repo', async () => {
    const doc = await page('/skills/secret-helper/');
    const home = doc.querySelector('.skill-home-fact');

    expect(text(home?.querySelector('.badge'))).toBe('Repo skill');
    expect(text(home?.querySelector('.private-repo'))).toBe('private repo');
    expect(home?.querySelector('a')).toBeNull();
    expect(text(doc.querySelector('details.skill-md'))).toContain('Baked into the built site from the private repo.');
    expect(doc.documentElement.outerHTML).not.toMatch(/sirmeili\/probe/i);
  });

  it('shows no history', async () => {
    const doc = await page('/skills/secret-helper/');

    expect(text(doc.querySelector('.skill-history'))).not.toContain('Add secret-helper');
  });
});

describe('Skill folders not listed in their meilabs file', () => {
  it('warn about a folder that is neither listed nor marked `not-mine: true`, and show no page for it', async () => {
    const warning = await expectBuildWarning('repo-skills', 'unlisted-repo-skill', 'stray');

    expect(warning.message).toContain('sirmeili/widget');
    const skills = await page('/skills/');
    expect(text(skills.querySelector('.skill-list'))).not.toContain('stray');
  });

  it('say nothing about a `not-mine: true` folder, and show no page for it', async () => {
    const build = await buildFixture('repo-skills');

    expect(build.warnings.map((w) => w.message).join('\n')).not.toContain('borrowed');
    expect(text((await page('/skills/')).querySelector('.skill-list'))).not.toContain('borrowed');
  });
});

describe("This repo's own Repo skills", () => {
  it("come from this repo's meilabs.yaml, which only lists skills", async () => {
    const doc = await page('/skills/journal/');

    expect(text(doc.querySelector('.skill-home-fact .badge'))).toBe('Repo skill');
    expect(doc.querySelector('.skill-home-fact a')?.getAttribute('href')).toBe(
      'https://github.com/sirmeili/meilabs-dev/tree/HEAD/.claude/skills/journal',
    );
  });

  it('show their SKILL.md', async () => {
    const doc = await page('/skills/journal/');

    expect(text(doc.querySelector('details.skill-md'))).toContain('Write an Entry.');
  });

  it('list an Entry that cites them as a `skill:` Source, written the way /journal writes it', async () => {
    const doc = await page('/skills/journal/');
    const cited = [...doc.querySelectorAll('.cited-by .row a.ttl')].map((a) => a.getAttribute('href'));

    expect(cited).toEqual(['/entries/journal-writes-its-first-entry/']);
  });

  it('include /project-page, with a Repo skill badge linking to its folder', async () => {
    const doc = await page('/skills/project-page/');

    expect(text(doc.querySelector('.skill-home-fact .badge'))).toBe('Repo skill');
    expect(doc.querySelector('.skill-home-fact a')?.getAttribute('href')).toBe(
      'https://github.com/sirmeili/meilabs-dev/tree/HEAD/.claude/skills/project-page',
    );
    expect(text(doc.querySelector('details.skill-md'))).toContain('Put a Project on meilabs.dev.');
  });

  it("don't make meilabs a Project", async () => {
    const doc = await page('/projects/');

    expect(text(doc.querySelector('main'))).toContain('Widget');
    expect(text(doc.querySelector('main'))).not.toMatch(/meilabs-dev/i);
  });
});
