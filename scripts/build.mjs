/**
 * Resume build CLI. Renders resume.yaml into:
 *   - index.html                         (via templates/index.html.tmpl)
 *   - assets/aram-mirzadeh-resume.txt
 *   - assets/aram-mirzadeh-resume.md     (Markdown CV; career-ops cv.md format)
 *   - assets/aram-mirzadeh-resume.pdf    (via `typst compile typst/resume.typ`)
 *
 * Usage: node scripts/build.mjs [all|html|txt|md|pdf] [--md-out <path>]
 *
 * --md-out writes the Markdown CV to <path> (resolved from the current
 * directory) instead of assets/, e.g. `--md-out ../career-ops/cv.md`.
 *
 * @module build
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loadResume, renderHtml, renderMarkdown, renderText } from './render.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Absolute paths of every build input and output. */
export const PATHS = {
    data: resolve(ROOT, 'resume.yaml'),
    template: resolve(ROOT, 'templates', 'index.html.tmpl'),
    typst: resolve(ROOT, 'typst', 'resume.typ'),
    fonts: resolve(ROOT, 'fonts'),
    html: resolve(ROOT, 'index.html'),
    txt: resolve(ROOT, 'assets', 'aram-mirzadeh-resume.txt'),
    md: resolve(ROOT, 'assets', 'aram-mirzadeh-resume.md'),
    pdf: resolve(ROOT, 'assets', 'aram-mirzadeh-resume.pdf'),
};

export const TARGETS = ['all', 'html', 'txt', 'md', 'pdf'];

/**
 * @typedef {object} BuildDeps
 * @property {(path: string, encoding: 'utf8') => string} readFile
 * @property {(path: string, data: string) => void} writeFile
 * @property {(file: string, args: string[], options: object) => unknown} execFile
 */

/** @type {BuildDeps} */
const defaultDeps = {
    readFile: readFileSync,
    writeFile: writeFileSync,
    execFile: execFileSync,
};

/**
 * Compiles the Typst template to PDF. Typst reads resume.yaml itself; the
 * project root is passed as --root so the template can reach /resume.yaml,
 * and the bundled fonts directory is passed as --font-path.
 *
 * @param {BuildDeps} deps Injected I/O functions.
 * @returns {void}
 * @throws {Error} If the typst CLI is missing or compilation fails.
 */
export function buildPdf(deps = defaultDeps) {
    try {
        deps.execFile('typst', ['compile', '--root', ROOT, '--font-path', PATHS.fonts, PATHS.typst, PATHS.pdf], { stdio: 'inherit' });
    } catch (error) {
        throw new Error(`typst compile failed: ${error.message}`, { cause: error });
    }
}

/**
 * Builds the requested target(s).
 *
 * @param {string} target One of TARGETS.
 * @param {BuildDeps} deps Injected I/O functions.
 * @param {{mdPath?: string}} [options] `mdPath` overrides where the Markdown CV is written.
 * @returns {string[]} Paths of the files written.
 * @throws {Error} On an unknown target or any build failure.
 */
export function build(target, deps = defaultDeps, options = {}) {
    if (!TARGETS.includes(target)) {
        throw new Error(`Unknown target "${target}". Expected one of: ${TARGETS.join(', ')}`);
    }
    const written = [];
    const wants = (name) => target === 'all' || target === name;

    if (wants('html') || wants('txt') || wants('md')) {
        const resume = loadResume(deps.readFile(PATHS.data, 'utf8'));
        if (wants('html')) {
            deps.writeFile(PATHS.html, renderHtml(resume, deps.readFile(PATHS.template, 'utf8')));
            written.push(PATHS.html);
        }
        if (wants('txt')) {
            deps.writeFile(PATHS.txt, renderText(resume));
            written.push(PATHS.txt);
        }
        if (wants('md')) {
            const mdPath = options.mdPath ?? PATHS.md;
            deps.writeFile(mdPath, renderMarkdown(resume));
            written.push(mdPath);
        }
    }
    if (wants('pdf')) {
        buildPdf(deps);
        written.push(PATHS.pdf);
    }
    return written;
}

/**
 * Parses CLI arguments into a target and build options.
 *
 * @param {string[]} args Arguments after the script name.
 * @param {string} cwd Directory that relative --md-out paths resolve from.
 * @returns {{target: string, options: {mdPath?: string}}} The parsed arguments.
 * @throws {Error} On an unknown flag, a missing --md-out value, or extra positionals.
 */
export function parseArgs(args, cwd) {
    const positionals = [];
    const options = {};
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--md-out') {
            const value = args[++i];
            if (value === undefined || value.startsWith('--')) {
                throw new Error('--md-out requires a path');
            }
            options.mdPath = resolve(cwd, value);
        } else if (arg.startsWith('--')) {
            throw new Error(`Unknown flag "${arg}"`);
        } else {
            positionals.push(arg);
        }
    }
    if (positionals.length > 1) {
        throw new Error(`Expected one target, got: ${positionals.join(' ')}`);
    }
    return { target: positionals[0] ?? 'all', options };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        const { target, options } = parseArgs(process.argv.slice(2), process.cwd());
        for (const path of build(target, defaultDeps, options)) {
            console.log(`wrote ${path}`);
        }
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
