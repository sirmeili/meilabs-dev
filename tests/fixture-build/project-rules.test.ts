// Build rules for Projects and Prototypes (#31).
import { describe, expect, it } from 'vitest';
import { buildFixture, expectBuildError, expectBuildWarning } from '../support/fixture-build.ts';

describe('Project and Prototype build rules', () => {
  it('fails the build when a stubbed repo has no meilabs file', async () => {
    const error = await expectBuildError('a-stub-whose-repo-has-no-meilabs-file', 'missing-meilabs-file');

    expect(error.message).toContain('projects/bare.yaml');
    expect(error.message).toContain('sirmeili/bare');
  });

  it('fails the build when a Project grew from a Prototype that doesn’t exist', async () => {
    const error = await expectBuildError('a-project-grown-from-a-missing-prototype', 'broken-ref');

    expect(error.message).toContain('nowhere');
  });
});

describe('Project page build rules (#62)', () => {
  it('fails the build when a Stub’s page: block is invalid, naming the Stub and the field', async () => {
    const error = await expectBuildError('a-project-with-an-invalid-page-block', 'invalid-page-block');

    expect(error.message).toContain('projects/muddled.yaml');
    expect(error.message).toContain('page.chips[0].state');
  });

  it('fails the build when a Surface screenshot is both a Cut-out and framed, naming the Stub and the field (#116)', async () => {
    const error = await expectBuildError('a-surface-screenshot-cut-out-and-framed', 'invalid-page-block');

    expect(error.message).toContain('projects/clashing.yaml');
    expect(error.message).toContain('page.surfaces[0].screenshot.cutout');
  });

  it('fails the build when a repo’s meilabs file has a page: block, which belongs in the Stub', async () => {
    const error = await expectBuildError('a-meilabs-file-with-a-page-block', 'page-in-meilabs-file');

    expect(error.message).toContain('sirmeili/bossy/meilabs.yaml');
    expect(error.message).toContain('page');
    expect(error.message).toContain('projects/bossy.yaml');
  });

  it('fails the build when the meilabs file’s roadmap names an issue the repo doesn’t have', async () => {
    const error = await expectBuildError('a-project-with-a-missing-roadmap', 'missing-roadmap');

    expect(error.message).toContain('projects/lost.yaml');
    expect(error.message).toContain('sirmeili/lost/meilabs.yaml');
    expect(error.message).toContain('roadmap');
    expect(error.message).toContain('#99');
  });

  it('fails the build when a meilabs file still writes milestones:, naming the file and the field (#75)', async () => {
    const error = await expectBuildError('a-project-writing-milestones', 'invalid-meilabs-file', 'projects/named.yaml');

    expect(error.message).toContain('sirmeili/named/meilabs.yaml');
    expect(error.message).toContain('meilabs.yaml): milestones:');
  });

  it('fails the build when a Stub still writes milestones:, naming the file and the field (#75)', async () => {
    const error = await expectBuildError('a-project-writing-milestones', 'invalid-meilabs-file', 'projects/stubbed.yaml');

    expect(error.message).toMatch(/^\S*projects\/stubbed\.yaml \(with sirmeili\/stubbed\/meilabs\.yaml\): milestones: /);
  });

  it('fails the build when a Prototype stub has a page: block', async () => {
    const error = await expectBuildError('a-prototype-with-a-page-block', 'page-on-prototype');

    expect(error.message).toContain('prototypes/probe.yaml');
  });

  it('fails the build when the Stub features a Decision record the repo doesn’t have', async () => {
    const error = await expectBuildError('a-project-featuring-a-missing-decision-record', 'missing-decision-record');

    expect(error.message).toContain('projects/archive.yaml');
    expect(error.message).toContain('page.bench.featured[1]');
    expect(error.message).toContain('7');
  });

  it('names each place a missing Decision record is featured', async () => {
    const error = await expectBuildError('a-project-featuring-a-missing-decision-record', 'missing-decision-record', 'page.bench.featured[2]');

    expect(error.message).toContain('7');
  });

  it('fails the build when the page: block names an image that isn’t in the Project’s image folder', async () => {
    const error = await expectBuildError('a-project-page-naming-a-missing-image', 'missing-image');

    expect(error.message).toContain('projects/blurry.yaml');
    expect(error.message).toContain('nowhere.png');
    expect(error.message).toContain('projects/blurry/');
  });

  it('fails the build when the Sketch or one of its screenshots isn’t in the Project’s image folder', async () => {
    const sketch = await expectBuildError('a-project-page-naming-a-missing-image', 'missing-image', 'no-sketch.svg');
    const shot = await expectBuildError('a-project-page-naming-a-missing-image', 'missing-image', 'no-shot.png');

    expect(sketch.message).toContain('projects/blurry.yaml: page.sketch.image');
    expect(shot.message).toContain('projects/blurry.yaml: page.sketch.screenshots[0].image');
  });

  it('fails the build when the Wordmark isn’t in the Project’s image folder (#82)', async () => {
    const error = await expectBuildError('a-project-page-naming-a-missing-image', 'missing-image', 'no-wordmark.svg');

    expect(error.message).toContain('projects/blurry.yaml: page.wordmark');
    expect(error.message).toContain('projects/blurry/');
  });

  it('fails the build when the Wordmark isn’t an SVG file, by its name (#82)', async () => {
    const error = await expectBuildError('a-project-wordmark-that-isnt-an-svg', 'invalid-page-block', 'projects/pictured.yaml');

    expect(error.message).toContain('page.wordmark');
    expect(error.message).toContain('wordmark.png');
  });

  it('fails the build when the Wordmark isn’t an SVG inside, whatever its name (#82)', async () => {
    const error = await expectBuildError('a-project-wordmark-that-isnt-an-svg', 'invalid-wordmark');

    expect(error.message).toContain('projects/disguised.yaml: page.wordmark');
    expect(error.message).toContain('projects/disguised/wordmark.svg');
  });

  it('fails the build when the Wordmark has a <style> element, whose rules would restyle the page’s other SVGs (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-with-a-style-element', 'unsafe-wordmark');

    expect(error.message).toContain('projects/stylish.yaml: page.wordmark: projects/stylish/wordmark.svg');
    expect(error.message).toContain('<style>');
    expect(error.message).toContain('fill');
  });

  it('fails the build when the Wordmark has a <script>, which the page would run (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-with-a-script', 'unsafe-wordmark');

    expect(error.message).toContain('projects/scripted.yaml: page.wordmark: projects/scripted/wordmark.svg');
    expect(error.message).toContain('<script>');
  });

  it('fails the build when the Wordmark has an on… event attribute, which the page would run (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-with-an-event-attribute', 'unsafe-wordmark', 'projects/clicky.yaml');

    expect(error.message).toContain('projects/clicky.yaml: page.wordmark: projects/clicky/wordmark.svg');
    expect(error.message).toContain('onclick');
  });

  it('fails the build when the Wordmark animates an href or an on… attribute, which would get past those rules (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-with-an-event-attribute', 'unsafe-wordmark', 'projects/animated.yaml');

    expect(error.message).toContain('projects/animated.yaml: page.wordmark: projects/animated/wordmark.svg');
    expect(error.message).toContain('<set attributeName="href">');
    expect(error.message).toContain('<animate attributeName="xlink:href">');
    expect(error.message).toContain('<set attributeName="onmouseover">');
    expect(error.message).toContain('animat');
    // Animating how it looks is fine.
    expect(error.message).not.toContain('opacity');
  });

  it('fails the build when the Wordmark has a <foreignObject>, which would put other markup on the page (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-with-a-foreign-object', 'unsafe-wordmark');

    expect(error.message).toContain('projects/foreign.yaml: page.wordmark: projects/foreign/wordmark.svg');
    expect(error.message).toContain('<foreignObject>');
  });

  it('fails the build when the Wordmark links to anything but its own fragments, so inlining it would load another site (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-linking-to-another-site', 'unsafe-wordmark', 'projects/outlinked.yaml');

    expect(error.message).toContain('projects/outlinked.yaml: page.wordmark: projects/outlinked/wordmark.svg');
    expect(error.message).toContain('<image xlink:href>');
    expect(error.message).not.toContain('<use');
  });

  it('fails the build when the Wordmark paints with a url() outside itself, in an attribute or a style attribute (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-linking-to-another-site', 'unsafe-wordmark', 'projects/painted.yaml');

    expect(error.message).toContain('projects/painted.yaml: page.wordmark: projects/painted/wordmark.svg');
    expect(error.message).toContain('<text fill>');
    expect(error.message).toContain('<text style>');
    // Its own url(#ink) is fine, and the outside URL isn't quoted.
    expect(error.message).not.toContain('<rect');
    expect(error.message).not.toContain('example.com');
  });

  it('fails the build when the Wordmark refers to an id it doesn’t have, which inlined would be the page’s (#83)', async () => {
    const error = await expectBuildError('a-project-wordmark-linking-to-another-site', 'unsafe-wordmark', 'projects/borrowed.yaml');

    expect(error.message).toContain('projects/borrowed.yaml: page.wordmark: projects/borrowed/wordmark.svg');
    expect(error.message).toContain('<g filter>');
    expect(error.message).toContain('<use href>');
    expect(error.message).toContain('its own ids');
  });

  it('builds a Wordmark that links only to its own ids and holds nothing unsafe, with no finding (#83)', async () => {
    const build = await buildFixture('project-pages');

    expect(build.passed).toBe(true);
    expect([...build.errors, ...build.warnings].filter((f) => f.message.includes('page.wordmark'))).toEqual([]);
  });

  it('builds RollCall’s own Wordmark with no error or warning (#85)', async () => {
    // The project-pages fixture's RollCall names the site's own projects/rollcall/wordmark.svg (it's a link to it).
    const build = await buildFixture('project-pages');

    expect(build.passed).toBe(true);
    expect([...build.errors, ...build.warnings].filter((f) => f.message.includes('projects/rollcall'))).toEqual([]);
    // It was checked: the Stub names it, and the hero shows it.
    expect((await build.page('/projects/rollcall/')).querySelector('.project-hero h1 > svg[aria-label="RollCall"]')).not.toBeNull();
  });

  it('warns, without failing the build, when no colour in a Wordmark follows the theme (#84)', async () => {
    const warning = await expectBuildWarning('a-project-wordmark-and-the-theme', 'wordmark-fixed-colours', 'projects/stark');

    expect(warning.message).toContain('projects/stark.yaml: page.wordmark: projects/stark/wordmark.svg');
    expect(warning.message).toContain('currentColor');
  });

  it('raises nothing for a Wordmark mixing currentColor, a site colour variable or light-dark() with a brand colour (#84)', async () => {
    const build = await buildFixture('a-project-wordmark-and-the-theme');

    expect(build.passed).toBe(true);
    const findings = [...build.errors, ...build.warnings].map((f) => f.message).join('\n');
    expect(findings).not.toMatch(/projects\/(inked|varied|shaded)/);
  });

  it('fails the build when the Sketch colours with fixed values, not currentColor or the site’s colour variables', async () => {
    const error = await expectBuildError('a-project-sketch-with-fixed-colours', 'sketch-fixed-colour');

    expect(error.message).toContain('projects/inky/sketch.svg');
    expect(error.message).toContain('#1a1a1a');
    expect(error.message).not.toContain('var(--accent)');
  });

  it('fails the build when a Sketch’s shape gets no fill from itself or a group around it, so it would be black', async () => {
    const error = await expectBuildError('a-project-sketch-with-unfilled-shapes', 'sketch-fixed-colour');

    expect(error.message).toContain('projects/sketchy.yaml: page.sketch.image');
    expect(error.message).toContain('<path>');
    // Filled by a group, a <style> rule and its own style: none of these are flagged.
    expect(error.message).not.toMatch(/<rect>|<circle>|<text>/);
  });

  it('fails the build when a Sketch colours with a variable the site doesn’t define', async () => {
    const error = await expectBuildError('a-project-sketch-with-an-unknown-colour-variable', 'sketch-fixed-colour');

    expect(error.message).toContain('projects/sketchy.yaml: page.sketch.image');
    // Only the unknown variable is listed; var(--text-primary) is the site's.
    expect(error.message).toContain('fixed values (var(--made-up))');
  });
});

