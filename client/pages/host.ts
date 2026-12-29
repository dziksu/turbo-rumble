import { mountScreenAwake } from '../screen-awake-controls.ts';
import { mountAudioControls } from '../audio-controls.ts';
import {
  mountLanguageSwitch,
  onLanguageChange,
  t,
  weaponText,
  getLanguage,
  bindTranslations,
  translateMessage,
  count,
  listNames,
} from '../i18n.ts';
import { lobbyReadiness, playerReadiness, waitingFor } from '../lobby-readiness.ts';
import { rankStandings } from '../standings.ts';
import { waitingForSummary } from '../race-presentation.ts';
import { displaySize, resultsPodium } from '../results.ts';
import { icon } from '../icons.ts';
import { roomAdmin } from '../room-admin.ts';
import { roomSettings } from '../room-settings.ts';
import { arenaHud } from '../arena-hud.ts';
import { isArena } from '../../shared/maps.ts';
import QRCode from 'qrcode';
import { roomLinks } from '../core/room-links.ts';
import { app, $, header, toast } from '../core/dom.ts';
import { api, safeSession } from '../core/api.ts';
import { connectGame, createInput, type GameSocket } from '../core/network.ts';
import { getScene } from '../core/scene.ts';
import { Sound } from '../audio.ts';
import type { GameScene } from '../scene.ts';
import type { StageId } from '../stage.ts';
import type { TrackEventKind } from '../../shared/track-events.ts';
import {
  type CarState,
  type Session,
  type ConnectionSession,
  type Snapshot,
} from '../../shared/types.ts';
import type { HostCommand } from '../../shared/protocol.ts';
const sound = new Sound();
let spectator = false;
let scene: GameScene | null = null,
  current: Snapshot | null = null,
  hostSocket: GameSocket | null = null,
  keyboardId: string | null = null,
  keyboardController: GameSocket | null = null;
