import {
  mountLanguageSwitch,
  onLanguageChange,
  t,
  weaponText,
  count,
  listNames,
  getLanguage,
  translateMessage,
} from '../i18n.ts';
import { mountScreenAwake } from '../screen-awake-controls.ts';
import { lobbyReadiness, waitingFor } from '../lobby-readiness.ts';
import { roomAdmin } from '../room-admin.ts';
import { roomSettings } from '../room-settings.ts';
import { controllerLobbyMode, waitingForSummary } from '../race-presentation.ts';
import { icon } from '../icons.ts';
import '../pad.css';
import { app, $, logo, toast } from '../core/dom.ts';
import { connectGame, createInput } from '../core/network.ts';
import { type Session, type Snapshot } from '../../shared/types.ts';
export function controller(session: Session) {
  document.body.className = 'controller-page';
  app.innerHTML = /* HTML */ `<div class="pad-shell" data-mode="lobby">
    <header class="pad-header">
      <a class="brand" href="/">${logo}</a>
      <span id="pad-connection" class="connection" role="status">Łączenie…</span>
      <span class="player-number" id="pad-number">1</span>
      <h1 id="pad-name">Kierowca</h1>
      <p id="pad-room"></p>
      <b id="pad-score"></b>
      <p id="pad-phase"></p>
    </header>
    <button id="ready-button" hidden disabled><b></b><span></span></button>
    <p class="pad-status" id="pad-status-text" role="status">Łączę z pokojem…</p>
    <section id="pad-settings"></section>
    <main class="pad-controls" id="pad-controls" hidden>
      <div class="direction-controls">
        <button class="pad-key" id="left-control" aria-label="Skręć w lewo">${icon('left')}</button>
        <button class="pad-key" id="right-control" aria-label="Skręć w prawo">
          ${icon('right')}
        </button>
      </div>
      <button id="fire-control" class="fire-key" aria-label="Użyj przedmiotu">
        <span id="weapon-icon"></span><b id="weapon-name"></b>
      </button>
    </main>
    <div class="pad-overlay" id="pad-overlay" role="status" hidden><b></b><span></span></div>
    <footer class="pad-footer">
      <section id="pad-admin"></section>
      <button class="button" id="screen-awake" type="button" data-labelled></button>
      <span data-language-switch></span>
      <button class="text-button" id="pad-rejoin">Zmień pokój</button>
    </footer>
  </div>`;
  mountLanguageSwitch(app);
  mountScreenAwake($<HTMLButtonElement>('#screen-awake'));
  const socket = connectGame(session),
    input = createInput(socket);
  const updateSettings = roomSettings($('#pad-settings'), socket, { playerId: session.playerId! });
  const updateAdmin = roomAdmin($('#pad-admin'), socket, { playerId: session.playerId! });
  let readyPending = false,
    ready = false,
    latest: Snapshot | null = null,
    dead = false,
    finished = false,
    kicked = false,
    hasConnected = false,
    knockedBy = '',
    shownWeapon: string | undefined;
  const pointers = new Map<number, 'left' | 'right'>();
  const sync = () => {
    const l = [...pointers.values()].includes('left'),
      r = [...pointers.values()].includes('right');
    input.set(l, r);
    $('#left-control').classList.toggle('pressed', l);
    $('#right-control').classList.toggle('pressed', r);
  };
  for (const [id, direction] of [
    ['left-control', 'left'],
    ['right-control', 'right'],
  ] as const) {
    const el = $('#' + id);
    el.onpointerdown = (e) => {
      e.preventDefault();
      if (latest?.phase !== 'racing' || dead || finished) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, direction);
      sync();
    };
    const release = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      sync();
    };
    el.onpointerup = release;
    el.onpointercancel = release;
    el.onlostpointercapture = release;
  }
  $('#fire-control').onpointerdown = (e) => {
    e.preventDefault();
    if (latest?.phase === 'racing' && !dead && !finished) {
      input.fire();
      $('#fire-control').classList.add('pressed');
    }
  };
  for (const event of ['pointerup', 'pointercancel', 'pointerleave'])
    $('#fire-control').addEventListener(event, () =>
      $('#fire-control').classList.remove('pressed'),
    );
  const reset = () => {
    pointers.clear();
    input.reset();
    sync();
    $('#fire-control').classList.remove('pressed');
  };
  window.addEventListener('blur', reset);
  window.addEventListener('orientationchange', reset);
  screen.orientation?.addEventListener('change', reset);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset();
  });
  $('#ready-button').onclick = async () => {
    if (
      !socket.connected ||
      readyPending ||
      !latest ||
      !(controllerLobbyMode(latest) || latest.phase === 'countdown')
    )
      return;
    readyPending = true;
    $<HTMLButtonElement>('#ready-button').disabled = true;
    try {
      await socket.timeout(3000).emitWithAck('ready', !ready);
    } catch {
      toast('Nie udało się potwierdzić gotowości. Spróbuj ponownie.');
    } finally {
      readyPending = false;
      $<HTMLButtonElement>('#ready-button').disabled = !socket.connected;
    }
  };
  $('#pad-rejoin').onclick = () => {
    localStorage.removeItem('turbo:player:' + session.code);
    input.dispose();
    socket.disconnect();
    location.href = '/join';
  };
  socket.on('connect', () => {
    hasConnected = true;
    kicked = false;
    renderConnection();
    reset();
    if (latest) render(latest);
  });
  socket.on('disconnect', (reason) => {
    kicked = reason === 'io server disconnect';
    renderConnection();
    $<HTMLButtonElement>('#ready-button').disabled = true;
    reset();
    if (latest) render(latest);
    else renderOverlay(null);
  });
  socket.on('connect_error', (e) => {
    toast(translateMessage(e.message));
    renderConnection();
  });
  const renderConnection = () => {
    $('#pad-connection').textContent = socket.connected
      ? t('Połączono')
      : kicked
        ? t('Pad odłączony')
        : t('Łączenie…');
    $('#pad-connection').classList.toggle('online', socket.connected);
  };
  const lobbyStatus = (state: Snapshot) => {
    if (state.phase === 'finished')
      return t('Powrót do lobby za {seconds} s', { seconds: Math.ceil(state.seconds) });
    const readiness = lobbyReadiness(state.cars);
    const others = waitingFor(state.cars.filter((car) => car.id !== session.playerId));
    const summary = t('Gotowi: {ready} z {total}.', readiness);
    if (state.cars.length < 2)
      return summary + ' ' + t('Potrzebny jest jeszcze jeden gracz. Bot też się liczy.');
    return others.length && others.length <= 3
      ? summary + ' ' + t('Czekamy na: {names}.', { names: listNames(others) })
      : summary;
  };
  /** Full-screen messages replace the controls whenever steering has no effect. */
  const overlayFor = (state: Snapshot | null, place = 0) => {
    if (kicked)
      return [
        'plain',
        t('Pad odłączony'),
        t('Usunięto cię z pokoju albo ten pad jest otwarty w innym oknie.'),
      ];
    if (!state || controllerLobbyMode(state)) return null;
    if (!socket.connected && hasConnected)
      return ['plain', t('Brak sygnału'), t('Próbujemy cię połączyć. Sprawdź internet.')];
    if (state.phase === 'countdown')
      return ['gold', String(Math.max(1, Math.ceil(state.seconds))), t('Kciuki na strzałki')];
    if (state.phase === 'paused')
      return ['plain', t('Pauza'), t('Czekamy, aż wróci główny ekran.')];
    if (place && state.phase === 'racing')
      return [
        'plain',
        place === 1 ? t('1. miejsce') : t('2. miejsce'),
        place === 1 ? t('Jesteś na mecie. Czekamy na drugie auto.') : t('Jesteś na mecie.'),
      ];
    if (dead)
      return [
        'red',
        t('Bum'),
        knockedBy
          ? t('{name} cię wyrzuca. Wracasz w następnej rundzie.', { name: knockedBy })
          : t('Odpadasz. Wracasz w następnej rundzie.'),
      ];
    if (state.phase === 'segment' && !waitingForSummary(state))
      return ['plain', t('Koniec rundy {round}', { round: state.round }), t('Za chwilę następna.')];
    return null;
  };
  const renderOverlay = (state: Snapshot | null, place?: number) => {
    const overlay = $('#pad-overlay'),
      content = overlayFor(state, place);
    overlay.hidden = !content;
    $('.pad-shell').dataset.overlay = content?.[0] ?? '';
    $('#pad-controls').inert = !!content;
    if (!content) return;
    const [title, text] = [overlay.querySelector('b')!, overlay.querySelector('span')!];
    if (title.textContent !== content[1]) title.textContent = content[1];
    if (text.textContent !== content[2]) text.textContent = content[2];
    title.classList.toggle(
      'is-long',
      content[1].split(' ').some((word) => word.length > 8),
    );
    title.classList.toggle('is-number', state?.phase === 'countdown' && content[0] === 'gold');
  };
  const render = (state: Snapshot) => {
    latest = state;
    updateSettings(state);
    updateAdmin(state);
    const car = state.cars.find((c) => c.id === session.playerId);
    if (!car) return;
    document.documentElement.style.setProperty('--player', car.color);
    $('#pad-name').textContent = car.name;
    $('#pad-number').textContent = String(car.slot + 1);
    $('#pad-score').textContent = count('points', car.score);
    $('#pad-room').textContent =
      state.adminId === car.id
        ? t('Prowadzisz pokój {code}', { code: session.code })
        : t('Pokój {code}', { code: session.code });
    ready = car.ready;
    const summaryPending = waitingForSummary(state);
    const inLobby = controllerLobbyMode(state);
    const frozen = car.alive && car.frozen;
    const shell = $('.pad-shell');
    shell.dataset.mode = inLobby ? 'lobby' : 'race';
    shell.dataset.phase = state.phase;
    shell.dataset.frozen = String(frozen);
    for (const id of ['#left-control', '#right-control'])
      $(id).setAttribute('aria-disabled', String(frozen));
    finished = !!car.finishPlace;
    $('#pad-controls').hidden = inLobby;
    const readyButton = $<HTMLButtonElement>('#ready-button');
    readyButton.hidden = !(inLobby || state.phase === 'countdown');
    readyButton.disabled = readyPending || !socket.connected;
    readyButton.setAttribute('aria-pressed', String(ready));
    readyButton.classList.toggle('is-ready', ready);
    readyButton.querySelector('b')!.textContent = ready ? t('Gotowe') : t('Mogę jechać');
    readyButton.querySelector('span')!.textContent = ready
      ? t('Dotknij, żeby cofnąć')
      : t('Dotknij, kiedy chcesz ruszać');
    $('#pad-phase').textContent = state.arena
      ? t('Runda {round} z {total}', { round: state.round, total: state.arena.rounds })
      : t('Okrążenie {lap} z {total}, runda {round}', {
          lap: state.lap,
          total: state.lapLimit,
          round: state.round,
        });
    const status = inLobby
      ? lobbyStatus(state)
      : summaryPending
        ? state.arena && car.alive
          ? t('Zostajesz na arenie. Plus 2 punkty.')
          : t('Koniec rundy {round}', { round: state.round })
        : frozen
          ? t('Zamrożenie. Przez chwilę nie skręcisz.')
          : car.weapon
            ? state.arena
              ? t('Spychaj, strzelaj i nie spadnij.')
              : t('Przytrzymaj zakręt, żeby driftować. Obie strzałki hamują.')
            : t('Przejedź przez złoty kryształ, żeby dostać przedmiot.');
    if ($('#pad-status-text').textContent !== status) $('#pad-status-text').textContent = status;
    const ammo = car.ammo ?? 1,
      weaponKey = `${getLanguage()}:${car.weapon ?? ''}:${ammo}`;
    if (shownWeapon !== weaponKey) {
      shownWeapon = weaponKey;
      const weapon = car.weapon ? weaponText(car.weapon) : null;
      $('#weapon-icon').innerHTML = car.weapon ? icon(car.weapon) : '';
      $('#weapon-name').textContent = weapon
        ? weapon.name + (ammo > 1 ? ` ×${ammo}` : '')
        : t('Jeszcze nic');
      $('#fire-control').style.setProperty('--weapon', weapon?.color ?? '#fff');
      $('#fire-control').classList.toggle('empty', !weapon);
      $('#fire-control').setAttribute(
        'aria-label',
        weapon ? t('Użyj: {item}', { item: weapon.name }) : t('Brak przedmiotu'),
      );
    }
    const nowDead = !car.alive && (state.phase === 'racing' || summaryPending);
    if (nowDead && !dead) {
      reset();
      const by = state.events.filter((event) => event.victimId === car.id).at(-1)?.byId;
      knockedBy = state.cars.find((other) => other.id === by)?.name ?? '';
      navigator.vibrate?.([100, 60, 100]);
    }
    dead = nowDead;
    renderOverlay(state, car.finishPlace);
    if (state.phase !== 'racing' || finished) reset();
  };
  socket.on('state', render);
  onLanguageChange(() => {
    renderConnection();
    if (latest) render(latest);
    else renderOverlay(null);
  });
}