describe('private repo build rules (#32)', () => {
  it('fails the build when GitHub says a repo is private but its stub lacks `private: true`', async () => {
    const error = await expectBuildError('a-private-stub-without-private-true', 'visibility-mismatch');

    expect(error.message).toContain('projects/hush.yaml');
    expect(error.message).toContain('sirmeili/hush');
    expect(error.message).toContain('private: true');
  });

  it('fails the build when the token can’t read a private repo', async () => {
    const error = await expectBuildError('an-unreadable-private-repo', 'repo-unreadable');

    expect(error.message).toContain('projects/locked.yaml');
    expect(error.message).toContain('sirmeili/locked');
    expect(error.message).toContain('token');
  });

  it('fails the build when a private item links into its own repo', async () => {
    const error = await expectBuildError('a-private-item-linking-into-its-own-repo', 'private-repo-leak');

    expect(error.message).toContain('prototypes/leaky.yaml');
    expect(error.message).toContain('summary');
    // The link is in the private repo's meilabs file, and CI logs are public: it isn't quoted.
    expect(error.message).toContain('meilabs.yaml');
    expect(error.message).not.toContain('https://github.com/sirmeili/leaky/issues/3');
  });

  it('fails the build when a private Project’s page: block links into its own repo', async () => {
    const error = await expectBuildError('a-private-project-page-linking-into-its-own-repo', 'private-repo-leak');

    expect(error.message).toContain('projects/blabby.yaml');
    expect(error.message).toContain('page.links[0].url');
    expect(error.message).not.toContain('https://github.com/sirmeili/blabby/issues/9');
  });

  it('fails the build when a private Project’s Sketch links into its own repo', async () => {
    const error = await expectBuildError('a-private-project-sketch-linking-into-its-own-repo', 'private-repo-leak');

    expect(error.message).toContain('projects/sketchy.yaml');
    expect(error.message).toContain('page.sketch.image');
    expect(error.message).not.toContain('issues/4');
  });

  it('fails the build when a private Project’s Wordmark links into its own repo, naming no link (#83)', async () => {
    const build = await buildFixture('a-private-project-wordmark-linking-into-its-own-repo');
    const error = await expectBuildError('a-private-project-wordmark-linking-into-its-own-repo', 'private-repo-leak');

    expect(error.message).toContain('projects/leaky.yaml: page.wordmark: projects/leaky/wordmark.svg');
    expect(build.output).not.toContain('issues/5');
  });

  it.each([
    ['history[0].name', 'issues/1'],
    ['build-log[0].name', 'issues/2'],
    ['decisions[0].title', 'docs/adr'],
    ['stats[0].label', 'pulls'],
  ])('fails the build when a private Project’s meilabs file links into its own repo in %s', async (field, link) => {
    const error = await expectBuildError('a-private-meilabs-file-linking-into-its-own-repo', 'private-repo-leak', `: ${field} `);

    expect(error.message).toContain('projects/chatty.yaml');
    expect(error.message).toContain('meilabs.yaml');
    expect(error.message).not.toContain(link);
  });
});

