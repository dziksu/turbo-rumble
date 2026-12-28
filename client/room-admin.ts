import type { Snapshot } from '../shared/types.ts';
import type { HostCommand } from '../shared/protocol.ts';
import type { GameSocket } from './core/network.ts';
import { bindTranslations, onLanguageChange, t, translateMessage } from './i18n.ts';
import { icon } from './icons.ts';

type AdminIdentity = { host: true } | { playerId: string };

/** Room administration remains available throughout the match. */
export function roomAdmin(container: HTMLElement, socket: GameSocket, identity: AdminIdentity) {
  const host = 'host' in identity;
  container.innerHTML = `
    <button class="button" id="open-admin" type="button" aria-haspopup="dialog">Admin pokoju</button>
    <dialog class="panel room-admin-dialog" aria-labelledby="room-admin-title">
      <header class="panel-head"><h2 id="room-admin-title">Admin pokoju</h2><button class="button square" id="close-admin" type="button" aria-label="Zamknij">${icon('close')}</button></header>
      <div class="panel-body">
        <h3 id="room-admin-current"></h3>
        <p>Możesz przekazać pokój każdemu, kto jest połączony. Wyścig trwa dalej.</p>
        <p class="form-error" id="room-admin-error" role="alert" hidden></p>
        ${
          host
            ? '<div class="admin-options" id="admin-options" role="group" aria-label="Nowy admin"></div>'
            : '<label for="admin-successor">Nowy admin</label><select class="button" id="admin-successor"></select>'
        }
        <p class="admin-empty" id="admin-empty">Nikt inny nie jest teraz połączony.</p>
        <button class="button cta ink centered" id="transfer-admin" type="button"></button>
        <div class="admin-end"><div><h3>Zakończ mecz</h3><p>Przerywa wyścig wszystkim i wracacie do lobby.</p></div>
        <button class="button cta danger centered" id="admin-lobby" type="button">Zakończ mecz</button></div>
      </div>
    </dialog>`;
  bindTranslations(container);
  const dialog = container.querySelector<HTMLDialogElement>('dialog')!,
    open = container.querySelector<HTMLButtonElement>('#open-admin')!,
    options = container.querySelector<HTMLElement>('#admin-options'),
    successor = container.querySelector<HTMLSelectElement>('#admin-successor'),
    transfer = container.querySelector<HTMLButtonElement>('#transfer-admin')!,
    lobby = container.querySelector<HTMLButtonElement>('#admin-lobby')!,
    error = container.querySelector<HTMLElement>('#room-admin-error')!;
  let latest: Snapshot | null = null,
    pending = false,
    selected = '',
    signature = '',
    errorMessage = '';
  const permitted = (state: Snapshot) => host || state.adminId === identity.playerId;
  const render = (state: Snapshot) => {
    latest = state;
    const allowed = permitted(state);
    container.hidden = !allowed;
    if (!allowed && dialog.open) dialog.close();
    const offline = pending || !socket.connected;
    open.disabled = offline;
    const candidates = state.cars.filter(
      (car) => !car.bot && car.connected && car.id !== state.adminId,
    );
    if (!candidates.some((car) => car.id === selected)) selected = candidates[0]?.id ?? '';
    // Rebuild only when the crew changes, so focus survives incoming snapshots.
    const next = candidates.map((car) => `${car.id}:${car.name}`).join('|');
    if (signature !== next) {
      signature = next;
      successor?.replaceChildren(...candidates.map((car) => new Option(car.name, car.id)));
      options?.replaceChildren(
        ...candidates.map((car) => {
          const option = document.createElement('button');
          option.type = 'button';
          option.className = 'admin-option';
          option.dataset.id = car.id;
          const badge = document.createElement('span');
          badge.className = 'player-number';
          badge.style.background = car.color;
          badge.textContent = String(car.slot + 1);
          const name = document.createElement('b');
          name.textContent = car.name;
          option.append(badge, name);
          option.onclick = () => {
            selected = car.id;
            if (latest) render(latest);
          };
          return option;
        }),
      );
    }
    for (const option of options?.children ?? [])
      option.setAttribute('aria-pressed', String((option as HTMLElement).dataset.id === selected));
    if (successor) {
      successor.value = selected;
      successor.disabled = offline || !candidates.length;
    }
    container.querySelector<HTMLElement>('#admin-empty')!.hidden = candidates.length > 0;
    transfer.hidden = !candidates.length;
    transfer.disabled = offline || !selected;
    transfer.textContent = t('Przekaż pokój: {name}', {
      name: candidates.find((car) => car.id === selected)?.name ?? '',
    });
    lobby.disabled = offline || state.phase === 'lobby';
    const admin = state.cars.find((car) => car.id === state.adminId)?.name;
    container.querySelector('#room-admin-current')!.textContent = !host
      ? t('Ty prowadzisz ten pokój')
      : admin
        ? t('{name} prowadzi ten pokój', { name: admin })
        : t('Ten pokój nie ma jeszcze admina');
    error.hidden = !errorMessage;
    error.textContent = errorMessage ? translateMessage(errorMessage) : '';
  };
  const run = async (command: HostCommand) => {
    if (!latest || !permitted(latest) || pending || !socket.connected) return;
    pending = true;
    errorMessage = '';
    render(latest);
    try {
      const result = await socket.timeout(3000).emitWithAck('host', command);
      if (!result.ok) errorMessage = result.error;
      else dialog.close();
    } catch {
      errorMessage = 'Nie udało się połączyć z pokojem.';
    } finally {
      pending = false;
      if (latest) render(latest);
    }
  };
  open.onclick = () => {
    if (latest && permitted(latest) && !dialog.open) {
      errorMessage = '';
      render(latest);
      dialog.showModal();
    }
  };
  container.querySelector<HTMLButtonElement>('#close-admin')!.onclick = () => dialog.close();
  if (successor)
    successor.onchange = () => {
      selected = successor.value;
      if (latest) render(latest);
    };
  transfer.onclick = () => {
    if (selected) void run({ action: 'transfer-admin', id: selected });
  };
  lobby.onclick = () => void run({ action: 'lobby' });
  const refresh = () => {
    if (latest) render(latest);
  };
  socket.on('connect', refresh);
  socket.on('disconnect', refresh);
  onLanguageChange(refresh);
  container.hidden = true;
  return render;
}
