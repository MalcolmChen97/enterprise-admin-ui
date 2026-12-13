// The icon guidance: SKILL.md routes to references/icons.md, and the skill, icons.md and DESIGN.template agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../tools/build-adapters.mjs';

const SKILL_DIR = 'skills/enterprise-admin-ui';
const read = (path) => readFileSync(join(ROOT, SKILL_DIR, path), 'utf8').replace(/\r\n?/g, '\n');

// The text of a `## ` section, up to the next `## ` heading.
const section = (text, heading) => {
  const start = text.indexOf(`\n${heading}\n`);
  assert.ok(start >= 0, `missing section ${heading}`);
  const next = text.indexOf('\n## ', start + heading.length + 2);
  return text.slice(start, next < 0 ? undefined : next);
};

const ICONS_HEADINGS = [
  "## Find the project's icon set",
  '## Which controls carry an icon',
  '## Action and icon map',
  '## Size, colour and placement',
  '## Icons in empty, error and not-found states',
  '## Icon fonts',
  '## A single HTML file',
  '## What not to do',
];
const MAP_HEADER = '| Action | lucide | Ant Design | MUI | Element Plus | Font Awesome | Material Symbols |';
const MAP_ACTIONS = [
  'Create', 'Edit', 'View', 'Delete', 'Export', 'Import', 'Download', 'Upload', 'Print', 'Filter', 'Refresh', 'Search',
  'More actions', 'Close', 'Previous', 'Next', 'Copy', 'Settings', 'Error', 'No results', 'Not found', 'No permission', 'Success',
];
const DEPRECATED_LUCIDE = ['alert-circle', 'check-circle', 'more-horizontal', 'more-vertical', 'x-circle', 'edit-2', 'edit-3', 'help-circle'];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('SKILL.md routes icon work to references/icons.md', () => {
  const skill = read('SKILL.md');
  assert.match(skill, /^\| `references\/icons\.md` \|/m, 'references table row');
  const row = skill.match(/^\| Icons \| The project's icon set.*$/m);
  assert.ok(row, 'Foundations Icons row starts with "The project\'s icon set"');
  assert.ok(row[0].includes('`references/icons.md`'), 'Foundations row points to references/icons.md');
  assert.ok(!skill.includes('One icon set (lucide with shadcn), 16px'), 'old Foundations row is gone');
});

test('SKILL.md: workflow step 1 and Every screen ships with cover icons', () => {
  const skill = read('SKILL.md');
  const step1 = skill.match(/^1\. \*\*Read `DESIGN\.md`\*\*.*$/m);
  assert.ok(step1, 'workflow step 1');
  assert.ok(step1[0].includes('icon set'), 'workflow step 1 mentions the icon set');
  const ships = section(skill, '## Every screen ships with');
  const bullet = ships.match(/^- \*\*Icons:\*\*.*$/m);
  assert.ok(bullet, 'Every screen ships with has an Icons bullet');
  assert.ok(bullet[0].includes('other screens'), 'Icons bullet states the scope rule');
  assert.ok(bullet[0].includes('references/icons.md'), 'Icons bullet points to references/icons.md');
  assert.match(skill, /^ {2}- \[ \] Actions use the project's icon set/m, 'manual checklist item');
});

test('icons.md has the sections the skill points to', () => {
  const icons = read('references/icons.md');
  // Every reference opens with "## Contents"; the sections follow it.
  assert.deepEqual(icons.match(/^## .*$/gm), ['## Contents', ...ICONS_HEADINGS]);
});

test('icons.md: the map covers the common actions in every library', () => {
  const icons = read('references/icons.md');
  const map = section(icons, '## Action and icon map');
  assert.ok(map.split('\n').includes(MAP_HEADER), 'map header');
  for (const action of MAP_ACTIONS) assert.match(map, new RegExp(`^\\| ${escape(action)} \\|`, 'm'), `map row ${action}`);
  const cells = map.split('\n').filter((l) => l.startsWith('|')).flatMap((l) => l.split('|').map((c) => c.trim()));
  for (const name of DEPRECATED_LUCIDE) {
    assert.ok(!cells.some((c) => new RegExp(`(^|[\`\\s])${escape(name)}($|[\`\\s,])`).test(c)), `deprecated lucide name ${name}`);
  }
});

test('icons.md: icon fonts are hidden from screen readers', () => {
  const fonts = section(read('references/icons.md'), '## Icon fonts');
  for (const s of ['aria-hidden="true"', 'fa-solid', 'material-symbols-outlined']) assert.ok(fonts.includes(s), s);
});

test('the scope rule is stated in SKILL.md, icons.md and DESIGN.template', () => {
  for (const path of ['SKILL.md', 'references/icons.md', 'assets/DESIGN.template.md']) {
    assert.ok(read(path).includes('other screens'), `${path} says "other screens"`);
  }
  assert.ok(read('references/icons.md').includes('whole-app'), 'icons.md says "whole-app"');
});

test('DESIGN.template.md records the icon set', () => {
  const template = read('assets/DESIGN.template.md');
  const icons = section(template, '## Icons');
  assert.match(icons, /^\| Icon set \|/m, 'Icon set row');
  assert.match(icons, /^\| Action \| Icon \|/m, 'action table header');
  assert.ok(!section(template, '## Components').includes('(lucide)'), 'Components no longer hard-codes lucide');
});

test('feedback-states: states carry the right icon', () => {
  const states = read('references/feedback-states.md');
  assert.ok(!states.includes('No illustration larger than 64px'), 'the 64px line is gone');
  assert.ok(states.includes('32–40px'), 'illustration size');
  const props = states.match(/type EmptyStateProps[\s\S]*?\n\n/);
  assert.ok(props, 'EmptyStateProps type');
  assert.ok(props[0].includes('icon: ComponentType'), 'EmptyStateProps takes an icon');
  assert.ok(states.includes('danger tone'), 'errors keep the danger tone');
});

test('tables: visible row actions and the row menu', () => {
  const tables = read('references/tables.md');
  assert.ok(tables.includes('Edit (pencil)'), 'unambiguous visible row icons');
  assert.match(tables, /Delete[^.\n]*menu/, 'Delete stays in the menu');
  assert.ok(tables.includes('icons.md'), 'links icons.md');
});

test('component-libraries: each library keeps its icon package', () => {
  const libs = read('references/component-libraries.md');
  for (const pkg of ['@ant-design/icons', '@mui/icons-material', '@element-plus/icons-vue']) assert.ok(libs.includes(pkg), pkg);
});

test('anti-patterns: icon-soup is a tell and is indexed', () => {
  const anti = read('references/anti-patterns.md');
  assert.match(anti, /^### icon-soup$/m, 'entry heading');
  const index = anti.split('\n').find((l) => l.includes('[emoji-icon](#emoji-icon)'));
  assert.ok(index && index.includes('[icon-soup](#icon-soup)'), 'indexed next to emoji-icon');
  const entry = anti.slice(anti.indexOf('### icon-soup'), anti.indexOf('\n### ', anti.indexOf('### icon-soup') + 1));
  assert.ok(entry.includes('icons.md'), 'entry links icons.md');
});

test('navigation and filters point to icons.md', () => {
  for (const path of ['references/navigation-layout.md', 'references/filters-search.md']) {
    assert.ok(read(path).includes('icons.md'), `${path} links icons.md`);
  }
});
