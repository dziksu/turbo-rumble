import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// pad.css hides the language switch and restyles the admin button under [data-mode='race'],
// and every page loads it. The chosen game mode therefore needs an attribute of its own.
test('data-mode belongs to the phone controller, other pages use data-game-mode', () => {
  assert.match(read('client/pad.css'), /\[data-mode='race'\]/);
  for (const path of ['client/pages/home.ts', 'client/pages/host.ts', 'client/ui.css'])
    assert.doesNotMatch(read(path), /data-mode=|dataset\.mode\b/, path);
});
