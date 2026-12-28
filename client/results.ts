import type { Result } from '../shared/types.ts';
import { count, t } from './i18n.ts';

/** Use the server's places; score ties may have been resolved by race progress. */
export function resultsPodium(results: readonly Result[]) {
  const board = document.createElement('div');
  board.className = 'results-board';
  const podium = document.createElement('ol');
  podium.className = 'podium';
  podium.setAttribute('aria-label', t('Podium'));
  const remaining = document.createElement('ol');
  remaining.className = 'result-list';
  remaining.start = 4;
  remaining.setAttribute('aria-label', t('Pozostałe miejsca'));
  for (const result of [...results].sort((a, b) => a.place - b.place)) {
    const row = document.createElement('li');
    const top = result.place <= 3;
    row.className = top ? 'podium-place' : 'result-row';
    row.dataset.place = String(result.place);
    row.value = result.place;
    row.style.setProperty('--car-color', result.color);
    const place = document.createElement('b');
    place.className = 'result-place';
    place.textContent = String(result.place);
    const name = document.createElement('span');
    name.className = 'result-name';
    name.textContent = result.name;
    const score = document.createElement('span');
    score.className = 'result-score';
    score.textContent = count('points', result.score);
    row.append(place, name, score);
    (top ? podium : remaining).append(row);
  }
  board.append(podium);
  if (remaining.childElementCount) board.append(remaining);
  return board;
}

/** Large display names shrink with their longest word instead of overflowing the panel. */
export function displaySize(text: string, largest: number, width: number) {
  const longest = Math.max(1, ...text.split(/\s+/).map((word) => word.length));
  return Math.min(largest, width / (longest * 0.76));
}
