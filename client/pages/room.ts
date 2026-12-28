import QRCode from 'qrcode';
import { app, $, header } from '../core/dom.ts';
import { api } from '../core/api.ts';
import { icon } from '../icons.ts';
import { roomLinks } from '../core/room-links.ts';
import { mountLanguageSwitch, onLanguageChange, t, translateMessage } from '../i18n.ts';
import type { RoomInfo } from '../../shared/protocol.ts';

export async function roomPage(code: string) {
  code = code.toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    location.replace('/join');
    return;
  }
  document.body.className = 'tv room-page';
  app.innerHTML = /* HTML */ `${header()}
    <main class="room-main">
      <section class="room-qr" aria-labelledby="room-qr-title">
        <h2 id="room-qr-title">Zagraj na telefonie</h2>
        <img id="room-qr" width="428" height="428" alt="Zeskanuj, aby dołączyć telefonem" />
        <p>Skieruj aparat na kod, a otworzy się pad.</p>
      </section>
      <section class="room-choice" aria-labelledby="room-title">
        <p class="room-invite">Zaproszenie do pokoju</p>
        <h1 class="room-code" id="room-title">${code}</h1>
        <p id="room-status" role="status" aria-live="polite">Ładowanie danych…</p>
        <div class="room-options" id="room-options" hidden>
          <a class="button cta ink" href="/join?code=${code}&mode=controller"
            ><span>Zagraj na tym urządzeniu</span>${icon('arrow')}</a
          >
          <a class="button cta" href="/watch/${code}"><span>Tylko oglądaj</span>${icon('arrow')}</a>
          <p id="room-join-help"></p>
        </div>
        <p id="room-error" class="form-error" role="alert" hidden></p>
        <button class="button" id="room-retry" hidden>Spróbuj ponownie</button>
        <a class="room-home" href="/">Przejdź na stronę główną</a>
      </section>
    </main>`;
  mountLanguageSwitch(app);
  let info: RoomInfo | null = null,
    error = '';
  const render = () => {
    $('#room-options').hidden = !info;
    $('#room-error').hidden = !error;
    $('#room-error').textContent = translateMessage(error);
    $('#room-retry').hidden = !error;
    $('#room-status').textContent = info
      ? t('{players} z 8 miejsc zajętych', { players: info.players })
      : '';
    $('#room-join-help').textContent = !info
      ? ''
      : info.players >= 8
        ? t('Nie ma już wolnych miejsc. Możesz oglądać albo wrócić do swojego auta.')
        : ['racing', 'segment', 'paused'].includes(info.phase)
          ? t(
              'Wyścig już trwa. Możesz oglądać albo wrócić do swojego auta. Nowe osoby dołączą po meczu.',
            )
          : t('Najpierw wybierzesz nick. Jeśli to twój powrót do pokoju, odzyskasz swoje auto.');
  };
  const refresh = async () => {
    try {
      info = await api<RoomInfo>('/api/rooms/' + code);
      error = '';
    } catch (e) {
      info = null;
      error = (e as Error).message;
    }
    render();
  };
  const stopLanguage = onLanguageChange(render);
  $('#room-retry').onclick = () => void refresh();
  const timer = setInterval(() => void refresh(), 5000);
  window.addEventListener(
    'pagehide',
    () => {
      clearInterval(timer);
      stopLanguage();
    },
    { once: true },
  );
  await Promise.all([
    refresh(),
    (async () => {
      const links = await roomLinks(code);
      $<HTMLImageElement>('#room-qr').src = await QRCode.toDataURL(links.controller, {
        width: 856,
        margin: 0,
        color: { dark: '#172536', light: '#ffffff' },
      });
    })(),
  ]);
}
