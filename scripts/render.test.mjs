/**
 * Unit tests for the resume renderers and build CLI. All I/O is mocked.
 */

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, mock } from 'node:test';

import { PATHS, build, buildPdf, parseArgs } from './build.mjs';
import {
    escapeAttr, escapeHtml, escapeMarkdown, formatRole, loadResume, renderHtml, renderMarkdown, renderText,
} from './render.mjs';

const SAMPLE_YAML = `
name: Jane Doe
headline: Lead | Builder
contact:
  email: jane@example.com
  website: { url: "https://example.com", label: example.com }
  linkedin: { url: "https://linkedin.com/in/jane/", label: linkedin.com/in/jane }
  location: Remote - Nowhere, US
executive_summary:
  text: Builds <things> & "stuff".
experience:
  - company: Acme
    extended: (formerly Widgets)
    location: Somewhere
    roles:
      - { title: Lead, tenure: (Current), start: Jan 2020, end: Present }
      - { title: Dev, start: "2018", end: "2020" }
    bullets: [Did a, Did b]
skills:
  - { category: Languages, items: [Go, Python] }
certifications: [Cert One, Cert Two]
education: [Some University]
`;

const TEMPLATE = '<title>{{NAME}}</title>|{{HEADLINE}}|{{LINKEDIN_URL}}|{{CONTACT}}|{{SECTIONS}}';

describe('loadResume', () => {
    it('parses a valid document', () => {
        const resume = loadResume(SAMPLE_YAML);
        assert.equal(resume.name, 'Jane Doe');
        assert.equal(resume.experience[0].roles[1].start, '2018');
    });

    it('rejects a non-mapping document', () => {
        assert.throws(() => loadResume('- a\n- b\n'), /mapping/);
    });

    it('reports every missing required key', () => {
        assert.throws(() => loadResume('name: x\n'), /headline, contact, executive_summary, experience, skills, education/);
    });

});

describe('escapeMarkdown', () => {
    it('backslash-escapes Markdown control characters', () => {
        assert.equal(escapeMarkdown('a*b_c`d[e]f<g>h~i\\j'), 'a\\*b\\_c\\`d\\[e\\]f\\<g\\>h\\~i\\\\j');
    });

    it('leaves ordinary punctuation alone', () => {
        assert.equal(escapeMarkdown('$100M (~ok) - "x", y.'), '$100M (\\~ok) - "x", y.');
    });
});

describe('escaping', () => {
    it('escapeHtml escapes &, < and > but leaves quotes', () => {
        assert.equal(escapeHtml('a & <b> "c"'), 'a &amp; &lt;b&gt; "c"');
    });

    it('escapeAttr also escapes double quotes', () => {
        assert.equal(escapeAttr('"x" & y'), '&quot;x&quot; &amp; y');
    });
});

describe('formatRole', () => {
    it('joins start and end with a dash', () => {
        assert.equal(formatRole({ title: 't', start: 'Nov 2021', end: 'Present' }), 'Nov 2021 - Present');
    });
});

