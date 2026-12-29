import { arenaAlert, type ArenaAlert } from '../shared/arena-hazards.ts';
import { PHYSICS_HZ } from '../shared/rules.ts';
import type { CarState, Snapshot } from '../shared/types.ts';
import { getLanguage, t } from './i18n.ts';
import { icon, type IconName } from './icons.ts';
import { waitingForSummary } from './race-presentation.ts';

const GO_TICKS = Math.round(0.8 * PHYSICS_HZ);
const CAUSES: Readonly<Record<string, IconName>> = {
  rakieta: 'rocket',
  mina: 'mine',
  nitro: 'boost',
  beczka: 'barrel',
  piła: 'saw',
  stempel: 'stamp',
};
export interface ArenaCall {
  tone: 'round' | 'go' | 'winner' | 'draw';
  title: string;
  text: string;
  color?: string;
}
/** The one big line in the middle: a new round, GO, or who survived. */
export function arenaCall(state: Snapshot): ArenaCall | null {
  const arena = state.arena;
  if (!arena) return null;
  if (state.phase === 'racing') {
    if (state.tick < arena.goAt)
      return {
        tone: 'round',
        title: t('Runda {round}', { round: state.round }),
        text: t('Ostatni na arenie wygrywa'),
      };
    return state.tick - arena.goAt < GO_TICKS ? { tone: 'go', title: 'GO', text: '' } : null;
  }
  if (!waitingForSummary(state)) return null;
  const survivor = state.cars.find((car) => car.alive);
  return survivor
    ? {
        tone: 'winner',
        title: survivor.name,
        text: t('Zostaje na arenie. Plus 2 punkty.'),
        color: survivor.color,
      }
    : { tone: 'draw', title: t('Remis!'), text: t('Nikt nie został na arenie.') };
}
export interface Knockout {
  id: number;
  victim: CarState;
  by?: CarState;
  icon: IconName;
}
/** Events stay in the snapshot for a few seconds, so the list needs no memory of its own. */
export function knockouts(state: Snapshot): Knockout[] {
  return state.events.flatMap((event) => {
    const victim =
      event.type === 'elimination' && state.cars.find((car) => car.id === event.victimId);
    if (!victim) return [];
    return [
      {
        id: event.id,
        victim,
        by: state.cars.find((car) => car.id === event.byId),
        icon: CAUSES[event.cause ?? ''] ?? 'fall',
      },
    ];
  });
}
export function arenaAlertText(alert: ArenaAlert) {
  return {
    stamp: t('Uwaga, stempel'),
    saw: t('Uwaga, piła'),
    sweeper: t('Uwaga, ramię się kręci'),
    supply: t('Zrzut. Trzy rakiety w skrzyni'),
    ring: t('Zewnętrzny pierścień spada'),
    plates: t('Uwaga, płyty znikają'),
  }[alert];
}
export function floorText(state: Snapshot) {
  const { nextCollapse = 0, ringsLeft = 0 } = state.arena ?? {};
  if (!ringsLeft) return t('Został tylko środek');
  return t('Podłoga spada za {seconds} s', {
    seconds: Math.max(0, Math.ceil((nextCollapse - state.tick) / PHYSICS_HZ)),
  });
}

/** Arena-only parts of the shared screen. Hidden and empty during races. */
export function arenaHud(root: HTMLElement) {
  const call = root.querySelector<HTMLElement>('#arena-call')!,
    title = call.querySelector('b')!,
    text = call.querySelector('span')!,
    feed = root.querySelector<HTMLElement>('#ko-feed')!,
    alert = root.querySelector<HTMLElement>('#event-alert')!,
    floor = root.querySelector<HTMLElement>('#round-number')!;
  let feedSignature = '';
  const set = (element: HTMLElement, value: string) => {
    if (element.textContent !== value) element.textContent = value;
  };
  const driver = (car: CarState) => {
    const badge = document.createElement('span'),
      name = document.createElement('b');
    badge.className = 'player-number';
    badge.style.background = car.color;
    badge.textContent = String(car.slot + 1);
    name.textContent = car.name;
    return [badge, name];
  };
  return (state: Snapshot) => {
    const message = arenaCall(state);
    call.hidden = !message;
    if (message) {
      call.dataset.tone = message.tone;
      call.style.setProperty('--call', message.color ?? 'var(--gold)');
      set(title, message.title);
      set(text, message.text);
      title.classList.toggle('is-long', message.title.length > 11);
    }
    feed.hidden = !state.arena;
    if (!state.arena) return;
    const list = knockouts(state).slice(-4),
      signature = [getLanguage(), ...list.map((item) => item.id)].join();
    if (signature !== feedSignature) {
      feedSignature = signature;
      feed.replaceChildren(
        ...list.map(({ victim, by, icon: cause, id }) => {
          const row = document.createElement('li'),
            mark = document.createElement('span');
          row.dataset.id = String(id);
          mark.className = 'ko-cause';
          mark.innerHTML = icon(cause);
          mark.setAttribute('role', 'img');
          mark.setAttribute('aria-label', by ? t('eliminuje') : t('Odpada'));
          row.append(...(by ? driver(by) : []), mark, ...driver(victim));
          return row;
        }),
      );
    }
    const kind = state.phase === 'racing' ? arenaAlert(state.arena, state.tick) : null;
    set(alert, kind ? arenaAlertText(kind) : '');
    alert.hidden = !kind || !!message;
    alert.classList.toggle('is-good', kind === 'supply');
    set(floor, state.phase === 'racing' ? floorText(state) : '');
    floor.hidden = !floor.textContent;
  };
}
