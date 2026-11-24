/**
 * Pure renderers that turn the resume data model (resume.yaml) into the
 * HTML page, the plain-text resume and the Markdown CV. The PDF is rendered by
 * Typst directly from the YAML (see typst/resume.typ), so it has no renderer here.
 *
 * @module render
 */

import { load } from 'js-yaml';

/**
 * @typedef {object} Role
 * @property {string} title   Job title.
 * @property {string} start   Start date as displayed, e.g. "Nov 2021" or "2019".
 * @property {string} end     End date as displayed, e.g. "Present".
 * @property {string} [tenure] Optional HTML-only tenure label, e.g. "(Current)".
 */

/**
 * @typedef {object} Experience
 * @property {string} company    Company name.
 * @property {string} [extended] Optional qualifier, e.g. "(formerly Dimension Data)".
 * @property {string} location   Work location.
 * @property {Role[]} roles      Roles held at the company, most recent first.
 * @property {string[]} bullets  Achievement bullets.
 */

/**
 * @typedef {object} Link
 * @property {string} url   Absolute URL.
 * @property {string} label Display text.
 */

/**
 * @typedef {object} Resume
 * @property {string} name
 * @property {string} headline Professional title shown under the name.
 * @property {{email: string, website: Link, linkedin: Link, location: string}} contact
 * @property {{text: string}} executive_summary
 * @property {Experience[]} experience
 * @property {{category: string, items: string[]}[]} skills
 * @property {string[]} [certifications] Optional; the section is omitted when empty.
 * @property {string[]} education
 */

const REQUIRED_KEYS = ['name', 'headline', 'contact', 'executive_summary', 'experience', 'skills', 'education'];

/**
 * Parses and validates resume YAML text.
 *
 * @param {string} yamlText Raw contents of resume.yaml.
 * @returns {Resume} The parsed resume.
 * @throws {Error} If the document is not a mapping or a required key is missing.
 */
export function loadResume(yamlText) {
    const data = load(yamlText);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('resume.yaml must contain a mapping at the top level');
    }
    const missing = REQUIRED_KEYS.filter((key) => !(key in data));
    if (missing.length > 0) {
        throw new Error(`resume.yaml is missing required keys: ${missing.join(', ')}`);
    }
    return /** @type {Resume} */ (data);
}

/**
 * Escapes Markdown control characters so text renders literally.
 *
 * @param {string} text Plain text.
 * @returns {string} Markdown-escaped text.
 */
