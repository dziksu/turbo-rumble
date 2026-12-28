import { app, header } from '../core/dom.ts';
import { getLocale, mountLanguageSwitch, onLanguageChange, t } from '../i18n.ts';
import {
  ACTIVITY_RANGES,
  isActivityHistory,
  type ActivityHistory,
  type ActivityRange,
} from '../../shared/activity.ts';

function timeFormatters() {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: 'Europe/Warsaw',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  };
  return {
    dateTime: new Intl.DateTimeFormat(getLocale(), {
      ...options,
      year: 'numeric',
      second: '2-digit',
    }),
    axisTime: new Intl.DateTimeFormat(getLocale(), options),
  };
}
let { dateTime, axisTime } = timeFormatters();
const hourTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Warsaw',
  hour: '2-digit',
  hourCycle: 'h23',
});

const clockTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Warsaw',
  hour: '2-digit',
  minute: '2-digit',
});

function timeline(data: ActivityHistory) {
  const left = 60,
    right = 1060,
    top = 30,
    bottom = 300;
  const start =
    Math.floor((data.generatedAt - ACTIVITY_RANGES[data.range] * 3_600_000) / data.bucketMs) *
    data.bucketMs;
  const maximum = Math.max(4, Math.ceil(Math.max(...data.points.map((p) => p.players), 0) / 4) * 4);
  const x = (at: number) => left + ((at - start) / (data.generatedAt - start)) * (right - left);
  const y = (count: number) => bottom - (count / maximum) * (bottom - top);
  let svg = '';
  for (let i = 0; i <= 4; i++) {
    const value = (maximum * i) / 4;
    svg += `<line class="stats-gridline" x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/><text x="${left - 12}" y="${y(value) + 8}" text-anchor="end">${value}</text>`;
    const at = start + ((data.generatedAt - start) * i) / 4;
    svg += `<text x="${x(at)}" y="338" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${(data.range === '24h' ? clockTime : axisTime).format(at)}</text>`;
  }
  for (const [key, className] of [
    ['players', 'stats-online-line'],
    ['playingPlayers', 'stats-playing-line'],
  ] as const) {
    let path = '',
      previous = -Infinity;
    for (const point of data.points) {
      const connected = point.at - previous === data.bucketMs;
      path += `${connected ? 'L' : 'M'}${x(point.at).toFixed(2)},${y(point[key]).toFixed(2)} `;
      previous = point.at;
    }
    svg += `<path class="${className}" d="${path}"/>`;
  }
  // Individual buckets remain inspectable, including a lone first observation.
  for (const point of data.points) {
    svg += `<circle class="stats-point" cx="${x(point.at)}" cy="${y(point.players)}" r="3"><title>${t('{date}, online: {online}, w wyścigu: {playing}', { date: axisTime.format(point.at), online: point.players, playing: point.playingPlayers })}</title></circle>`;
  }
  return `<svg viewBox="0 0 1080 350" role="img" aria-label="${t('Historia maksymalnej liczby graczy online i w rozgrywce')}"><title>${t('Liczba graczy w czasie. Luki oznaczają brak zapisanych pomiarów.')}</title>${svg}</svg>`;
}

function hourly(data: ActivityHistory) {
  const hours = Array.from({ length: 24 }, () => ({ players: 0, observed: false }));
  for (const point of data.points) {
    const bucket = hours[Number(hourTime.format(point.at))];
    bucket.players = Math.max(bucket.players, point.players);
    bucket.observed = true;
  }
  const max = Math.max(1, ...hours.map((h) => h.players));
  return `<svg viewBox="0 0 1080 200" role="img" aria-label="${t('Szczyt graczy online według godziny w Warszawie')}"><title>${t('Maksimum graczy online dla każdej godziny w wybranym okresie')}</title>${hours
    .map((hour, i) => {
      const x = 12 + i * 44.5;
      const height = (hour.players / max) * 126;
      const bar = Math.max(3, height);
      const name = !hour.observed
        ? 'stats-hour-missing'
        : hour.players === max
          ? 'stats-hour-peak'
          : 'stats-hour-bar';
      const label = hour.observed
        ? t('Online: {count}', { count: hour.players })
        : t('brak pomiarów');
      return (
        `<rect class="${name}" x="${x}" y="${165 - bar}" width="32" height="${bar}" rx="5"><title>${i}:00, ${label}</title></rect>` +
        (hour.observed && hour.players === max
          ? `<text x="${x + 16}" y="${157 - bar}" text-anchor="middle">${hour.players}</text>`
          : '') +
        (i % 2
          ? ''
          : `<text x="${x + 16}" y="194" text-anchor="middle">${String(i).padStart(2, '0')}</text>`)
      );
    })
    .join('')}</svg>`;
}

