import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError, expectBuildWarning } from '../support/fixture-build.ts';

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

async function page(sitePath: string) {
  return (await buildFixture('site')).page(sitePath);
}

function group(doc: Document, heading: string) {
  const section = [...doc.querySelectorAll('section.suggestion-group')].find((s) => text(s.querySelector('h2')) === heading);
  return [...(section?.querySelectorAll('.suggestion') ?? [])];
}

const titles = (cards: Element[]) => cards.map((c) => text(c.querySelector('.s-title')));

describe('the Suggestions page', () => {
  it('lists Next up Suggestions, newest first, without the form’s “Suggestion:” prefix', async () => {
    const doc = await page('/suggestions/');

    expect(titles(group(doc, 'Next up'))).toEqual([
      'Learn Zig',
      'A flaky-test detector',
      'Agent memory',
      "Hamel's evals course",
    ]);
  });

  it('lists Done Suggestions with what each became, from the Owner’s closing comment', async () => {
    const doc = await page('/suggestions/');
    const done = group(doc, 'Done');

    expect(titles(done)).toEqual(['Mutation testing']);
    expect(text(done[0].querySelector('.s-credit'))).toBe('Suggested by @carol-tests → became /learning/agentic-engineering/testing-ai-written-code/');
    expect(done[0].querySelector('a.s-became')?.getAttribute('href')).toBe('https://meilabs.dev/learning/agentic-engineering/testing-ai-written-code/');
  });

  it('lists Declined Suggestions as “Considered, not now”, with the Owner’s reason', async () => {
    const doc = await page('/suggestions/');
    const declined = group(doc, 'Considered, not now');

    expect(titles(declined)).toEqual(['Learn COBOL']);
    expect(text(declined[0].querySelector('.s-reason'))).toBe('Not this year; I want to go deeper in one language first.');
  });

  it('ignores closing comments by anyone but the Owner', async () => {
    const html = (await page('/suggestions/')).documentElement.outerHTML;

    expect(html).not.toContain('evil.example');
    expect(html).not.toContain('VISITOR-WORDS-NEVER-SHOWN');
  });

  it.each([
    ['an Untriaged Suggestion', 'Still waiting for triage'],
    ['Spam', 'Cheap crypto'],
    ['a pull request', 'A pull request, not an issue'],
    ['an issue that also has a wayfinder:* label', 'A wayfinder issue'],
    ['an issue without the suggestion label', 'the menu is slow'],
  ])('never shows %s', async (_what, title) => {
    const doc = await page('/suggestions/');

    expect(text(doc.querySelector('main'))).not.toContain(title);
  });
});

describe('a Suggestion card', () => {
  const credit = async (title: string) => {
    const doc = await page('/suggestions/');
    const card = [...doc.querySelectorAll('.suggestion')].find((c) => text(c.querySelector('.s-title')) === title);
    return text(card?.querySelector('.s-credit'));
  };

  it('credits the Visitor by username when they ticked the Credit box', async () => {
    expect(await credit('Learn Zig')).toBe('Suggested by @zig-fan');
  });

  it('credits the Advisor for a suggested-by:agent Suggestion', async () => {
    expect(await credit('Agent memory')).toBe('Suggested by the Advisor');
  });

  it('credits “a visitor” when the Credit box wasn’t ticked', async () => {
    expect(await credit('A flaky-test detector')).toBe('Suggested by a visitor');
  });

  it('links to its issue and to the Suggestion form', async () => {
    const doc = await page('/suggestions/');
    const card = doc.getElementById('suggestion-104');

    expect(card?.querySelector('a.s-issue')?.getAttribute('href')).toBe('https://github.com/sirmeili/meilabs-dev/issues/104');
    expect(card?.querySelector('a.s-form')?.getAttribute('href')).toBe('https://github.com/sirmeili/meilabs-dev/issues/new?template=suggestion.yml');
  });

  it('shows its Kind, and links its Track and Area', async () => {
    const doc = await page('/suggestions/');
    const labels = doc.getElementById('suggestion-101')?.querySelector('.s-labels');

    expect(text(labels?.querySelector('.s-kind'))).toBe('Course');
    expect(labels?.querySelector('a.s-track')?.getAttribute('href')).toBe('/learning/agentic-engineering/');
    expect(text(labels?.querySelector('a.s-area'))).toBe('Evals');
    expect(labels?.querySelector('a.s-area')?.getAttribute('href')).toBe('/learning/agentic-engineering/evals/');
  });
});