let updateArena: ((state: Snapshot) => void) | null = null;
let updateSettings: ((state: Snapshot) => void) | null = null;
let updateAdmin: ((state: Snapshot) => void) | null = null;
async function hostCommand(
  action: Exclude<HostCommand['action'], 'settings' | 'transfer-admin'>,
  id?: string,
): Promise<void> {
  if (!hostSocket?.connected) throw new Error(t('Brak połączenia z serwerem.'));
  const command: HostCommand = action === 'remove' ? { action, id: id ?? '' } : { action };
  const result = await hostSocket.timeout(4000).emitWithAck('host', command);
  if (!result.ok) throw new Error(result.error);
}
async function returnToLobby() {
  const button = $<HTMLButtonElement>('#rematch');
  if (button.disabled) return;
  const feedback = $('#results-feedback');
  button.disabled = true;
  feedback.hidden = true;
  try {
    await hostCommand('lobby');
  } catch (error) {
    feedback.textContent = translateMessage((error as Error).message);
    feedback.hidden = false;
  } finally {
    button.disabled = false;
  }
}
export async function hostPage(code: string, watch = false) {
  code = code.toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    location.replace('/join');
    return;
  }
  spectator = watch;
  const fragment = new URLSearchParams(location.hash.slice(1)),
    stored = safeSession('turbo:host:' + code);
  const session: ConnectionSession | null = watch
    ? { code, role: 'spectator' }
    : fragment.get('key')
      ? { code, token: fragment.get('key')!, role: 'host' }
      : stored;
  if (!session) {
    location.replace('/room/' + code);
    return;
  }
  if (!watch) localStorage.setItem('turbo:host:' + code, JSON.stringify(session));
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  document.body.className = 'tv host-page';
  app.innerHTML = /* HTML */ `<div class="host-shell" data-phase="lobby">
    <main class="game-viewport">
      <div id="game-world"></div>
      <div id="race-hud" hidden>
        <ol class="standings" id="standings"></ol>
        <p class="lap-banner" id="lap-value"></p>
        <p class="event-alert" id="event-alert" role="status" hidden></p>
        <ul class="ko-feed" id="ko-feed" aria-label="Nokauty" hidden></ul>
        <p class="arena-call" id="arena-call" role="status" hidden><b></b><span></span></p>
        <p class="hud-chip hud-round" id="round-number"></p>
        <p class="hud-chip hud-keys" id="keyboard-hint" hidden></p>
        <p class="hud-chip hud-room">Pokój <b>${code}</b></p>
      </div>
      <div id="host-center" class="host-center" hidden></div>
      <div class="lobby" id="lobby-panel">
        <section class="lobby-join slant" aria-labelledby="scan-title">
          <h2 id="scan-title">Zeskanuj i graj</h2>
          <img id="join-qr" width="428" height="428" alt="Zeskanuj, aby dołączyć telefonem" />
          <p>
            <span>albo wpisz ten kod na stronie</span><br /><b id="network-instruction"
              >${location.host}</b
            >
          </p>
          <strong class="room-code">${code}</strong>
          <a id="join-link" href="/join?code=${code}&mode=controller" target="_blank" rel="noopener"
            >Steruj z tego urządzenia</a
          >
        </section>
        <section class="lobby-main" aria-labelledby="lobby-ready-count">
          <div class="lobby-heading">
            <h1 id="lobby-ready-count" role="status" aria-live="polite" aria-atomic="true"></h1>
            <span id="player-count"></span>
          </div>
          <ul id="lobby-players" class="lobby-players"></ul>
          <div id="host-settings"></div>
          <div class="lobby-tools" ${watch ? 'hidden' : ''}>
            <button class="button" id="add-keyboard">+ Klawiatura</button
            ><button class="button" id="add-bot">+ Bot</button>
            <button class="button cta" id="start-race" disabled>
              <span>Start wyścigu</span>${icon('arrow')}
            </button>
          </div>
          <p class="lobby-help" id="start-help" role="status"></p>
        </section>
      </div>
      <p class="hud-chip loading-badge" id="loading">Ładowanie trasy…</p>
      <dialog class="results-panel" id="results" aria-labelledby="results-title"></dialog>
    </main>
    ${header(
      `<div class="host-actions"><span id="host-connection" class="connection">Łączenie…</span><span id="host-admin"></span><a class="button room-share" id="share-room" href="/room/${code}" target="_blank" rel="noopener">${watch ? 'Zagraj też' : 'Udostępnij'}</a><button class="button square" id="sound-toggle"></button><button class="button square" id="screen-awake" type="button"></button><button class="button square" id="fullscreen" aria-label="Pełny ekran">${icon('full')}</button></div>`,
    )}
  </div>`;
  updateArena = arenaHud(app);
  mountLanguageSwitch(app);
  mountScreenAwake($<HTMLButtonElement>('#screen-awake'));
  $('#results').addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!spectator) void returnToLobby();
  });
  $('#add-bot').onclick = () => void hostCommand('bot').catch((e) => toast(e.message));
  $('#add-keyboard').onclick = () => {
    if (keyboardId && keyboardController?.connected) {
      const ready = current?.cars.find((car) => car.id === keyboardId)?.ready ?? false;
      keyboardController.emit('ready', !ready);
    } else void joinKeyboard(code).catch((e) => toast(e.message));
  };
  $('#start-race').onclick = () => void hostCommand('start').catch((e) => toast(e.message));
  const audioControls = mountAudioControls(sound, $('#sound-toggle'));
  $('#fullscreen').onclick = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void document.documentElement
        .requestFullscreen()
        .catch(() => toast('Pełny ekran nie jest dostępny w tej przeglądarce.'));
  };
  const links = await roomLinks(code);
  const url = links.controller;
  $('#share-room').setAttribute('href', watch ? links.controller : links.room);
  $('#join-link').setAttribute('href', url);
  $('#network-instruction').textContent = links.base.replace(/^https?:\/\//, '');
  $<HTMLImageElement>('#join-qr').src = await QRCode.toDataURL(url, {
    width: 856,
    margin: 0,
    color: { dark: '#172536', light: '#ffffff' },
  });
  const socket = connectGame(session);
  hostSocket = socket;
  updateSettings = roomSettings(
    $('#host-settings'),
    socket,
    watch ? { spectator: true } : { host: true },
  );
  if (!watch) {
    updateAdmin = roomAdmin($('#host-admin'), socket, { host: true });
  }
  const hostConnected = new Promise<void>((resolve) => socket.once('connect', resolve));
  socket.on('connect', () => {
    $('#host-connection').textContent = 'Online';
    $('#host-connection').classList.add('online');
  });
  socket.on('disconnect', (reason) => {
    if (spectator && reason === 'io server disconnect') {
      location.replace('/room/' + code);
      return;
    }
    if (current) sound.update({ ...current, phase: 'paused' }, keyboardId);
    $('#host-connection').textContent = t('Łączenie…');
    $('#host-connection').classList.remove('online');
    toast('Utracono połączenie. Próbuję połączyć ponownie.');
  });
  socket.on('connect_error', (e) => {
    if (spectator) location.replace('/room/' + code);
    else toast(e.message);
  });
  // The first state says which place to build; without one, start with the default track.
  const firstStage = new Promise<StageId | undefined>((resolve) => {
    socket.once('state', ({ settings }: Snapshot) =>
      resolve(isArena(settings) ? 'arena' : settings?.mapId),
    );
    setTimeout(() => resolve(undefined), 2500);
  });
  socket.on('state', (state: Snapshot) => {
    current = state;
    scene?.setState(state);
    renderHost(state);
  });
  try {
    const s = (scene = await getScene($('#game-world'), firstStage));
    const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)');
    const panel = () => (s.scorePanel = wide.matches);
    wide.addEventListener('change', panel);
    panel();
    if (current) s.setState(current);
    $('#loading').hidden = true;
    renderHost(current);
  } catch {
    toast('Grafika 3D nie mogła wystartować.');
  }
  onLanguageChange(() => {
    audioControls.refresh();
    $('#host-connection').textContent = socket.connected ? 'Online' : t('Łączenie…');
    renderHost(current);
  });
  await hostConnected;
  if (!watch && new URLSearchParams(location.search).get('quick') === '1') {
    history.replaceState(null, '', location.pathname);
    try {
      await hostCommand('bot');
      await hostCommand('bot');
      await joinKeyboard(code);
      await hostCommand('start');
    } catch (e) {
      toast((e as Error).message);
    }
  } else if (!watch && safeSession('turbo:keyboard:' + code))
    void joinKeyboard(code).catch(() => {
      localStorage.removeItem('turbo:keyboard:' + code);
    });
}
let scoreRoom = '',
  scorePhase = '',
  previousScores = new Map<string, number>(),
  roundChanges = new Map<string, number>();