describe('renderHtml', () => {
    const html = renderHtml(loadResume(SAMPLE_YAML), TEMPLATE);

    it('fills header placeholders with escaped values', () => {
        assert.ok(html.startsWith('<title>Jane Doe</title>|Lead | Builder|https://linkedin.com/in/jane/|'));
    });

    it('renders contact links with labels and location', () => {
        assert.match(html, /<a href="mailto:jane@example.com">jane@example.com<\/a>/);
        assert.match(html, /<a href="https:\/\/example.com">example.com<\/a>/);
        assert.match(html, /<li>Remote - Nowhere, US<\/li>/);
    });

    it('renders the executive summary body escaped', () => {
        assert.match(html, /<h1>Executive Summary<\/h1>/);
        assert.match(html, /<h1>Executive Summary<\/h1>\n\s+<\/div>\n\s+<div class="sectionContent">\n\s+<p>Builds &lt;things&gt; &amp; "stuff".<\/p>/);
    });

    it('renders company, extended qualifier, roles with optional tenure, and bullets', () => {
        assert.match(html, /<span class="companyName">Acme<\/span>\n\s+<span class="extended">\(formerly Widgets\)<\/span> - <span class="companyLocation">Somewhere<\/span>/);
        assert.match(html, /<span class="duration">\(Current\) Jan 2020 - Present<\/span>/);
        assert.match(html, /<span class="duration">2018 - 2020<\/span>/);
        assert.match(html, /<li>Did a<\/li>\n\s+<li>Did b<\/li>/);
    });

    it('renders skills and education sections', () => {
        assert.match(html, /<h3 class="skillHeader">Languages<\/h3>\n\s+<ul class="keySkills">\n\s+<li>Go<\/li>/);
        assert.match(html, /<h1>Education<\/h1>[\s\S]*<p>Some University<\/p>/);
    });

    it('renders certifications between skills and education', () => {
        assert.match(html, /<h1>Skills<\/h1>[\s\S]*<h1>Certifications<\/h1>[\s\S]*<p>Cert One<\/p>\n\s+<p>Cert Two<\/p>[\s\S]*<h1>Education<\/h1>/);
    });

    it('omits the certifications section when there are none', () => {
        const resume = { ...loadResume(SAMPLE_YAML), certifications: [] };
        assert.doesNotMatch(renderHtml(resume, TEMPLATE), /Certifications/);
        assert.doesNotMatch(renderText(resume), /CERTIFICATIONS/);
    });

    it('throws on an unknown placeholder', () => {
        assert.throws(() => renderHtml(loadResume(SAMPLE_YAML), '{{BOGUS}}'), /Unknown template placeholder: \{\{BOGUS\}\}/);
    });
});

describe('renderText', () => {
    const text = renderText(loadResume(SAMPLE_YAML));

    it('renders the full plain-text layout', () => {
        assert.equal(text, [
            'JANE DOE',
            'Lead | Builder',
            '',
            'Email: jane@example.com',
            'Website: https://example.com',
            'LinkedIn: https://linkedin.com/in/jane/',
            'Location: Remote - Nowhere, US',
            '',
            '',
            'EXECUTIVE SUMMARY',
            '',
            'Builds <things> & "stuff".',
            '',
            '',
            'PROFESSIONAL EXPERIENCE',
            '',
            'Acme (formerly Widgets) - Somewhere',
            'Lead | Jan 2020 - Present',
            'Dev | 2018 - 2020',
            '',
            '- Did a',
            '- Did b',
            '',
            '',
            'SKILLS',
            '',
            'Languages: Go, Python',
            '',
            '',
            'CERTIFICATIONS',
            '',
            'Cert One',
            'Cert Two',
            '',
            '',
            'EDUCATION',
            '',
            'Some University',
            '',
        ].join('\n'));
    });
});

describe('renderMarkdown', () => {
    const markdown = renderMarkdown(loadResume(SAMPLE_YAML));

    it('renders the full Markdown CV layout', () => {
        assert.equal(markdown, [
            '# Jane Doe',
            '',
            '**Lead | Builder**',
            '',
            '**Location:** Remote - Nowhere, US  ',
            '**Email:** jane@example.com  ',
            '**Website:** [example.com](https://example.com)  ',
            '**LinkedIn:** [linkedin.com/in/jane](https://linkedin.com/in/jane/)',
            '',
            '## Executive Summary',
            '',
            'Builds \\<things\\> & "stuff".',
            '',
            '## Professional Experience',
            '',
            '### Acme (formerly Widgets) - Somewhere',
            '',
            '**Lead**',
            'Jan 2020 - Present',
            '',
            '**Dev**',
            '2018 - 2020',
            '',
            '- Did a',
            '- Did b',
            '',
            '## Skills',
            '',
            '- **Languages:** Go, Python',
            '',
            '## Certifications',
            '',
            '- Cert One',
            '- Cert Two',
            '',
            '## Education',
            '',
            '- Some University',
            '',
        ].join('\n'));
    });

    it('omits the certifications section when there are none', () => {
        const resume = { ...loadResume(SAMPLE_YAML), certifications: [] };
        assert.doesNotMatch(renderMarkdown(resume), /Certifications/);
    });
});

/**
 * Builds a mocked dependency set backed by an in-memory file map.
 *
 * @returns {{deps: import('./build.mjs').BuildDeps, files: Map<string, string>}}
 */
