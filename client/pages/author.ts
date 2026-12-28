import { app, header } from '../core/dom.ts';
import { mountLanguageSwitch } from '../i18n.ts';

export function authorPage() {
  document.body.className = 'tv author-page';
  app.innerHTML = /* HTML */ `${header()}
    <main class="author-main">
      <section class="author-side">
        <span class="author-monogram" aria-hidden="true">BR</span>
        <a href="https://github.com/dziksu">@dziksu</a>
      </section>
      <section class="author-copy">
        <p>Turbo Rumble robi</p>
        <h1>Benjamin<br />Rast</h1>
        <div class="author-links">
          <a class="button cta ink centered" href="https://github.com/dziksu">Profil GitHub</a
          ><a class="button cta centered" href="https://rastwork.pl/">rastwork.pl</a>
        </div>
        <h2>Kod jest na GitHubie</h2>
        <p>
          <span>Możesz go czytać, zmieniać i udostępniać, byle nie komercyjnie.</span>
          <a href="https://github.com/dziksu/turbo-rumble">Otwórz repozytorium</a>
        </p>
        <nav><a href="/">Wróć na stronę główną</a><a href="/credits">Zasoby i licencje</a></nav>
      </section>
    </main>`;
  mountLanguageSwitch(app);
}
