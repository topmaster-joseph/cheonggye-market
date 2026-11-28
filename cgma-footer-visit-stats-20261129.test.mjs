import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Production audit 2026-11-29: /cgma/ footer had no visit statistics; the
// shared EKODI footer summary and beacon were never loaded on CGMA pages.
test('CGMA common shell mounts the shared footer visit summary on public pages only', async () => {
  const shell = await readFile(new URL('./site-shell.js', import.meta.url), 'utf8');
  assert.match(shell, /function mountEkodiFooterVisitSummary\(\)/);
  assert.match(shell, /https:\/\/ekodi\.kr\/shell\/native-visit-beacon\.js/);
  assert.match(shell, /https:\/\/ekodi\.kr\/shell\/user-ui-footer\.js/);
  assert.match(shell, /html\.dataset\.ekodiShellSurface = 'public'/);
  assert.match(shell, /\(\?:admin\|member\|member-admin\|client\|my\)/, 'private pages excluded');
  assert.match(shell, /script\[src\*="\/shell\/user-ui-footer\.js"\]/, 'no duplicate scripts');
  assert.match(shell, /\.ekodi-footer-traffic\{grid-column:1\/-1\}/);
});
