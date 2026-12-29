import { LANGUAGES, LANGUAGE_CODES, type Language } from './languages.ts';

export const SITE_URL = 'https://turborumble.rastwork.pl';
export const SOCIAL_IMAGE_PATH = '/social/turbo-rumble-share-2.jpg';

type Page = 'home' | 'author' | 'credits' | 'stats' | 'private' | 'missing';
type Copy = Record<Page, { title: string; description: string }> & { imageAlt: string };
const copy: Record<Language, Copy> = {
  en: {
    home: {
      title: 'Turbo Rumble: free racing game for 2 to 8 players',
      description:
        'Put the race on a TV or computer and steer with your phones. Three tracks, an arena, rockets and trees that fall on the road. Free in your browser.',
    },
    author: {
      title: 'Benjamin Rast, creator of Turbo Rumble',
      description:
        'Benjamin Rast made Turbo Rumble. Here you’ll find his GitHub profile, website and the game’s source code.',
    },
    credits: {
      title: 'Turbo Rumble: credits and licenses',
      description:
        'Who made the models, music and sounds in Turbo Rumble, and which licenses cover them and the game’s code.',
    },
    stats: {
      title: 'Turbo Rumble: who’s playing',
      description: 'How many people are playing Turbo Rumble now, and when it gets busy.',
    },
    private: {
      title: 'Come race in Turbo Rumble',
      description: 'Open the link to drive with your phone, or just watch.',
    },
    missing: {
      title: 'Turbo Rumble: page not found',
      description: 'There’s nothing at this address. The game is on the home page.',
    },
    imageAlt:
      'Low-poly cars racing past an explosion, next to the words Race your friends off the road and the Turbo Rumble logo.',
  },
  de: {
    home: {
      title: 'Turbo Rumble: kostenloses Rennspiel für 2 bis 8 Leute',
      description:
        'Das Rennen läuft auf dem Fernseher oder Computer, gelenkt wird mit dem Handy. Drei Strecken, eine Arena, Raketen und umstürzende Bäume. Kostenlos im Browser.',
    },
    author: {
      title: 'Benjamin Rast, Autor von Turbo Rumble',
      description:
        'Benjamin Rast hat Turbo Rumble gemacht. Hier findest du GitHub-Profil, Website und den Quellcode des Spiels.',
    },
    credits: {
      title: 'Turbo Rumble: Quellen und Lizenzen',
      description:
        'Von wem die Modelle, die Musik und die Geräusche in Turbo Rumble stammen und unter welchen Lizenzen sie und der Code stehen.',
    },
    stats: {
      title: 'Turbo Rumble: wer gerade spielt',
      description: 'Wie viele Leute gerade Turbo Rumble spielen und wann am meisten los ist.',
    },
    private: {
      title: 'Fahr mit bei Turbo Rumble',
      description: 'Öffne den Link, um mit dem Handy zu fahren oder nur zuzuschauen.',
    },
    missing: {
      title: 'Turbo Rumble: Seite nicht gefunden',
      description: 'Unter dieser Adresse gibt es nichts. Das Spiel findest du auf der Startseite.',
    },
    imageAlt:
      'Low-Poly-Autos vor einer Explosion, daneben das Logo von Turbo Rumble und der Text Race your friends off the road.',
  },
  es: {
    home: {
      title: 'Turbo Rumble: juego de carreras gratis para 2 a 8 personas',
      description:
        'La carrera se ve en la tele o el ordenador y se conduce con el móvil. Tres pistas, una arena, cohetes y árboles que caen en la carretera. Gratis en el navegador.',
    },
    author: {
      title: 'Benjamin Rast, autor de Turbo Rumble',
      description:
        'Benjamin Rast hizo Turbo Rumble. Aquí tienes su perfil de GitHub, su web y el código fuente del juego.',
    },
    credits: {
      title: 'Turbo Rumble: créditos y licencias',
      description:
        'Quién hizo los modelos, la música y los sonidos de Turbo Rumble, y qué licencias tienen ellos y el código del juego.',
    },
    stats: {
      title: 'Turbo Rumble: quién está jugando',
      description: 'Cuánta gente juega ahora a Turbo Rumble y a qué horas hay más.',
    },
    private: {
      title: 'Ven a correr en Turbo Rumble',
      description: 'Abre el enlace para conducir con el móvil o solo mirar.',
    },
    missing: {
      title: 'Turbo Rumble: página no encontrada',
      description: 'En esta dirección no hay nada. El juego está en la página de inicio.',
    },
    imageAlt:
      'Coches low poly delante de una explosión, junto al logo de Turbo Rumble y el texto Race your friends off the road.',
  },
  fr: {
    home: {
      title: 'Turbo Rumble\u00a0: jeu de course gratuit pour 2 à 8 personnes',
      description:
        'La course s’affiche sur la télé ou l’ordinateur et se joue avec les téléphones. Trois pistes, une arène, des roquettes et des arbres qui tombent. Gratuit, dans le navigateur.',
    },
    author: {
      title: 'Benjamin Rast, auteur de Turbo Rumble',
      description:
        'Benjamin Rast a créé Turbo Rumble. Voici son profil GitHub, son site et le code source du jeu.',
    },
    credits: {
      title: 'Turbo Rumble\u00a0: crédits et licences',
      description:
        'Qui a fait les modèles, la musique et les sons de Turbo Rumble, et quelles licences les couvrent, eux et le code du jeu.',
    },
    stats: {
      title: 'Turbo Rumble\u00a0: qui joue en ce moment',
      description: 'Combien de personnes jouent à Turbo Rumble, et à quelles heures.',
    },
    private: {
      title: 'Viens faire la course dans Turbo Rumble',
      description: 'Ouvre le lien pour conduire avec ton téléphone, ou juste regarder.',
    },
    missing: {
      title: 'Turbo Rumble\u00a0: page introuvable',
      description: 'Il n’y a rien à cette adresse. Le jeu est sur la page d’accueil.',
    },
    imageAlt:
      'Voitures low poly devant une explosion, à côté du logo Turbo Rumble et du texte Race your friends off the road.',
  },
  pl: {
    home: {
      title: 'Turbo Rumble: darmowe wyścigi dla 2 do 8 graczy',
      description:
        'Wyścig leci na telewizorze albo komputerze, a sterujecie telefonami. Trzy trasy, arena, rakiety i drzewa, które walą się na drogę. Za darmo w przeglądarce.',
    },
    author: {
      title: 'Benjamin Rast, autor Turbo Rumble',
      description:
        'Benjamin Rast zrobił Turbo Rumble. Tu znajdziesz jego profil na GitHubie, stronę i kod źródłowy gry.',
    },
    credits: {
      title: 'Turbo Rumble: zasoby i licencje',
      description:
        'Kto zrobił modele, muzykę i dźwięki w Turbo Rumble oraz na jakich licencjach są one i kod gry.',
    },
    stats: {
      title: 'Turbo Rumble: kto teraz gra',
      description: 'Ile osób gra teraz w Turbo Rumble i o jakich porach jest najwięcej ludzi.',
    },
    private: {
      title: 'Wpadaj na wyścig w Turbo Rumble',
      description: 'Otwórz link, żeby jechać z telefonu albo tylko popatrzeć.',
    },
    missing: {
      title: 'Turbo Rumble: nie ma takiej strony',
      description: 'Pod tym adresem nic nie ma. Gra czeka na stronie głównej.',
    },
    imageAlt:
      'Samochody low poly na tle wybuchu, obok logo Turbo Rumble i napis Race your friends off the road.',
  },
};

