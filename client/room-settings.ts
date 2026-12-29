import {
  bindTranslations,
  count,
  getLanguage,
  onLanguageChange,
  t,
  translateMessage,
} from './i18n.ts';
import { icon } from './icons.ts';
import {
  ARENA,
  DEFAULT_SETTINGS,
  MAPS,
  arenaRounds,
  isArena,
  type MapId,
  type RaceSettings,
} from '../shared/maps.ts';
import type { Snapshot } from '../shared/types.ts';
import type { HostCommand } from '../shared/protocol.ts';
import type { GameSocket } from './core/network.ts';
import { controllerLobbyMode } from './race-presentation.ts';
import { toast } from './core/dom.ts';

type SettingsIdentity = { host: true } | { spectator: true } | { playerId: string };
type Rule = 'lapLimit' | 'winningScore' | 'rounds';
const LIMITS = { lapLimit: [1, 9], winningScore: [6, 50], rounds: [1, 9] } as const;
/** Several taps on a stepper become one saved change. */
const SAVE_DELAY = 400;

const option = (id: string, name: string, subtitle: string, badge = '') =>
  `<button type="button" class="map-option" data-map="${id}" aria-pressed="false"><span class="map-picture"><img src="/assets/maps/${id}.webp" alt="" width="1280" height="720" decoding="async" />${badge && `<em class="mode-badge">${badge}</em>`}</span><span><b>${name}</b><small>${subtitle}</small></span></button>`;
const stepper = (rule: Rule, id: string, label: string, less: string, more: string) => `
  <div class="stepper" data-rule="${rule}">
    <label for="${id}">${label}</label>
    <button class="button square" type="button" data-step="-1" aria-label="${less}">−</button>
    <input id="${id}" type="number" min="${LIMITS[rule][0]}" max="${LIMITS[rule][1]}" step="1" inputmode="numeric" required />
    <button class="button square" type="button" data-step="1" aria-label="${more}">+</button>
  </div>`;