describe('Suggestions needing the Owner’s attention', () => {
  const CASE = 'suggestions-needing-attention';

  it('shows a Done Suggestion with no Owner closing comment without a link, and warns', async () => {
    const warning = await expectBuildWarning(CASE, 'suggestion-closing-comment-missing', 'Suggestion #1 ');
    const doc = await (await buildFixture(CASE)).page('/suggestions/');
    const card = group(doc, 'Done')[0];

    expect(warning.message).toContain('Became:');
    expect(text(card?.querySelector('.s-title'))).toBe('Closed by a stranger');
    expect(text(card?.querySelector('.s-credit'))).toBe('Suggested by @alice-learns');
    expect(card?.querySelector('.s-became')).toBeNull();
    expect(doc.documentElement.outerHTML).not.toContain('evil.example');
  });

  it('shows a Declined Suggestion with no Owner closing comment without a reason, and warns', async () => {
    const warning = await expectBuildWarning(CASE, 'suggestion-closing-comment-missing', 'Suggestion #2 ');
    const doc = await (await buildFixture(CASE)).page('/suggestions/');
    const card = group(doc, 'Considered, not now')[0];

    expect(warning.message).toContain('Reason:');
    expect(text(card?.querySelector('.s-title'))).toBe('Declined without a word');
    expect(card?.querySelector('.s-reason')).toBeNull();
  });

  it('shows a Suggestion closed as a duplicate as Declined, not Done, with the Owner’s reason', async () => {
    const doc = await (await buildFixture(CASE)).page('/suggestions/');
    const card = group(doc, 'Considered, not now').find((c) => text(c.querySelector('.s-title')) === 'Already suggested');

    expect(titles(group(doc, 'Done'))).not.toContain('Already suggested');
    expect(text(card?.querySelector('.s-reason'))).toBe('Same as an earlier one.');
  });

  it('shows a Suggestion closed as a duplicate as Done when the Owner’s closing comment says what it became', async () => {
    const doc = await (await buildFixture(CASE)).page('/suggestions/');
    const card = group(doc, 'Done').find((c) => text(c.querySelector('.s-title')) === 'A duplicate that still became something');

    expect(card?.querySelector('a.s-became')?.getAttribute('href')).toBe('https://meilabs.dev/courses/evals-in-practice/');
  });

  it.each([
    ['a kind: slug that isn’t a Kind', 'kind:podcast'],
    ['a track: slug that isn’t a Track', 'track:cooking'],
    ['an area: slug that isn’t an Area of its Track', 'area:evalz'],
  ])('warns about %s', async (_what, label) => {
    await expectBuildWarning(CASE, 'unknown-suggestion-label', `"${label}"`);
  });

  it('doesn’t warn about labels that match', async () => {
    const build = await buildFixture(CASE);
    const labelWarnings = build.warnings.filter((w) => w.rule === 'unknown-suggestion-label').map((w) => w.message);

    expect(labelWarnings).toHaveLength(3);
    expect(labelWarnings.join('\n')).not.toContain('Suggestion #6 ');
  });

  it('says an unknown area: slug is neither an Area nor a Region', async () => {
    const warning = await expectBuildWarning(CASE, 'unknown-suggestion-label', '"area:evalz"');

    expect(warning.message).toContain("isn't an Area or a Region");
  });

  it.each([
    ['with', 'Suggestion #7 '],
    ['without', 'Suggestion #8 '],
  ])('doesn’t warn about an area: slug naming a Region in the Landscape (%s a track: label)', async (_with, suggestion) => {
    const build = await buildFixture(CASE);
    const labelWarnings = build.warnings.filter((w) => w.rule === 'unknown-suggestion-label').map((w) => w.message);

    expect(labelWarnings.join('\n')).not.toContain(suggestion);
  });
});

describe('Suggestions that can’t be read', () => {
  it('fail the build, so the last good site stays live', async () => {
    const error = await expectBuildError('unreadable-suggestions', 'suggestions-unreadable');

    expect(error.message).toContain('sirmeili/meilabs-dev');
  });
});

describe('the Whatever’s next bay', () => {
  it('counts the Next up Suggestions on its card', async () => {
    const doc = await page('/');
    const bay = doc.querySelector('.ledger-card[data-bay="suggestions"]');

    expect(text(bay?.querySelector('.card-footer span'))).toBe('NEXT UP: 4');
  });

  it('lists the newest few Next up Suggestions in its drawer, which leads to /suggestions', async () => {
    const doc = await page('/');
    const box = doc.createElement('div');
    box.innerHTML = doc.getElementById('drawer-spec-suggestions')?.innerHTML ?? '';
    const items = [...box.querySelectorAll('.drawer-list a')].map((a) => [text(a), a.getAttribute('href')]);

    expect(items).toEqual([
      ['Learn Zig', '/suggestions/#suggestion-104'],
      ['A flaky-test detector', '/suggestions/#suggestion-103'],
      ['Agent memory', '/suggestions/#suggestion-102'],
    ]);
    expect(box.querySelector('a.drawer-go')?.getAttribute('href')).toBe('/suggestions/');
  });
});

describe('a Track page', () => {
  it.each([
    ['/learning/agentic-engineering/', ['Agent memory', "Hamel's evals course"]],
    ['/learning/languages/', ['Learn Zig']],
  ])('%s lists only that Track’s Next up Suggestions', async (trackPath, expected) => {
    const doc = await page(trackPath);

    expect(titles([...doc.querySelectorAll('.track-next-up .suggestion')])).toEqual(expected);
  });
});