function mockDeps() {
    const files = new Map([
        [PATHS.data, SAMPLE_YAML],
        [PATHS.template, TEMPLATE],
    ]);
    const deps = {
        readFile: mock.fn((path) => {
            if (!files.has(path)) {
                throw new Error(`ENOENT: ${path}`);
            }
            return files.get(path);
        }),
        writeFile: mock.fn((path, data) => files.set(path, data)),
        execFile: mock.fn(),
    };
    return { deps, files };
}

describe('build', () => {
    it('html target writes only index.html', () => {
        const { deps, files } = mockDeps();
        assert.deepEqual(build('html', deps), [PATHS.html]);
        assert.ok(files.get(PATHS.html).includes('Jane Doe'));
        assert.equal(deps.execFile.mock.callCount(), 0);
    });

    it('txt target writes only the text resume', () => {
        const { deps, files } = mockDeps();
        assert.deepEqual(build('txt', deps), [PATHS.txt]);
        assert.ok(files.get(PATHS.txt).startsWith('JANE DOE\n'));
    });

    it('pdf target invokes typst compile without reading YAML', () => {
        const { deps } = mockDeps();
        assert.deepEqual(build('pdf', deps), [PATHS.pdf]);
        assert.equal(deps.readFile.mock.callCount(), 0);
        const [file, args] = deps.execFile.mock.calls[0].arguments;
        assert.equal(file, 'typst');
        assert.deepEqual(args.slice(0, 2), ['compile', '--root']);
        assert.deepEqual(args.slice(3, 5), ['--font-path', PATHS.fonts]);
        assert.deepEqual(args.slice(-2), [PATHS.typst, PATHS.pdf]);
    });

    it('md target writes only the Markdown CV to assets by default', () => {
        const { deps, files } = mockDeps();
        assert.deepEqual(build('md', deps), [PATHS.md]);
        assert.ok(files.get(PATHS.md).startsWith('# Jane Doe\n'));
        assert.equal(deps.execFile.mock.callCount(), 0);
    });

    it('md target honors an mdPath override', () => {
        const { deps, files } = mockDeps();
        const out = '/elsewhere/cv.md';
        assert.deepEqual(build('md', deps, { mdPath: out }), [out]);
        assert.ok(files.get(out).startsWith('# Jane Doe\n'));
        assert.equal(files.has(PATHS.md), false);
    });

    it('all target writes every output', () => {
        const { deps } = mockDeps();
        assert.deepEqual(build('all', deps), [PATHS.html, PATHS.txt, PATHS.md, PATHS.pdf]);
    });

    it('rejects an unknown target', () => {
        const { deps } = mockDeps();
        assert.throws(() => build('docx', deps), /Unknown target "docx"/);
    });
});

describe('parseArgs', () => {
    const cwd = resolve('/work/resume');

    it('defaults to the all target with no options', () => {
        assert.deepEqual(parseArgs([], cwd), { target: 'all', options: {} });
    });

    it('resolves --md-out against the working directory', () => {
        assert.deepEqual(parseArgs(['md', '--md-out', '../career-ops/cv.md'], cwd), {
            target: 'md',
            options: { mdPath: resolve(cwd, '../career-ops/cv.md') },
        });
    });

    it('rejects --md-out without a path', () => {
        assert.throws(() => parseArgs(['md', '--md-out'], cwd), /--md-out requires a path/);
        assert.throws(() => parseArgs(['--md-out', '--x'], cwd), /--md-out requires a path/);
    });

    it('rejects unknown flags and extra positionals', () => {
        assert.throws(() => parseArgs(['--bogus'], cwd), /Unknown flag "--bogus"/);
        assert.throws(() => parseArgs(['md', 'txt'], cwd), /Expected one target, got: md txt/);
    });
});

describe('buildPdf', () => {
    it('wraps typst failures with context', () => {
        const { deps } = mockDeps();
        deps.execFile = mock.fn(() => {
            throw new Error('spawn typst ENOENT');
        });
        assert.throws(() => buildPdf(deps), /typst compile failed: spawn typst ENOENT/);
    });
});