let disposeResultsText: (() => void) | undefined;
function renderHost(state: Snapshot | null) {
  if (!state) return;
  updateSettings?.(state);
  updateAdmin?.(state);
  const lobby = state.phase === 'lobby';
  const summaryPending = waitingForSummary(state);
  $('#lobby-panel').hidden = !lobby;
  const arena = isArena(state.settings);
  $('.host-shell').dataset.gameMode = arena ? 'arena' : 'race';
  $('#race-hud').hidden =
    !['racing', 'countdown'].includes(state.phase) && !(arena && summaryPending);
  const resultDialog = $<HTMLDialogElement>('#results');
  if ((state.phase !== 'finished' || summaryPending) && resultDialog.open) resultDialog.close();
  $('.host-shell').dataset.phase = summaryPending ? 'racing' : state.phase;
  if (scoreRoom !== state.code) {
    scoreRoom = state.code;
    scorePhase = '';
    previousScores.clear();
    roundChanges.clear();
  }
  if (state.phase === 'segment' && scorePhase !== 'segment') {
    roundChanges = new Map(
      state.cars
        .filter((c) => previousScores.has(c.id))
        // Arena points arrive during the round, so the server keeps the round's own count.
        .map((c) => [c.id, c.roundPoints ?? c.score - previousScores.get(c.id)!]),
    );
  }
  previousScores = new Map(state.cars.map((c) => [c.id, c.score]));
  scorePhase = state.phase;
  const rankedCars = rankStandings(state.cars);
  if (lobby) {
    $('#player-count').textContent = t('{players} z 8 miejsc zajętych', {
      players: state.cars.length,
    });
    const readiness = lobbyReadiness(state.cars);
    const readyCount = $('#lobby-ready-count');
    const readyText = readiness.total
      ? t('Gotowi: {ready} z {total}', readiness)
      : t('Nikogo tu jeszcze nie ma');
    if (readyCount.textContent !== readyText) readyCount.textContent = readyText;
    renderSeats(state);
    const start = arena ? t('Start walki') : t('Start wyścigu');
    const startLabel = $('#start-race span');
    if (startLabel.textContent !== start) startLabel.textContent = start;
    $<HTMLButtonElement>('#start-race').disabled =
      !state.canStart || !scene || !$('#loading').hidden;
    const help = lobbyHelp(state);
    if ($('#start-help').textContent !== help) $('#start-help').textContent = help;
    $<HTMLButtonElement>('#add-bot').disabled = state.cars.length >= 8;
    const keyboard = state.cars.find((car) => car.id === keyboardId);
    $<HTMLButtonElement>('#add-keyboard').disabled = !keyboard && state.cars.length >= 8;
    $('#add-keyboard').textContent = keyboard
      ? keyboard.ready
        ? t('Cofnij gotowość')
        : t('Gotowe')
      : t('+ Klawiatura');
  }
  renderHud(state, rankedCars);
  if (!arena) renderAlert(state);
  updateArena?.(state);
  const center = $('#host-center');
  center.hidden = !['countdown', 'segment', 'paused'].includes(state.phase) || summaryPending;
  renderCenter(center, state, rankedCars);
  if (state.phase === 'finished' && !summaryPending) {
    renderResults(state);
    if (!resultDialog.open) resultDialog.showModal();
  }
  sound.update(state, keyboardId);
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function numberBadge(car: Pick<CarState, 'slot' | 'color'>) {
  const badge = element('span', 'player-number', String(car.slot + 1));
  badge.style.background = car.color;
  return badge;
}
function lobbyHelp(state: Snapshot) {
  const arena = isArena(state.settings);
  if (state.canStart) {
    if (!state.cars.some((car) => !car.bot))
      return t('Zeskanuj kod telefonem, żeby dołączyć do botów.');
    return arena ? t('Komplet. Walka rusza za 5 sekund.') : t('Komplet. Wyścig rusza za 5 sekund.');
  }
  if (spectator)
    return arena
      ? t('Oglądasz. Walka ruszy, gdy wszyscy gracze będą gotowi.')
      : t('Oglądasz. Wyścig ruszy, gdy wszyscy gracze będą gotowi.');
  if (!state.cars.length)
    return t('Zeskanuj kod telefonem albo dodaj bota, żeby mieć z kim jechać.');
  if (state.cars.length === 1) return t('Potrzebny jest jeszcze jeden gracz. Bot też się liczy.');
  const names = waitingFor(state.cars);
  return names.length > 3
    ? t('Niegotowi: {count}. Potwierdźcie na telefonach.', { count: names.length })
    : t('Czekamy na: {names}.', { names: listNames(names) });
}
function renderSeats(state: Snapshot) {
  const list = $('#lobby-players');
  const signature = [getLanguage(), state.adminId]
    .concat(state.cars.map((c) => [c.id, c.slot, c.name, playerReadiness(c)].join(':')))
    .join('|');
  if (list.dataset.signature === signature) return;
  list.dataset.signature = signature;
  list.replaceChildren(
    ...Array.from({ length: 8 }, (_, slot) => {
      const car = state.cars.find((c) => c.slot === slot);
      if (!car)
        return element('li', 'seat empty', t('Miejsce {number} jest wolne', { number: slot + 1 }));
      const readiness = playerReadiness(car);
      const row = element('li', 'seat');
      row.dataset.readiness = readiness;
      const name = element('b', 'seat-name' + (car.name.length > 12 ? ' long' : ''), car.name);
      name.title = car.name;
      row.append(numberBadge(car), name);
      if (state.adminId === car.id) row.append(element('span', 'admin-badge', 'ADMIN'));
      const status = element('span', 'seat-status');
      if (readiness === 'ready' || readiness === 'bot') status.innerHTML = icon('check');
      status.append(
        {
          bot: 'Bot',
          ready: t('Gotowe'),
          waiting: t('Czeka'),
          disconnected: t('Brak połączenia'),
        }[readiness],
      );
      row.append(status);
      if (!spectator) {
        const remove = element('button', 'seat-remove');
        remove.innerHTML = icon('close');
        remove.setAttribute('aria-label', t('Usuń gracza {name}', { name: car.name }));
        remove.onclick = () => void hostCommand('remove', car.id).catch((e) => toast(e.message));
        row.append(remove);
      }
      return row;
    }),
  );
}
function alertText(kind: TrackEventKind) {
  return {
    tree: t('Uwaga, pada drzewo'),
    palm: t('Uwaga, pada palma'),
    tower: t('Uwaga, wali się wieża ciśnień'),
    column: t('Uwaga, wali się skała'),
    rockfall: t('Uwaga, spadają głazy'),
    lavabombs: t('Uwaga, bomby lawowe'),
    logs: t('Uwaga, toczą się kłody'),
    boulder: t('Uwaga, toczy się głaz'),
  }[kind];
}
function renderAlert(state: Snapshot) {
  const alert = $('#event-alert');
  const kind = state.phase === 'racing' ? (scene?.setPieces?.warning(state.tick) ?? null) : null;
  const text = kind ? alertText(kind) : '';
  if (alert.textContent !== text) alert.textContent = text;
  alert.hidden = !kind;
}
let hudSignature = '',
  centerSignature = '';
function renderHud(state: Snapshot, ranked: CarState[]) {
  // Snapshots arrive 25 times a second; touch the DOM only when something visible changed.
  const arena = state.arena;
  const signature = [getLanguage(), state.lap, state.lapLimit, state.round, keyboardId ?? '']
    .concat(arena ? 'arena' : 'race')
    .concat(
      ranked.map((c) =>
        [c.id, c.name, c.score, c.alive, c.weapon, c.ammo, c.finishPlace].join(':'),
      ),
    )
    .join('|');
  if (signature === hudSignature) return;
  hudSignature = signature;
  $('#lap-value').replaceChildren(
    arena ? t('Runda') : t('Okrążenie'),
    element('b', '', String(arena ? state.round : state.lap)),
    t('z {total}', { total: arena ? arena.rounds : state.lapLimit }),
  );
  if (!arena) {
    $('#round-number').hidden = false;
    $('#round-number').textContent = t('Runda {round}', { round: state.round });
  }
  $('#keyboard-hint').hidden = !keyboardId;
  $('#keyboard-hint').textContent = t(
    'A i D skręcają, spacja używa przedmiotu, strzałka w dół hamuje',
  );
  const standings = $('#standings');
  standings.setAttribute('aria-label', arena ? t('Punktacja areny') : t('Punktacja wyścigu'));
  standings.replaceChildren(
    ...ranked.map((car, index) => {
      const row = element('li', 'standing' + (car.alive ? '' : ' out'));
      const name = element('b', 'standing-name' + (car.name.length > 12 ? ' long' : ''), car.name);
      name.title = car.name;
      const item = element('span', 'standing-item');
      item.setAttribute('role', 'img');
      if (car.finishPlace) {
        item.innerHTML = icon('flag');
        item.setAttribute('aria-label', t('Na mecie: {place}', { place: car.finishPlace }));
      } else if (!car.alive) {
        item.textContent = t('Odpada');
        item.classList.add('is-text');
      } else if (car.weapon) {
        const weapon = weaponText(car.weapon);
        item.innerHTML = icon(car.weapon);
        item.classList.add('item-badge');
        item.style.setProperty('--weapon', weapon.color);
        item.setAttribute('aria-label', weapon.name);
        if ((car.ammo ?? 1) > 1) {
          item.append(element('small', 'ammo', String(car.ammo)));
          item.setAttribute('aria-label', `${weapon.name} ×${car.ammo}`);
        }
      } else item.setAttribute('aria-label', t('Brak przedmiotu'));
      row.append(
        element('span', 'rank', String(index + 1)),
        numberBadge(car),
        name,
        element('strong', 'standing-score', String(car.score)),
        item,
      );
      return row;
    }),
  );
}
function renderCenter(center: HTMLElement, state: Snapshot, ranked: CarState[]) {
  const seconds = Math.ceil(state.seconds);
  const signature = center.hidden
    ? ''
    : [getLanguage(), state.phase, state.round, state.phase === 'countdown' ? seconds : '']
        .concat(ranked.map((c) => `${c.id}:${c.score}`))
        .join('|');
  if (signature === centerSignature) return;
  centerSignature = signature;
  center.className = 'host-center ' + state.phase;
  center.replaceChildren();
  if (!signature) return;
  if (state.phase === 'countdown')
    center.append(
      element('b', 'band-number', seconds > 0 ? String(seconds) : 'GO'),
      element('p', '', t('Kciuki na przyciski')),
    );
  if (state.phase === 'paused')
    center.append(
      element('h1', '', t('Pauza')),
      element('p', '', t('Główny ekran stracił połączenie. Gra ruszy, gdy wróci.')),
    );
  if (state.phase === 'segment') {
    const best = Math.max(0, ...roundChanges.values());
    const leaders = ranked.filter((car) => best > 0 && roundChanges.get(car.id) === best);
    const intro = element('section', 'slant score-intro');
    intro.append(
      element('h1', '', t('Koniec rundy {round}', { round: state.round })),
      element(
        'p',
        '',
        (leaders.length === 1
          ? t('Najwięcej punktów w tej rundzie: {name}.', { name: leaders[0].name }) + ' '
          : '') + t('Za chwilę następna runda.'),
      ),
    );
    const board = element('div', 'round-board');
    const heading = element('div', 'round-heading');
    heading.append(element('span', '', t('Ta runda')), element('span', '', t('Razem')));
    const scores = element('ol', 'round-scores');
    scores.setAttribute('aria-label', t('Punktacja po rundzie'));
    for (const car of ranked) {
      const row = element('li', 'round-score');
      const name = element('span', 'round-name', car.name);
      const delta = roundChanges.get(car.id);
      const change = element(
        'b',
        'round-delta' + (delta ? (delta > 0 ? ' positive' : ' negative') : ''),
        delta === undefined ? '' : delta > 0 ? `+${delta}` : String(delta).replace('-', '−'),
      );
      if (delta !== undefined)
        change.setAttribute(
          'aria-label',
          t('Zmiana punktów: {delta}', { delta: (delta > 0 ? '+' : '') + delta }),
        );
      row.append(numberBadge(car), name, change, element('strong', '', String(car.score)));
      scores.append(row);
    }
    board.append(heading, scores);
    center.append(intro, board);
  }
}
function renderResults(state: Snapshot) {
  const results = $('#results');
  const signature = getLanguage() + state.results.map((r) => r.id + r.score).join();
  if (results.dataset.signature !== signature) {
    results.dataset.signature = signature;
    results.innerHTML = /* HTML */ `<section class="slant results-intro">
        <h1 id="results-title" tabindex="-1" autofocus></h1>
        <p id="results-summary"></p>
        <div class="result-actions">
          <button class="button cta ink" id="rematch">
            <span>Zagraj jeszcze raz</span>${icon('arrow')}
          </button>
          <a class="button wide" href="/">Wyjdź z gry</a>
        </div>
        <p id="results-return" role="status" aria-live="polite"></p>
        <p class="form-error" id="results-feedback" role="alert" hidden></p>
      </section>
      <div id="results-content"></div>`;
    disposeResultsText?.();
    disposeResultsText = bindTranslations(results);
    const [winner, second] = [...state.results].sort((a, b) => a.place - b.place);
    const title = t('{name} wygrywa', { name: winner?.name ?? t('Gracz') });
    $('#results-title').textContent = title;
    $('#results-title').style.setProperty('--fit', String(displaySize(title, 136, 540)));
    $('#results-summary').textContent = winner
      ? [
          t('{points} {rounds}.', {
            points: count('points', winner.score),
            rounds: count('inRounds', state.round),
          }),
          second &&
            (winner.score > second.score
              ? t('{name} ma {points} mniej.', {
                  name: second.name,
                  points: count('points', winner.score - second.score),
                })
              : t('{name} ma tyle samo punktów.', { name: second.name })),
        ]
          .filter(Boolean)
          .join(' ')
      : '';
    $('#results-content').append(resultsPodium(state.results));
    // A finished match resets readiness. Let everyone ready up in the lobby.
    $('#rematch').hidden = spectator;
    $('#rematch').onclick = () => void returnToLobby();
  }
  const countdown = t('Powrót do lobby za {seconds} s', { seconds: Math.ceil(state.seconds) });
  const countdownText = $('#results-return');
  if (countdownText.textContent !== countdown) countdownText.textContent = countdown;
}
async function joinKeyboard(code: string) {
  if (keyboardId) return;
  const session =
    safeSession('turbo:keyboard:' + code) ??
    (await api<Session>('/api/join', { code, name: t('Klawiatura') }));
  localStorage.setItem('turbo:keyboard:' + code, JSON.stringify(session));
  const socket = connectGame(session);
  const input = createInput(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  keyboardId = session.playerId!;
  keyboardController = socket;
  if (current) renderHost(current);
  const held = new Set<string>();
  const sync = () =>
    input.set(
      held.has('ArrowLeft') || held.has('KeyA') || held.has('ArrowDown'),
      held.has('ArrowRight') || held.has('KeyD') || held.has('ArrowDown'),
    );
  const keydown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest('input,textarea,select,button')) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'KeyA', 'KeyD', 'Space'].includes(e.code)) return;
    e.preventDefault();
    if (e.code === 'Space') {
      if (!e.repeat) input.fire();
    } else {
      held.add(e.code);
      sync();
    }
  };
  const keyup = (e: KeyboardEvent) => {
      held.delete(e.code);
      sync();
    },
    blur = () => {
      held.clear();
      input.reset();
    };
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  socket.on('disconnect', (reason) => {
    blur();
    if (reason === 'io server disconnect') {
      keyboardId = null;
      keyboardController = null;
      localStorage.removeItem('turbo:keyboard:' + code);
      input.dispose();
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      if (current) renderHost(current);
    }
  });
  toast('Klawiatura dodana. Kliknij Gotowe, kiedy chcesz jechać.');
}
