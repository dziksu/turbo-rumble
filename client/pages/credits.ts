import { app, header } from '../core/dom.ts';
import { mountLanguageSwitch } from '../i18n.ts';

const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
interface Credit {
  name: string;
  url: string;
  use: string;
  license: string;
  licenseUrl: string;
}
const models: Credit[] = [
  ['Car Kit', 'car-kit', 'Samochody', 'cars'],
  ['Nature Kit', 'nature-kit', 'Palmy, kaktusy i skały', 'nature'],
  ['City Kit (Suburban) 2.0', 'city-kit-suburban', 'Domy', 'desert/suburban'],
  ['City Kit (Commercial) 2.1', 'city-kit-commercial', 'Sklepy i detale ulic', 'desert/commercial'],
  ['Blaster Kit 2.1', 'blaster-kit', 'Rakieta i mina, po przeróbkach', 'weapons'],
].map(([name, kit, use, folder]) => ({
  name,
  url: `https://kenney.nl/assets/${kit}`,
  use,
  license: 'CC0',
  licenseUrl: `/assets/${folder}/LICENSE.txt`,
}));
const sounds: Credit[] = [
  {
    name: 'Pixel Sprinter, Zane Little Music',
    url: 'https://opengameart.org/content/pixel-sprinter',
    use: 'Muzyka',
    license: 'CC0',
    licenseUrl: CC0,
  },
  {
    name: 'Racing car engine sound loops, domasx2',
    url: 'https://opengameart.org/content/racing-car-engine-sound-loops',
    use: 'Silniki',
    license: 'CC0',
    licenseUrl: CC0,
  },
  {
    name: 'Car tire squeal skid loop, audible-edge (Tom Haigh), edited by qubodup',
    url: 'https://opengameart.org/content/car-tire-squeal-skid-loop',
    use: 'Poślizgi',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
  },
  {
    name: 'Impact Sounds, Kenney',
    url: 'https://kenney.nl/assets/impact-sounds',
    use: 'Zderzenia',
    license: 'CC0',
    licenseUrl: '/assets/audio/SOURCE.md',
  },
  {
    name: 'Sci-fi Sounds, Kenney',
    url: 'https://kenney.nl/assets/sci-fi-sounds',
    use: 'Bronie',
    license: 'CC0',
    licenseUrl: '/assets/audio/SOURCE.md',
  },
];
const list = (credits: Credit[]) =>
  credits
    .map(
      (c) =>
        `<li><a href="${c.url}"><b>${c.name}</b></a><br /><span>${c.use}</span>, <a href="${c.licenseUrl}">${c.license}</a></li>`,
    )
    .join('');

export function creditsPage() {
  document.body.className = 'tv credits-page';
  app.innerHTML = /* HTML */ `${header()}
    <main class="credits-main">
      <section class="credits-side">
        <h1>Licencje</h1>
        <h2>Gra</h2>
        <p>
          <span>Kod gry jest na licencji</span>
          <a href="https://polyformproject.org/licenses/noncommercial/1.0.0"
            >PolyForm Noncommercial 1.0.0</a
          >. <span>Wszystko, co wymieniamy obok, ma własną licencję.</span>
        </p>
        <p>Required Notice: Copyright 2026 Benjamin Rast (https://github.com/dziksu)</p>
        <h2>Obrazy w menu</h2>
        <p>
          Powstały z pomocą AI na podstawie modeli aut z gry. To ilustracje, więc sam wyścig wygląda
          inaczej.
        </p>
        <h2>Nasze części</h2>
        <p>
          Kulę mrozu, cewkę impulsu, zbiorniki nitro i mocowania zrobiliśmy do tej gry. Nic tutaj
          nie pochodzi z Racing Wars.
        </p>
        <a class="button ink wide" href="/">Wróć do gry</a>
      </section>
      <div class="credits-column">
        <section>
          <h2>Modele Kenney</h2>
          <ul>
            ${list(models)}
          </ul>
        </section>
        <section>
          <h2>Czcionki</h2>
          <ul>
            <li><b>Bungee, Space Grotesk</b><br />SIL Open Font License</li>
          </ul>
        </section>
      </div>
      <div class="credits-column">
        <section>
          <h2>Dźwięk</h2>
          <ul>
            ${list(sounds)}
            <li>Nagrania przycięliśmy, wyrównaliśmy ich głośność i zapętliliśmy.</li>
          </ul>
        </section>
        <section>
          <h2>Oprogramowanie</h2>
          <ul>
            <li>
              <a href="https://threejs.org/"><b>Three.js</b></a> <span>grafika 3D, MIT</span>
            </li>
            <li>
              <a href="https://rapier.rs/"><b>Rapier</b></a> <span>fizyka, Apache 2.0</span>
            </li>
            <li>
              <a href="https://socket.io/"><b>Socket.IO</b></a>
              <span>pokoje i połączenia, MIT</span>
            </li>
            <li>
              <a href="https://github.com/soldair/node-qrcode"><b>QRCode</b></a>
              <span>kody QR, MIT</span>
            </li>
            <li>Vite, Express, TypeScript i tsx, licencje w pakietach npm</li>
          </ul>
        </section>
      </div>
    </main>`;
  mountLanguageSwitch(app);
}