/** One authoritative setup view: inline on the shared screen, a separate dialog on controllers. */
export function roomSettings(
  container: HTMLElement,
  socket: GameSocket,
  identity: SettingsIdentity,
) {
  const inline = !('playerId' in identity);
  const maps = `<div class="map-options" role="group" aria-label="Trasa">
    ${Object.entries(MAPS)
      .map(([id, map]) => option(id, map.name, map.subtitle))
      .join('')}${option('arena', ARENA.name, ARENA.subtitle, 'Arena')}</div>`;
  const rules = `<div class="setup-rules">
    ${stepper('lapLimit', 'room-laps', 'Okrążenia', 'Mniej okrążeń', 'Więcej okrążeń')}
    ${stepper('winningScore', 'room-points', 'Punkty do zwycięstwa', 'Niższy próg punktów', 'Wyższy próg punktów')}
    ${stepper('rounds', 'room-rounds', 'Rundy', 'Mniej rund', 'Więcej rund')}
  </div><p class="rules-summary" id="rules-summary" hidden></p>`;
  const sync = '<span class="visually-hidden" id="settings-sync" role="status"></span>';
  container.classList.toggle('inline-settings', inline);
  container.innerHTML = inline
    ? maps + rules + sync
    : `<button class="button wide" id="open-settings" type="button" aria-haspopup="dialog"></button>
      <dialog class="panel settings-dialog" id="controller-settings" aria-labelledby="settings-dialog-title" aria-describedby="settings-hint">
        <header class="panel-head"><h2 id="settings-dialog-title">Ustawienia gry</h2><button class="button square" id="close-settings" type="button" aria-label="Zamknij" autofocus>${icon('close')}</button></header>
        <div class="panel-body">
          <p class="form-error" id="settings-feedback" role="alert" hidden></p>
          <h3>Trasa</h3>${maps}
          <h3>Zasady</h3>${rules}
          <section class="settings-bots" id="controller-bots" aria-labelledby="settings-bots-title"><div class="settings-bots-heading"><h3 id="settings-bots-title">Boty</h3><button class="button" id="admin-bot" type="button">+ Bot</button></div><div id="settings-bot-list"></div></section>
          <p id="settings-hint"></p>${sync}
        </div>
      </dialog>`;
  bindTranslations(container);
  const mapButtons = [...container.querySelectorAll<HTMLButtonElement>('.map-option')],
    steppers = [...container.querySelectorAll<HTMLElement>('.stepper')].map((element) => ({
      rule: element.dataset.rule as Rule,
      input: element.querySelector<HTMLInputElement>('input')!,
      buttons: [...element.querySelectorAll<HTMLButtonElement>('button')],
    })),
    summary = container.querySelector<HTMLElement>('#rules-summary')!,
    hint = container.querySelector<HTMLElement>('#settings-hint'),
    syncStatus = container.querySelector<HTMLElement>('#settings-sync')!,
    dialog = container.querySelector<HTMLDialogElement>('#controller-settings'),
    openButton = container.querySelector<HTMLButtonElement>('#open-settings'),
    feedback = container.querySelector<HTMLElement>('#settings-feedback');
  let latest: Snapshot | null = null,
    signature = '',
    botSignature = '',
    saving = false,
    draft: Partial<RaceSettings> = {},
    pending: RaceSettings | null = null,
    timer: ReturnType<typeof setTimeout> | undefined;
  const clearError = () => {
    if (feedback) {
      feedback.hidden = true;
      feedback.dataset.source = '';
    }
  };
  const reportError = (message: string) => {
    if (feedback && dialog?.open) {
      feedback.dataset.source = message;
      feedback.textContent = translateMessage(message);
      feedback.hidden = false;
    } else toast(message);
  };
  const canEdit = (state: Snapshot) =>
    'host' in identity || ('playerId' in identity && state.adminId === identity.playerId);
  const open = (state: Snapshot) => (inline ? state.phase === 'lobby' : controllerLobbyMode(state));
  const discardDraft = () => {
    clearTimeout(timer);
    draft = {};
  };
  const display = () => {
    const shown = { ...(pending ?? latest?.settings ?? DEFAULT_SETTINGS), ...draft };
    return { ...shown, rounds: arenaRounds(shown) };
  };
  const render = (state: Snapshot) => {
    latest = state;
    if (feedback?.dataset.source) feedback.textContent = translateMessage(feedback.dataset.source);
    const inLobby = open(state);
    if (!inLobby) {
      discardDraft();
      if (dialog?.open) dialog.close();
    }
    container.hidden = !inLobby;
    const editor = canEdit(state),
      editable = editor && inLobby && socket.connected,
      next = JSON.stringify(state.settings ?? DEFAULT_SETTINGS);
    // Another administrator changed the rules: their saved version wins over an unsent draft.
    if (next !== signature && !saving) discardDraft();
    signature = next;
    const shown = display(),
      arena = isArena(shown),
      choice = arena ? 'arena' : shown.mapId;
    for (const map of mapButtons) {
      map.setAttribute('aria-pressed', String(map.dataset.map === choice));
      map.disabled = !editable || saving;
    }
    for (const { rule, input, buttons } of steppers) {
      const [min, max] = LIMITS[rule];
      // Laps and target points belong to races, rounds to the arena.
      input.parentElement!.hidden = (rule === 'rounds') !== arena;
      if (document.activeElement !== input) input.value = String(shown[rule]);
      input.disabled = !editable;
      buttons[0].disabled = !editable || shown[rule] <= min;
      buttons[1].disabled = !editable || shown[rule] >= max;
    }
    container.querySelector<HTMLElement>('.setup-rules')!.hidden = !editor;
    summary.hidden = editor;
    summary.textContent = arena
      ? t('{rounds}, wygrywa najwięcej punktów', { rounds: count('rounds', shown.rounds) })
      : t('{laps}, do wygranej {points}', {
          laps: count('laps', shown.lapLimit),
          points: count('points', shown.winningScore),
        });
    const status = saving ? t('Zapisywanie…') : '';
    if (syncStatus.textContent !== status) syncStatus.textContent = status;
    if (!inline) {
      const name = state.cars.find((car) => car.id === state.adminId)?.name ?? t('pierwszy gracz'),
        botButton = container.querySelector<HTMLButtonElement>('#admin-bot')!,
        botList = container.querySelector<HTMLElement>('#settings-bot-list')!,
        bots = state.cars.filter((car) => car.bot);
      openButton!.textContent = editor ? t('Trasa, zasady i boty') : t('Zobacz trasę i zasady');
      hint!.textContent = editor
        ? t('Wszyscy od razu widzą zmiany i muszą jeszcze raz potwierdzić gotowość.')
        : t('Trasę i zasady wybiera {name}.', { name });
      container.querySelector<HTMLElement>('#controller-bots')!.hidden = !editor;
      botButton.disabled = !editable || saving || state.cars.length >= 8;
      const nextBots = `${getLanguage()}:` + bots.map((bot) => `${bot.id}:${bot.name}`).join('|');
      if (nextBots !== botSignature) {
        botSignature = nextBots;
        botList.replaceChildren();
        for (const bot of bots) {
          const row = document.createElement('div');
          row.className = 'settings-bot-row';
          const badge = document.createElement('span');
          badge.className = 'player-number';
          badge.style.background = bot.color;
          badge.textContent = String(bot.slot + 1);
          const name = document.createElement('b');
          name.textContent = bot.name;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'button';
          remove.textContent = t('Usuń');
          remove.setAttribute('aria-label', t('Usuń bota {name}', { name: bot.name }));
          remove.onclick = () => void runCommand({ action: 'remove', id: bot.id });
          row.append(badge, name, remove);
          botList.append(row);
        }
        if (!bots.length) {
          const empty = document.createElement('p');
          empty.textContent = t('Nie ma jeszcze botów.');
          botList.append(empty);
        }
      }
      for (const remove of botList.querySelectorAll<HTMLButtonElement>('button'))
        remove.disabled = !editable || saving;
    }
  };
  const runCommand = async (command: HostCommand) => {
    if (!latest || saving || !socket.connected || !canEdit(latest) || !open(latest)) return;
    clearError();
    saving = true;
    render(latest);
    try {
      const result = await socket.timeout(3000).emitWithAck('host', command);
      if (!result.ok) reportError(result.error);
    } catch {
      reportError('Nie udało się połączyć z pokojem.');
    } finally {
      saving = false;
      if (latest) render(latest);
    }
  };
  const save = async () => {
    if (saving) {
      timer = setTimeout(() => void save(), SAVE_DELAY);
      return;
    }
    if (!latest || !socket.connected || !canEdit(latest) || !open(latest)) {
      discardDraft();
      return;
    }
    const settings = { ...(latest.settings ?? DEFAULT_SETTINGS), ...draft };
    discardDraft();
    if (JSON.stringify(settings) === signature) {
      render(latest);
      return;
    }
    clearError();
    saving = true;
    pending = settings;
    render(latest);
    try {
      const result = await socket
        .timeout(3000)
        .emitWithAck('host', { action: 'settings', settings });
      if (!result.ok) reportError(result.error);
    } catch {
      reportError('Nie udało się połączyć z pokojem.');
    } finally {
      saving = false;
      pending = null;
      if (latest) render(latest);
    }
  };
  const change = (patch: Partial<RaceSettings>, delay = 0) => {
    draft = { ...draft, ...patch };
    clearTimeout(timer);
    timer = setTimeout(() => void save(), delay);
    if (latest) render(latest);
  };
  for (const map of mapButtons)
    map.onclick = () =>
      change(
        map.dataset.map === 'arena'
          ? { mode: 'arena', rounds: display().rounds }
          : { mode: 'race', mapId: map.dataset.map as MapId },
      );
  for (const { rule, input, buttons } of steppers) {
    const [min, max] = LIMITS[rule];
    for (const button of buttons)
      button.onclick = () =>
        change(
          { [rule]: Math.min(max, Math.max(min, display()[rule] + Number(button.dataset.step))) },
          SAVE_DELAY,
        );
    input.onchange = () => {
      if (input.reportValidity()) change({ [rule]: Number(input.value) });
    };
    input.onblur = () => {
      if (latest) render(latest);
    };
    input.onkeydown = (event) => {
      if (event.key === 'Enter') input.blur();
    };
  }
  if (dialog && openButton) {
    openButton.onclick = () => {
      if (latest && controllerLobbyMode(latest) && !dialog.open) {
        clearError();
        dialog.showModal();
      }
    };
    container.querySelector<HTMLButtonElement>('#close-settings')!.onclick = () => dialog.close();
    container.querySelector<HTMLButtonElement>('#admin-bot')!.onclick = () =>
      void runCommand({ action: 'bot' });
  }
  const refresh = () => {
    if (latest) render(latest);
  };
  onLanguageChange(refresh);
  socket.on('connect', refresh);
  socket.on('disconnect', refresh);
  return render;
}