describe('Custom section build rules (#98)', () => {
  const invalid = (field: string) =>
    expectBuildError('a-project-with-an-invalid-custom-section', 'invalid-page-block', `${field}: `);

  it('fails the build on a Custom section with no heading, naming the Stub and the field', async () => {
    const error = await invalid('page.custom[0].heading');

    expect(error.message).toContain('projects/jumbled.yaml');
  });

  it('fails the build on a Custom section with no items', async () => {
    await invalid('page.custom[1].items');
  });

  it('fails the build on an empty card', async () => {
    await invalid('page.custom[2].items[0]');
  });

  it('fails the build on an unknown layout, naming the layouts there are', async () => {
    const error = await invalid('page.custom[3].layout');

    expect(error.message).toMatch(/page\.custom\[3\]\.layout: [^;]*cards/);
  });

  it('fails the build on a card element that isn’t text, an image or a link, or is two at once', async () => {
    const quote = await invalid('page.custom[4].items[0][1]');
    const both = await invalid('page.custom[5].items[0][0]');

    expect(quote.message).toMatch(/page\.custom\[4\]\.items\[0\]\[1\]: [^;]*text, an image or a link/);
    expect(both.message).toMatch(/page\.custom\[5\]\.items\[0\]\[0\]: [^;]*text, an image or a link/);
  });

  it('fails the build on a card image without alt text', async () => {
    await invalid('page.custom[6].items[0][0]');
  });

  it('fails the build on a prose section with more than one image (#101)', async () => {
    const error = await invalid('page.custom[7].items');

    expect(error.message).toMatch(/page\.custom\[7\]\.items: [^;]*at most one image/);
  });

  it('fails the build on a prose section with a link element (#101)', async () => {
    const error = await invalid('page.custom[8].items[1]');

    expect(error.message).toMatch(/page\.custom\[8\]\.items\[1\]: [^;]*text paragraph or an image/);
  });

  it('fails the build on a grid row with both a name and a link, or with neither (#100)', async () => {
    const both = await invalid('page.custom[9].items[1]');
    const neither = await invalid('page.custom[10].items[0]');

    expect(both.message).toMatch(/page\.custom\[9\]\.items\[1\]: [^;]*exactly one of name or link/);
    expect(neither.message).toMatch(/page\.custom\[10\]\.items\[0\]: [^;]*exactly one of name or link/);
  });

  it('fails the build on a Stub that still writes page.rendered-with, which a Custom section replaces (#99)', async () => {
    const error = await expectBuildError('a-project-with-an-invalid-custom-section', 'invalid-page-block', 'rendered-with');

    expect(error.message).toContain('projects/jumbled.yaml');
  });

  it('fails the build when a card links to a Project or Prototype that isn’t in the catalog, naming the Stub and the field (#99)', async () => {
    const project = await expectBuildError('a-project-custom-section-linking-a-missing-item', 'broken-ref', 'ghost');
    const prototype = await expectBuildError('a-project-custom-section-linking-a-missing-item', 'broken-ref', 'phantom');

    expect(project.message).toContain('projects/showcase.yaml: page.custom[0].items[1][2].link');
    expect(project.message).toContain('project "ghost"');
    expect(prototype.message).toContain('projects/showcase.yaml: page.custom[0].items[2][0].link');
    expect(prototype.message).toContain('prototype "phantom"');
  });

  it('fails the build when a grid row links to a Project that isn’t in the catalog, naming the Stub and the field (#100)', async () => {
    const error = await expectBuildError('a-project-custom-section-linking-a-missing-item', 'broken-ref', 'wraith');

    expect(error.message).toContain('projects/showcase.yaml: page.custom[1].items[1].link');
    expect(error.message).toContain('project "wraith"');
  });

  it('fails the build when a card image isn’t in the Project’s image folder', async () => {
    const error = await expectBuildError('a-project-custom-section-naming-a-missing-image', 'missing-image');

    expect(error.message).toContain('projects/framed.yaml: page.custom[0].items[0][1].image');
    expect(error.message).toContain('no-box.png');
    expect(error.message).toContain('projects/framed/');
  });

  it('fails the build when a private Project’s Custom section links into its own repo', async () => {
    const error = await expectBuildError('a-private-project-custom-section-linking-into-its-own-repo', 'private-repo-leak');

    expect(error.message).toContain('projects/chatty.yaml');
    expect(error.message).toContain('page.custom[0].items[0][1].link.url');
    expect(error.message).not.toContain('https://github.com/sirmeili/chatty/issues/3');
  });
});

