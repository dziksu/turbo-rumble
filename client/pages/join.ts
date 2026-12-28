import { mountLanguageSwitch, onLanguageChange, translateMessage } from '../i18n.ts';
import { app, $, header } from '../core/dom.ts';
import { api, safeSession } from '../core/api.ts';
import { icon } from '../icons.ts';
import { roomPage } from './room.ts';
import { controller } from './controller.ts';
import type { Session } from '../../shared/types.ts';
export async function joinPage() {
  const code = new URLSearchParams(location.search).get('code')?.toUpperCase() ?? '';
  if (code && new URLSearchParams(location.search).get('mode') !== 'controller') {
    await roomPage(code);
    return;
  }
  const saved = code ? safeSession('turbo:player:' + code) : null;
  if (saved) {
    controller(saved);
    return;
  }
  document.body.className = 'join-page';
  app.innerHTML = /* HTML */ `${header()}
    <main class="join-main">
      <h1>Kto prowadzi?</h1>
      <form id="player-form">
        <label for="join-code">Kod z dużego ekranu</label
        ><input
          id="join-code"
          class="code-input"
          maxlength="6"
          placeholder="ABC123"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          required
          pattern="[A-Za-z2-9]{6}"
          aria-describedby="join-error"
        />
        <p id="join-error" class="form-error" role="alert"></p>
        <label for="nickname">Twój nick</label
        ><input
          id="nickname"
          maxlength="18"
          placeholder="Do 18 znaków"
          autocomplete="nickname"
          required
        />
        <p>Po dołączeniu ten telefon staje się twoim padem.</p>
        <button class="button cta gold" type="submit">
          <span>Zajmij miejsce</span>${icon('arrow')}
        </button>
      </form>
    </main>`;
  mountLanguageSwitch(app);
  let lastError = '';
  const stopErrorLanguage = onLanguageChange(() => {
    const error = document.querySelector('#join-error');
    if (error) error.textContent = translateMessage(lastError);
  });
  $<HTMLInputElement>('#join-code').value = code;
  $<HTMLInputElement>('#nickname').value = localStorage.getItem('turbo:name') ?? '';
  $('#player-form').onsubmit = async (e) => {
    e.preventDefault();
    const button = $<HTMLButtonElement>('#player-form button');
    button.disabled = true;
    lastError = '';
    $('#join-error').textContent = '';
    try {
      const name = $<HTMLInputElement>('#nickname').value,
        session = await api<Session>('/api/join', {
          code: $<HTMLInputElement>('#join-code').value,
          name,
        });
      localStorage.setItem('turbo:name', name);
      localStorage.setItem('turbo:player:' + session.code, JSON.stringify(session));
      stopErrorLanguage();
      controller(session);
    } catch (error) {
      lastError = (error as Error).message;
      $('#join-error').textContent = translateMessage(lastError);
      button.disabled = false;
    }
  };
}
