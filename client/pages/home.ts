import { GAME_VERSION } from '../../shared/version.ts';
import { mountServerStats } from '../server-stats.ts';
import { mountCinematicBackground } from '../cinematic-background.ts';
import { mountLanguageSwitch } from '../i18n.ts';
import { app, $, header, toast } from '../core/dom.ts';
import { api } from '../core/api.ts';
import { icon } from '../icons.ts';
import { WEAPONS, type Session, type Weapon } from '../../shared/types.ts';
async function createGame() {
  const button = $<HTMLButtonElement>('#create-room');
  button.disabled = true;
  try {
    const session = await api<Session>('/api/rooms', {});
    localStorage.setItem('turbo:host:' + session.code, JSON.stringify(session));
    location.href = `/host/${session.code}`;
  } catch (e) {
    toast((e as Error).message);
    button.disabled = false;
  }
}
export async function home() {
  document.body.className = 'tv home-page';
  app.innerHTML = /* HTML */ ` <div class="cinema-backdrop" aria-hidden="true">
      <img
        class="cinema-image is-active"
        src="/assets/cinematics/desert.webp"
        alt=""
        fetchpriority="high"
        decoding="async"
      />
      <img class="cinema-image" alt="" decoding="async" />
    </div>
    ${header('<button class="button" id="open-rules">Jak grać</button>')}
    <main class="home-main">
      <section class="home-copy" aria-labelledby="launch-title">
        <h1 id="launch-title">
          <span class="visually-hidden">Turbo Rumble:</span>
          <span>Wypchnij</span><br /><span>znajomych</span><br /><span>z trasy</span>
        </h1>
        <p class="home-lead">
          Darmowe wyścigi dla 2 do 8 osób. Wszyscy patrzą na ten ekran i sterują telefonami.
        </p>
      </section>
      <section class="home-create">
        <p class="home-create-hint">
          Nie macie pokoju? Otwórz go na telewizorze lub komputerze, żeby wszyscy widzieli.
        </p>
        <button class="button cta ink" id="create-room">
          <span>Stwórz pokój</span>${icon('arrow')}
        </button>
        <p class="home-note">Gra działa w przeglądarce, niczego nie instalujesz.</p>
      </section>
      <form class="home-join" id="join-form">
        <label for="room-code">Masz kod pokoju?</label>
        <input
          id="room-code"
          name="code"
          class="code-input"
          maxlength="6"
          placeholder="ABC123"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          required
          pattern="[A-Za-z2-9]{6}"
        />
        <button class="button" type="submit">Dołącz</button>
      </form>
    </main>
    <footer class="home-footer">
      <div class="server-stats" aria-label="Statystyki serwera" data-no-i18n>
        <span class="live-dot" aria-hidden="true"></span>
        <dl class="server-counts">
          <div>
            <dt data-stat-label="players"></dt>
            <dd data-stat="players">0</dd>
          </div>
          <div>
            <dt data-stat-label="activeRooms"></dt>
            <dd data-stat="activeRooms">0</dd>
          </div>
          <div>
            <dt data-stat-label="rooms"></dt>
            <dd data-stat="rooms">0</dd>
          </div>
        </dl>
        <span class="server-stats-error" hidden></span>
        <span class="visually-hidden" role="status" data-stat-status></span>
      </div>
      <nav aria-label="Informacje o grze">
        <a href="/author">Autor</a><a href="/credits">Licencje</a
        ><a href="https://github.com/dziksu/turbo-rumble">Kod źródłowy</a>
        <a
          href="https://github.com/dziksu/turbo-rumble/blob/main/CHANGELOG.md"
          title="Historia zmian"
          >v${GAME_VERSION}</a
        >
      </nav>
    </footer>
    <dialog class="panel rules-dialog" id="rules" aria-labelledby="rules-title">
      <header class="panel-head">
        <h2 id="rules-title">Jak grać</h2>
        <button class="button square" id="close-rules" aria-label="Zamknij">
          ${icon('close')}
        </button>
      </header>
      <div class="rules-grid">
        <div class="rules-text">
          <h3>Dołączanie</h3>
          <p>
            Otwórz pokój na telewizorze lub komputerze. Reszta skanuje kod QR telefonem albo wpisuje
            kod pokoju. Kto dołączy pierwszy, wybiera trasę i zasady.
          </p>
          <h3>Jazda</h3>
          <p>
            Gaz jest zawsze włączony. Lewo i prawo skręcają, a przytrzymany zakręt wprowadza auto w
            drift. Puść, żeby odzyskać przyczepność. Oba przyciski naraz hamują. Trzymaj je dalej po
            zatrzymaniu, a zaczniesz cofać.
          </p>
          <h3>Odpadanie</h3>
          <p>
            Zostań za daleko za kamerą albo wpadnij w dziurę, a wracasz dopiero w następnej rundzie.
          </p>
          <h3>Wygrana</h3>
          <p>
            Każdy zaczyna z 5 punktami. Wygrywa, kto pierwszy dobije do ustalonego progu albo
            prowadzi po ostatnim okrążeniu.
          </p>
        </div>
        <div>
          <h3>Co dają złote kryształy</h3>
          <ul class="rules-items">
            ${(Object.keys(WEAPONS) as Weapon[])
              .map(
                (id) =>
                  `<li><span class="item-badge" style="--weapon:${WEAPONS[id].color}">${icon(id)}</span><p><b>${WEAPONS[id].name}</b><span>${WEAPONS[id].help}</span></p></li>`,
              )
              .join('')}
          </ul>
          <p class="rules-tip">Spójrz na dach auta, żeby zobaczyć, co wiezie.</p>
        </div>
      </div>
    </dialog>`;
  mountLanguageSwitch(app);
  $('#create-room').onclick = () => void createGame();
  $('#join-form').onsubmit = (e) => {
    e.preventDefault();
    location.href =
      '/join?code=' + encodeURIComponent($<HTMLInputElement>('#room-code').value.toUpperCase());
  };
  $('#open-rules').onclick = () => $<HTMLDialogElement>('#rules').showModal();
  $('#close-rules').onclick = () => $<HTMLDialogElement>('#rules').close();
  mountCinematicBackground(app);
  mountServerStats(app);
}