describe('Custom section headings (#102)', () => {
  it('fails the build on a Custom section headed like a fixed section, ignoring case and space, naming the Stub and the field', async () => {
    const error = await expectBuildError('a-project-custom-section-headed-like-a-fixed-section', 'duplicate-heading');

    expect(error.message).toContain('projects/echoed.yaml: page.custom[1].heading');
    expect(error.message).toContain('Build log');
  });

  it('fails the build on two Custom sections headed alike, ignoring case and space, naming the later one', async () => {
    const error = await expectBuildError('a-project-with-two-custom-sections-headed-alike', 'duplicate-heading');

    expect(error.message).toContain('projects/twinned.yaml: page.custom[2].heading');
    expect(error.message).toContain('page.custom[0]');
  });

  it('fails the build on two Custom sections whose different headings make the same anchor, naming the later one', async () => {
    const error = await expectBuildError('a-project-with-two-custom-sections-anchored-alike', 'duplicate-heading');

    expect(error.message).toContain('projects/twinned.yaml: page.custom[2].heading');
    expect(error.message).toContain('page.custom[0]');
  });

  it('fails the build on a Custom section whose heading makes a fixed section’s anchor', async () => {
    const error = await expectBuildError('a-project-custom-section-anchored-like-a-fixed-section', 'duplicate-heading');

    expect(error.message).toContain('projects/echoed.yaml: page.custom[1].heading');
    expect(error.message).toContain('Build log');
  });
});