export function pageMetadata(pathname: string, language: Language = 'en', origin = SITE_URL) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page: Page =
    path === '/'
      ? 'home'
      : path === '/author'
        ? 'author'
        : path === '/credits'
          ? 'credits'
          : path === '/stats'
            ? 'stats'
            : path === '/join' ||
                path.startsWith('/host/') ||
                path.startsWith('/room/') ||
                path.startsWith('/watch/')
              ? 'private'
              : 'missing';
  const indexable = page === 'home' || page === 'author' || page === 'credits';
  // An invitation must unfurl as itself: link previews follow og:url and canonical. The room code
  // of /join lives in the query, which is not known here, so that page declares no address.
  const ownAddress = indexable || page === 'private';
  return {
    ...copy[language][page],
    page,
    indexable,
    robots: indexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow',
    canonical: new URL(ownAddress ? path : '/', origin).href,
    declaresAddress: path !== '/join',
    image: new URL(SOCIAL_IMAGE_PATH, origin).href,
    imageAlt: copy[language].imageAlt,
    locale: LANGUAGES[language].og,
  };
}

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function staticContent(page: ReturnType<typeof pageMetadata>['page']) {
  if (page === 'home')
    return `<main class="html-fallback"><h1>Turbo Rumble: free racing game for 2 to 8 players</h1><p>Put the race on a computer or TV and use your phones as controllers. The game runs in the browser and costs nothing. You can also drive with a keyboard or add bots.</p><h2>How to start</h2><p>Create a room on the big screen, then scan its QR code or type the room code on each phone. The phones can be on different networks.</p><h2>Tracks and items</h2><p>There are three tracks: Sundown Junction, Timber Run and Aloha Inferno. Trees fall, rocks roll and water towers collapse while you race. The car accelerates by itself. You steer, drift, brake and use rockets, mines, frost, pulse and nitro.</p><noscript><p>Enable JavaScript to create a room or join a game.</p></noscript><nav><a href="/author">Creator</a> · <a href="/credits">Credits &amp; licenses</a> · <a href="https://github.com/dziksu/turbo-rumble">Source code on GitHub</a></nav></main>`;
  if (page === 'author')
    return '<main class="html-fallback"><h1>Benjamin Rast, creator of Turbo Rumble</h1><p><a href="https://github.com/dziksu">GitHub: @dziksu</a> · <a href="https://rastwork.pl/">Creator’s website</a></p><p><a href="https://github.com/dziksu/turbo-rumble">Turbo Rumble source code</a> is available under PolyForm Noncommercial 1.0.0.</p><a href="/">Play Turbo Rumble</a></main>';
  if (page === 'credits')
    return '<main class="html-fallback"><h1>Turbo Rumble: credits and licenses</h1><p>Original game code: <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">PolyForm Noncommercial 1.0.0</a>. Third-party resources retain their own licenses.</p><p>Kenney models are CC0. The tire-skid recording by audible-edge (Tom Haigh), edited by qubodup, is CC BY 3.0. <a href="/assets/audio/SOURCE.md">Audio credits and changes</a>. Three.js and Socket.IO are MIT; Rapier is Apache 2.0; Bungee and Space Grotesk use SIL OFL.</p><p>Menu illustrations were generated with AI using the game’s models as references. <a href="/assets/cinematics/SOURCE.md">Illustration provenance</a>.</p><noscript><p>Enable JavaScript to view the full interactive credits page.</p></noscript><a href="/">Play Turbo Rumble</a></main>';
  if (page === 'stats')
    return '<main class="html-fallback"><h1>Player activity</h1><p>Enable JavaScript to view aggregate data and charts.</p></main>';
  if (page === 'private')
    return '<main class="html-fallback"><h1>Turbo Rumble</h1><p>Enable JavaScript to host or join a game.</p><a href="/">Back to home</a></main>';
  return '<main class="html-fallback"><h1>Page not found</h1><a href="/">Play Turbo Rumble</a></main>';
}