export function escapeMarkdown(text) {
    return String(text).replace(/[\\`*_~[\]<>]/g, '\\$&');
}

/**
 * Escapes text for safe inclusion in HTML element content.
 *
 * @param {string} text Plain text.
 * @returns {string} HTML-escaped text.
 */
export function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Escapes text for safe inclusion in a double-quoted HTML attribute value.
 *
 * @param {string} text Plain text.
 * @returns {string} Attribute-escaped text.
 */
export function escapeAttr(text) {
    return escapeHtml(text).replace(/"/g, '&quot;');
}

/**
 * Formats a role's date range, e.g. "Nov 2021 - Present".
 *
 * @param {Role} role The role.
 * @returns {string} The date range.
 */
export function formatRole(role) {
    return `${role.start} - ${role.end}`;
}

const INDENT = (level) => '    '.repeat(level);

/**
 * Wraps body lines in the standard section markup used by index.html.
 *
 * @param {string} title Section title.
 * @param {string[]} contentBlocks Pre-rendered sectionContent blocks.
 * @returns {string} Section HTML.
 */
function renderSection(title, contentBlocks) {
    return [
        `${INDENT(3)}<section>`,
        `${INDENT(4)}<div class="sectionTitle">`,
        `${INDENT(5)}<h1>${escapeHtml(title)}</h1>`,
        `${INDENT(4)}</div>`,
        ...contentBlocks,
        `${INDENT(4)}<div class="clear"></div>`,
        `${INDENT(3)}</section>`,
    ].join('\n');
}

/**
 * Wraps lines in a sectionContent/article pair.
 *
 * @param {string[]} lines Article body lines, already indented at level 6.
 * @returns {string} sectionContent HTML.
 */
function renderContentBlock(lines) {
    return [
        `${INDENT(4)}<div class="sectionContent">`,
        `${INDENT(5)}<article>`,
        ...lines,
        `${INDENT(5)}</article>`,
        `${INDENT(4)}</div>`,
    ].join('\n');
}

/**
 * Renders a list of plain entries as paragraphs inside a sectionContent block.
 *
 * @param {string[]} entries Plain-text entries.
 * @returns {string} sectionContent HTML.
 */
function renderParagraphs(entries) {
    return renderContentBlock(entries.map((entry) => `${INDENT(6)}<p>${escapeHtml(entry)}</p>`));
}

/**
 * Renders one employer entry.
 *
 * @param {Experience} job The employer entry.
 * @returns {string} sectionContent HTML.
 */
function renderExperience(job) {
    const extended = job.extended ? `\n${INDENT(7)}<span class="extended">${escapeHtml(job.extended)}</span>` : '';
    const lines = [
        `${INDENT(6)}<h1>`,
        `${INDENT(7)}<span class="companyName">${escapeHtml(job.company)}</span>${extended} - <span class="companyLocation">${escapeHtml(job.location)}</span>`,
        `${INDENT(6)}</h1>`,
    ];
    for (const role of job.roles) {
        const tenure = role.tenure ? `${escapeHtml(role.tenure)} ` : '';
        lines.push(
            `${INDENT(6)}<h2>`,
            `${INDENT(7)}<span class="title">${escapeHtml(role.title)}</span>`,
            `${INDENT(7)}<span class="duration">${tenure}${escapeHtml(formatRole(role))}</span>`,
            `${INDENT(6)}</h2>`,
        );
    }
    lines.push(`${INDENT(6)}<ul class="subItems">`);
    for (const bullet of job.bullets) {
        lines.push(`${INDENT(7)}<li>${escapeHtml(bullet)}</li>`);
    }
    lines.push(`${INDENT(6)}</ul>`);
    return renderContentBlock(lines);
}

/**
 * Renders the skills section body.
 *
 * @param {Resume['skills']} skills Skill groups.
 * @returns {string} sectionContent HTML.
 */
function renderSkills(skills) {
    const lines = [];
    for (const group of skills) {
        lines.push(`${INDENT(6)}<h3 class="skillHeader">${escapeHtml(group.category)}</h3>`);
        lines.push(`${INDENT(6)}<ul class="keySkills">`);
        for (const item of group.items) {
            lines.push(`${INDENT(7)}<li>${escapeHtml(item)}</li>`);
        }
        lines.push(`${INDENT(6)}</ul>`);
    }
    return renderContentBlock(lines);
}

/**
 * Renders the Executive Summary section. It nests article/sectionTitle differently from the other
 * sections, matching the existing stylesheet.
 *
 * @param {Resume['executive_summary']} summary Summary body.
 * @returns {string} Section HTML.
 */
function renderSummary(summary) {
    return [
        `${INDENT(3)}<section>`,
        `${INDENT(4)}<article>`,
        `${INDENT(5)}<div class="sectionTitle">`,
        `${INDENT(6)}<h1>Executive Summary</h1>`,
        `${INDENT(5)}</div>`,
        `${INDENT(5)}<div class="sectionContent">`,
        `${INDENT(6)}<p>${escapeHtml(summary.text)}</p>`,
        `${INDENT(5)}</div>`,
        `${INDENT(4)}</article>`,
        `${INDENT(4)}<div class="clear"></div>`,
        `${INDENT(3)}</section>`,
    ].join('\n');
}

/**
 * Renders the full index.html page by filling the template placeholders.
 *
 * @param {Resume} resume Resume data.
 * @param {string} template Contents of templates/index.html.tmpl.
 * @returns {string} The rendered HTML page.
 */
export function renderHtml(resume, template) {
    const { contact } = resume;
    const contactLines = [
        `<li>e: <a href="mailto:${escapeAttr(contact.email)}">${escapeHtml(contact.email)}</a></li>`,
        `<li>w: <a href="${escapeAttr(contact.website.url)}">${escapeHtml(contact.website.label)}</a></li>`,
        `<li>in: <a href="${escapeAttr(contact.linkedin.url)}">${escapeHtml(contact.linkedin.label)}</a></li>`,
        `<li>${escapeHtml(contact.location)}</li>`,
    ].map((line) => `${INDENT(5)}${line}`);

    const sections = [
        renderSummary(resume.executive_summary),
        renderSection('Professional Experience', resume.experience.map(renderExperience)),
        renderSection('Skills', [renderSkills(resume.skills)]),
        ...(resume.certifications?.length
            ? [renderSection('Certifications', [renderParagraphs(resume.certifications)])]
            : []),
        renderSection('Education', [
            renderParagraphs(resume.education),
        ]),
    ];

    const replacements = {
        NAME: escapeAttr(resume.name),
        HEADLINE: escapeHtml(resume.headline),
        LINKEDIN_URL: escapeAttr(contact.linkedin.url),
        CONTACT: contactLines.join('\n'),
        SECTIONS: sections.join('\n'),
    };
    return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => {
        if (!(key in replacements)) {
            throw new Error(`Unknown template placeholder: ${match}`);
        }
        return replacements[key];
    });
}

/**
 * Renders the plain-text resume used for ATS and copy/paste uploads.
 *
 * @param {Resume} resume Resume data.
 * @returns {string} The plain-text resume, ending with a newline.
 */
export function renderText(resume) {
    const { contact } = resume;
    const lines = [
        resume.name.toUpperCase(),
        resume.headline,
        '',
        `Email: ${contact.email}`,
        `Website: ${contact.website.url}`,
        `LinkedIn: ${contact.linkedin.url}`,
        `Location: ${contact.location}`,
        '',
        '',
        'EXECUTIVE SUMMARY',
        '',
        resume.executive_summary.text,
        '',
        '',
        'PROFESSIONAL EXPERIENCE',
        '',
    ];
    for (const job of resume.experience) {
        const company = job.extended ? `${job.company} ${job.extended}` : job.company;
        lines.push(`${company} - ${job.location}`);
        for (const role of job.roles) {
            lines.push(`${role.title} | ${formatRole(role)}`);
        }
        lines.push('');
        for (const bullet of job.bullets) {
            lines.push(`- ${bullet}`);
        }
        lines.push('');
    }
    lines.push('', 'SKILLS', '');
    for (const group of resume.skills) {
        lines.push(`${group.category}: ${group.items.join(', ')}`);
    }
    if (resume.certifications?.length) {
        lines.push('', '', 'CERTIFICATIONS', '', ...resume.certifications);
    }
    lines.push('', '', 'EDUCATION', '', ...resume.education, '');
    return lines.join('\n');
}

/**
 * Renders the Markdown CV consumed by career-ops as cv.md. The experience
 * layout follows career-ops' parser contract: a "## Professional Experience"
 * section whose entries are "### Company - Location", then per role a bold
 * title line followed by a dates line, then the bullets.
 *
 * @param {Resume} resume Resume data.
 * @returns {string} The Markdown CV, ending with a newline.
 */
export function renderMarkdown(resume) {
    const { contact } = resume;
    const md = escapeMarkdown;
    const lines = [
        `# ${md(resume.name)}`,
        '',
        `**${md(resume.headline)}**`,
        '',
        `**Location:** ${md(contact.location)}  `,
        `**Email:** ${md(contact.email)}  `,
        `**Website:** [${md(contact.website.label)}](${contact.website.url})  `,
        `**LinkedIn:** [${md(contact.linkedin.label)}](${contact.linkedin.url})`,
        '',
        '## Executive Summary',
        '',
        md(resume.executive_summary.text),
        '',
        '## Professional Experience',
        '',
    ];
    for (const job of resume.experience) {
        const company = job.extended ? `${job.company} ${job.extended}` : job.company;
        lines.push(`### ${md(company)} - ${md(job.location)}`, '');
        for (const role of job.roles) {
            lines.push(`**${md(role.title)}**`, md(formatRole(role)), '');
        }
        for (const bullet of job.bullets) {
            lines.push(`- ${md(bullet)}`);
        }
        lines.push('');
    }
    lines.push('## Skills', '');
    for (const group of resume.skills) {
        lines.push(`- **${md(group.category)}:** ${group.items.map(md).join(', ')}`);
    }
    if (resume.certifications?.length) {
        lines.push('', '## Certifications', '', ...resume.certifications.map((entry) => `- ${md(entry)}`));
    }
    lines.push('', '## Education', '', ...resume.education.map((entry) => `- ${md(entry)}`), '');
    return lines.join('\n');
}
