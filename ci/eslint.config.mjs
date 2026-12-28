// Folio's page scripts share one global scope, so each file is checked knowing the names that all the others declare.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'espree';
import globals from 'globals';
const page = [...readFileSync('web/index.html', 'utf8').matchAll(/src="\/workspace\/([\w-]+\.js)"/g)].map(m => ['pwa', 'web'].map(d => `${d}/${m[1]}`).find(f => existsSync(f)));
const workers = ['pwa/sw-template.js', 'web/office-worker.js', 'web/heic-worker.js'], modules = ['web/office-guard.js', 'web/keep-text.js', 'web/photo/*.js'];
const known = [...page, ...workers, ...modules, 'web/bridge.js'];
for (const f of ['pwa', 'web'].flatMap(d => readdirSync(d).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`))) if (!known.includes(f)) throw Error(`${f} is not loaded by web/index.html. Say in ci/eslint.config.mjs where it runs.`);
const names = {};
for (const file of page) for (const n of parse(readFileSync(file, 'utf8'), { ecmaVersion: 'latest' }).body) {
  const own = n.type === 'VariableDeclaration' ? n.declarations.flatMap(d => found(d.id)) : n.id ? [n.id.name] : [];
  for (const name of own) { if (names[name] && names[name] !== file) throw Error(`"${name}" is declared in ${names[name]} and in ${file}: the second script would not start or would replace it`); names[name] = file; }
}
function found(id) {
  if (id?.type === 'Identifier') return [id.name];
  if (id?.type === 'ObjectPattern') return id.properties.flatMap(p => found(p.value ?? p.argument));
  if (id?.type === 'ArrayPattern') return id.elements.flatMap(found);
  return id?.type === 'AssignmentPattern' ? found(id.left) : id?.type === 'RestElement' ? found(id.argument) : [];
}
const rules = Object.fromEntries(['no-undef', 'no-dupe-keys', 'no-dupe-args', 'no-dupe-else-if', 'no-duplicate-case', 'no-unreachable', 'no-unsafe-finally', 'no-unsafe-negation', 'no-self-assign',
  'no-const-assign', 'no-class-assign', 'no-func-assign', 'no-import-assign', 'no-invalid-regexp', 'no-obj-calls', 'no-this-before-super', 'no-implied-eval', 'no-eval', 'no-new-func', 'no-script-url',
  'no-compare-neg-zero', 'no-loss-of-precision', 'use-isnan', 'valid-typeof', 'getter-return'].map(r => [r, 'error']));
rules['no-redeclare'] = ['error', { builtinGlobals: false }];
const on = (files, sourceType, ...known) => ({ files, languageOptions: { sourceType, ecmaVersion: 'latest', globals: Object.assign({}, ...known) }, rules });
export default [
  on(page, 'script', globals.browser, Object.fromEntries(Object.keys(names).map(n => [n, 'writable']))),
  on(['web/bridge.js'], 'script', globals.browser),
  on(workers, 'script', globals.serviceworker, globals.worker, { __CATALOG__: 'readonly' }),
  on(modules, 'module', globals.browser, globals.worker),
];