export function statsPage() {
  document.body.className = 'tv stats-page';
  app.innerHTML = /* HTML */ `${header(
      `<h1>Kto teraz gra</h1><select class="button" data-activity-range aria-label="Zakres statystyk"><option value="24h">Ostatnie 24 godziny</option><option value="7d">Ostatnie 7 dni</option><option value="30d">Ostatnie 30 dni</option></select>`,
    )}
    <main class="activity-dashboard">
      <p class="activity-status" role="status" aria-live="polite">Ładowanie danych…</p>
      <div class="stats-content" hidden>
        <section class="activity-cards" aria-label="Podsumowanie">
          <article>
            <h2>Teraz online</h2>
            <strong data-value="online"></strong>
            <p>Osoby z połączonym telefonem</p>
          </article>
          <article>
            <h2>Teraz w wyścigu</h2>
            <strong data-value="playing"></strong>
            <p>Odliczanie, wyścig lub runda</p>
          </article>
          <article>
            <h2>Najwięcej w tym okresie</h2>
            <strong data-value="period-peak"></strong>
            <p data-value="period-time"></p>
          </article>
          <article>
            <h2>Najwięcej w historii</h2>
            <strong data-value="peak"></strong>
            <p data-value="peak-time"></p>
          </article>
        </section>
        <section class="activity-timeline">
          <div class="stats-chart-heading">
            <h2>Gracze w czasie</h2>
            <div class="stats-legend"><span>Online</span><span>W wyścigu</span></div>
          </div>
          <div data-chart="timeline"></div>
          <h2>Najbardziej ruchliwe godziny, czas warszawski</h2>
          <div data-chart="hourly"></div>
        </section>
        <section class="activity-peaks">
          <h2>Najbardziej ruchliwe chwile</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Czas</th>
                <th scope="col">Online</th>
                <th scope="col">W wyścigu</th>
                <th scope="col">Pokoje</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
          <p>
            To najwyższe liczby z każdego przedziału czasu, więc nie muszą pochodzić z tej samej
            sekundy. Przerwa na wykresie oznacza brak pomiarów.
          </p>
          <p data-value="coverage"></p>
        </section>
      </div>
    </main>`;
  const stopLanguageSwitch = mountLanguageSwitch(app);
  const select = app.querySelector<HTMLSelectElement>('[data-activity-range]')!;
  const status = app.querySelector<HTMLElement>('.activity-status')!;
  const content = app.querySelector<HTMLElement>('.stats-content')!;
  const events = new AbortController();
  let range: ActivityRange = '24h';
  let history: ActivityHistory | undefined;
  let statusState: 'loading' | 'ready' | 'error' = 'loading';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  let suspended = false;
  const set = (key: string, value: string | number) => {
    app.querySelector(`[data-value="${key}"]`)!.textContent = String(value);
  };
  function render(data: ActivityHistory) {
    const peak = data.points.reduce<ActivityHistory['points'][number] | undefined>(
      (best, point) => (!best || point.players > best.players ? point : best),
      undefined,
    );
    set('online', data.current.players);
    set('playing', data.current.playingPlayers);
    set('period-peak', peak?.players ?? '0');
    set(
      'period-time',
      peak && peak.players > 0 ? dateTime.format(peak.peakAt) : t('Brak aktywności w okresie'),
    );
    set('peak', data.peak.players);
    set('peak-time', data.peak.at === null ? t('Brak aktywności') : dateTime.format(data.peak.at));
    app.querySelector('[data-chart="timeline"]')!.innerHTML = timeline(data);
    app.querySelector('[data-chart="hourly"]')!.innerHTML = hourly(data);
    const peaks = [...data.points]
      .filter((p) => p.players > 0)
      .sort((a, b) => b.players - a.players || a.peakAt - b.peakAt)
      .slice(0, 5);
    app.querySelector('tbody')!.innerHTML = peaks.length
      ? peaks
          .map(
            (point) =>
              `<tr><th scope="row">${axisTime.format(point.peakAt)}</th><td>${point.players}</td><td>${point.playingPlayers}</td><td>${point.activeRooms}</td></tr>`,
          )
          .join('')
      : `<tr><td colspan="4">${t('Brak aktywności w wybranym okresie.')}</td></tr>`;
    set(
      'coverage',
      t(
        'Liczymy od {date}, bez botów i ekranów telewizorów. Zapisujemy tylko liczby i czas, na 90 dni. Rekord zostaje na stałe.',
        { date: dateTime.format(data.startedAt) },
      ),
    );
    content.hidden = false;
    renderStatus();
  }
  function renderStatus() {
    status.dataset.state = statusState;
    status.textContent =
      statusState === 'error'
        ? t(
            'Nie udało się odświeżyć danych. Widoczne dane mogą być nieaktualne. Ponowna próba za 15 s.',
          )
        : statusState === 'loading' || !history
          ? t('Ładowanie danych…')
          : t('Stan na {date}, odświeżany co 15 s', {
              date: dateTime.format(history.generatedAt),
            });
  }
  const stopLanguage = onLanguageChange(() => {
    ({ dateTime, axisTime } = timeFormatters());
    if (history) render(history);
    else renderStatus();
  });
  function pause() {
    clearTimeout(timer);
    request?.abort();
    request = undefined;
  }
  async function refresh() {
    pause();
    if (events.signal.aborted || suspended || document.hidden) return;
    const current = new AbortController();
    request = current;
    try {
      const response = await fetch(`/api/stats/history?range=${range}`, {
        cache: 'no-store',
        signal: AbortSignal.any([current.signal, AbortSignal.timeout(5000)]),
      });
      if (!response.ok) throw new Error('Activity unavailable');
      const data: unknown = await response.json();
      if (!isActivityHistory(data) || data.range !== range) throw new Error('Invalid activity');
      if (!current.signal.aborted) {
        history = data;
        statusState = 'ready';
        render(data);
      }
    } catch {
      if (!current.signal.aborted) {
        statusState = 'error';
        renderStatus();
      }
    } finally {
      if (request === current) {
        request = undefined;
        if (!events.signal.aborted && !suspended && !document.hidden)
          timer = setTimeout(() => void refresh(), 15_000);
      }
    }
  }
  const refreshNow = () => void refresh();
  select.addEventListener(
    'change',
    () => {
      range = select.value as ActivityRange;
      content.hidden = true;
      history = undefined;
      statusState = 'loading';
      renderStatus();
      refreshNow();
    },
    { signal: events.signal },
  );
  document.addEventListener('visibilitychange', refreshNow, { signal: events.signal });
  window.addEventListener('online', refreshNow, { signal: events.signal });
  window.addEventListener(
    'pageshow',
    () => {
      suspended = false;
      refreshNow();
    },
    { signal: events.signal },
  );
  const dispose = () => {
    pause();
    events.abort();
    stopLanguage();
    stopLanguageSwitch?.();
  };
  window.addEventListener(
    'pagehide',
    (event) => {
      suspended = true;
      pause();
      if (!event.persisted) dispose();
    },
    { signal: events.signal },
  );
  import.meta.hot?.dispose(dispose);
  refreshNow();
}
