import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EN,
  countText,
  languageLocale,
  parseLanguage,
  translate,
} from '../client/i18n/messages.ts';
import { DE } from '../client/i18n/de.ts';
import { ES } from '../client/i18n/es.ts';
import { FR } from '../client/i18n/fr.ts';
import { LANGUAGE_CODES } from '../shared/languages.ts';

const DICTIONARIES = { en: EN, de: DE, es: ES, fr: FR };

test('first visit and unsupported saved languages use English; others are explicit', () => {
  for (const saved of [null, undefined, '', 'it', 'PL', 'toString', {}, 1])
    assert.equal(parseLanguage(saved), 'en');
  for (const code of LANGUAGE_CODES) assert.equal(parseLanguage(code), code);
  assert.equal(translate('Stwórz pokój', 'de'), 'Raum erstellen');
  assert.equal(translate('Stwórz pokój', 'es'), 'Crear una sala');
  assert.equal(translate('Stwórz pokój', 'fr'), 'Créer une salle');
  assert.equal(translate('Stwórz pokój', 'en'), 'Create a room');
  assert.equal(translate('Stwórz pokój', 'pl'), 'Stwórz pokój');
});
test('every language has all messages and retains the same dynamic placeholders', () => {
  const tokens = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [code, dictionary] of Object.entries(DICTIONARIES)) {
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(EN).sort(), code);
    for (const [source, text] of Object.entries(dictionary)) {
      assert.ok(text.trim(), `${code}: ${source}`);
      assert.deepEqual(tokens(text), tokens(source), `${code}: ${source}`);
    }
  }
});
test('names and codes are inserted literally, including braces and replacement metacharacters', () => {
  const name = 'A {code} $& <b>Łódź</b>';
  assert.equal(translate('{name} wygrywa', 'en', { name, code: 'ABC234' }), name + ' wins');
  assert.equal(
    translate('Trasę i zasady wybiera {name}.', 'pl', { name }),
    'Trasę i zasady wybiera ' + name + '.',
  );
  assert.equal(translate('Runda {round}', 'en', { round: 0 }), 'Round 0');
});
test('known server errors translate; unknown text is preserved without interpreting it', () => {
  assert.equal(translate('Wszystkie 8 miejsc jest zajętych.', 'en'), 'All 8 seats are taken.');
  assert.equal(translate('toString', 'en'), 'toString');
  assert.equal(translate('Driver Rakieta {name}', 'en'), 'Driver Rakieta {name}');
});

test('activity uses the shared English default, Polish choice and matching date locale', () => {
  const language = parseLanguage(null);
  assert.equal(languageLocale(language), 'en-GB');
  assert.equal(languageLocale(parseLanguage('pl')), 'pl-PL');
  assert.equal(translate('Kto teraz gra', language), 'Who’s playing');
  assert.equal(translate('Zakres statystyk', language), 'Statistics period');
  assert.equal(translate('Ostatnie 7 dni', language), 'Last 7 days');
  for (const source of [
    'Ładowanie danych…',
    'Brak aktywności w wybranym okresie.',
    'Najbardziej ruchliwe godziny, czas warszawski',
    'Nie udało się odświeżyć danych. Widoczne dane mogą być nieaktualne. Ponowna próba za 15 s.',
  ]) {
    assert.notEqual(translate(source, language), source);
    assert.equal(translate(source, 'pl'), source);
  }
  assert.equal(
    translate('{date}, online: {online}, w wyścigu: {playing}', language, {
      date: '22 Oct',
      online: 8,
      playing: 6,
    }),
    '22 Oct, online: 8, racing: 6',
  );
});

test('counts follow English and Polish plural rules', () => {
  const both = (kind: Parameters<typeof countText>[0], value: number) => [
    countText(kind, value, 'en'),
    countText(kind, value, 'pl'),
  ];
  assert.deepEqual(both('points', 1), ['1 point', '1 punkt']);
  assert.deepEqual(both('points', 3), ['3 points', '3 punkty']);
  assert.deepEqual(both('points', 12), ['12 points', '12 punktów']);
  assert.deepEqual(both('points', 22), ['22 points', '22 punkty']);
  assert.deepEqual(both('laps', 5), ['5 laps', '5 okrążeń']);
  assert.deepEqual(both('inRounds', 1), ['in 1 round', 'w 1 rundzie']);
  assert.deepEqual(both('inRounds', 4), ['in 4 rounds', 'w 4 rundach']);
});
test('counts follow German, Spanish and French plural rules', () => {
  assert.equal(countText('points', 1, 'de'), '1 Punkt');
  assert.equal(countText('inRounds', 3, 'de'), 'in 3 Läufen');
  assert.equal(countText('laps', 1, 'es'), '1 vuelta');
  assert.equal(countText('laps', 5, 'es'), '5 vueltas');
  assert.equal(countText('points', 0, 'fr'), '0 point');
  assert.equal(countText('inRounds', 2, 'fr'), 'en 2 manches');
});
test('no interface text uses a dash as punctuation', () => {
  for (const dictionary of Object.values(DICTIONARIES))
    for (const text of Object.entries(dictionary).flat()) assert.doesNotMatch(text, /[–—]/, text);
});