export function renderPageHtml(html: string, pathname = '/', origin = SITE_URL) {
  const meta = pageMetadata(pathname, 'en', origin);
  const tag = (attribute: 'name' | 'property', key: string, content: string) =>
    `<meta ${attribute}="${key}" content="${escape(content)}" />`;
  const tags = [
    `<title>${escape(meta.title)}</title>`,
    tag('name', 'description', meta.description),
    tag('name', 'robots', meta.robots),
    ...(meta.declaresAddress
      ? [
          `<link rel="canonical" href="${escape(meta.canonical)}" />`,
          tag('property', 'og:url', meta.canonical),
        ]
      : []),
    tag('property', 'og:type', 'website'),
    tag('property', 'og:site_name', 'Turbo Rumble'),
    tag('property', 'og:title', meta.title),
    tag('property', 'og:description', meta.description),
    tag('property', 'og:locale', meta.locale),
    ...LANGUAGE_CODES.filter((code) => code !== 'en').map((code) =>
      tag('property', 'og:locale:alternate', LANGUAGES[code].og),
    ),
    tag('property', 'og:image', meta.image),
    tag('property', 'og:image:secure_url', meta.image),
    tag('property', 'og:image:type', 'image/jpeg'),
    tag('property', 'og:image:width', '1200'),
    tag('property', 'og:image:height', '630'),
    tag('property', 'og:image:alt', meta.imageAlt),
    tag('name', 'twitter:card', 'summary_large_image'),
    tag('name', 'twitter:title', meta.title),
    tag('name', 'twitter:description', meta.description),
    tag('name', 'twitter:image', meta.image),
    tag('name', 'twitter:image:alt', meta.imageAlt),
  ];
  if (meta.page === 'home') {
    const schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': `${meta.canonical}#website`,
          url: meta.canonical,
          name: 'Turbo Rumble',
          inLanguage: LANGUAGE_CODES,
        },
        {
          '@type': 'VideoGame',
          '@id': `${meta.canonical}#game`,
          name: 'Turbo Rumble',
          url: meta.canonical,
          description: meta.description,
          image: meta.image,
          genre: ['Racing', 'Party game'],
          gamePlatform: 'Web browser',
          playMode: 'https://schema.org/MultiPlayer',
          numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 8 },
          inLanguage: LANGUAGE_CODES,
          isAccessibleForFree: true,
          author: { '@type': 'Person', name: 'Benjamin Rast', url: 'https://rastwork.pl/' },
          license: 'https://polyformproject.org/licenses/noncommercial/1.0.0',
        },
      ],
    };
    tags.push(
      `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`,
    );
  }
  return html
    .replace(
      /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,
      `<!-- seo:start -->\n${tags.join('\n')}\n<!-- seo:end -->`,
    )
    .replace(
      /<!-- static-content:start -->[\s\S]*?<!-- static-content:end -->/,
      `<!-- static-content:start -->${staticContent(meta.page)}<!-- static-content:end -->`,
    );
}
