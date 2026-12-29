import { LANGUAGES, LANGUAGE_CODES, type Language } from '../../shared/languages.ts';
import { DE } from './de.ts';
import { ES } from './es.ts';
import { FR } from './fr.ts';

// Gettext-style source keys keep Polish templates readable and allow typed runtime messages.
export const EN = {
  Język: 'Language',
  'Ekran pozostaje włączony': 'Screen stays on',
  'Ten ekran nie zgaśnie w trakcie gry.': 'This screen won’t turn off while you play.',
  'Ten ekran może teraz sam zgasnąć.': 'This screen can now turn off on its own.',
  'Przeglądarka nie pozwala utrzymać ekranu włączonego.':
    'The browser won’t let us keep the screen on.',
  'Ochrona przed wygaszaniem wymaga HTTPS i obsługiwanej przeglądarki.':
    'Keeping the screen on requires HTTPS and a supported browser.',
  'Wygaszanie ekranu dozwolone': 'Screen sleep allowed',
  'Przeglądarka nie utrzymuje ekranu włączonego. Kliknij, aby ponowić.':
    'The browser is not keeping the screen on. Click to retry.',
  'Oczekiwanie na utrzymanie ekranu włączonego': 'Waiting to keep the screen on',
  'Wybierz gracza, który jest teraz połączony.': 'Choose a player who is connected now.',
  'Historia zmian': 'Changelog',
  Zakres: 'Period',
  'Zakres statystyk': 'Statistics period',
  'Ostatnie 24 godziny': 'Last 24 hours',
  'Ostatnie 7 dni': 'Last 7 days',
  'Ostatnie 30 dni': 'Last 30 days',
  'Ładowanie danych…': 'Loading…',
  Podsumowanie: 'Overview',
  'Odliczanie, wyścig lub runda': 'In a countdown, race or round',
  'Gracze w czasie': 'Players over time',
  'Brak aktywności w okresie': 'No activity in this period',
  'Brak aktywności': 'No activity',
  'Brak aktywności w wybranym okresie.': 'No activity in the selected period.',
  'Nie udało się odświeżyć danych. Widoczne dane mogą być nieaktualne. Ponowna próba za 15 s.':
    'Could not refresh the data. Displayed data may be outdated. Retrying in 15 s.',
  'Historia maksymalnej liczby graczy online i w rozgrywce':
    'Peak online and playing player history',
  'Liczba graczy w czasie. Luki oznaczają brak zapisanych pomiarów.':
    'Players over time. Gaps indicate missing observations.',
  'Szczyt graczy online według godziny w Warszawie': 'Peak online players by hour in Warsaw',
  'Maksimum graczy online dla każdej godziny w wybranym okresie':
    'Peak online players for each hour in the selected period',
  'brak pomiarów': 'no observations',
  'Statystyki serwera': 'Server activity',
  'Aktywne pokoje': 'Active rooms',
  'Sprawdzanie serwera…': 'Checking server…',
  'Serwer online': 'Server online',
  'Limit pokojów osiągnięty': 'Room limit reached',
  'Statystyki chwilowo niedostępne': 'Live stats temporarily unavailable',
  'Połączeni gracze, bez botów i ekranów hosta.':
    'Connected players, excluding bots and host screens.',
  'Pokoje z połączonym ekranem hosta lub graczem.': 'Rooms with a connected host screen or player.',
  'Utworzone pokoje / limit serwera. Puste pokoje zajmują miejsce do wygaśnięcia.':
    'Created rooms / server limit. Empty rooms occupy a slot until they expire.',
  'Informacje o grze': 'About the game',
  Autor: 'Creator',
  'Profil GitHub': 'GitHub profile',
  Podium: 'Podium',
  'Pozostałe miejsca': 'Other places',
  'Jak grać': 'How to play',
  'Stwórz pokój': 'Create a room',
  'Wstrzymaj animację': 'Pause animation',
  'Wznów animację': 'Resume animation',
  Dołącz: 'Join',
  'Zasoby i licencje': 'Credits and licenses',
  Zamknij: 'Close',
  Podgląd: 'View only',
  Usuń: 'Remove',
  'Usuń bota {name}': 'Remove bot {name}',
  'Nie udało się potwierdzić gotowości. Spróbuj ponownie.':
    'Could not confirm readiness. Please try again.',
  'Zajmij miejsce': 'Take a seat',
  'Łączenie…': 'Connecting…',
  Kierowca: 'Driver',
  'Skręć w lewo': 'Steer left',
  'Skręć w prawo': 'Steer right',
  LEWO: 'LEFT',
  PRAWO: 'RIGHT',
  'Użyj przedmiotu': 'Use item',
  'Zmień pokój': 'Change room',
  'Wracasz w następnej rundzie.': 'You’ll be back next round.',
  Połączono: 'Connected',
  'Pad odłączony': 'Disconnected',
  'Brak połączenia': 'No connection',
  Nitro: 'Nitro',
  'Przyspiesza. Płomień z tyłu spala rywali.':
    'A burst of speed. The flames burn whoever is behind you.',
  Rakieta: 'Rocket',
  'Pocisk do przodu. Trafienie eliminuje.': 'Flies straight ahead. A direct hit knocks a car out.',
  Mina: 'Mine',
  'Pułapka za samochodem': 'Drops behind your car and waits.',
  Mróz: 'Frost',
  'Zamraża sterowanie na 1,6 s. Auto zachowuje prędkość.':
    'Locks a rival’s steering for 1.6 seconds. They keep moving.',
  Impuls: 'Pulse',
  'Odpycha auta wokół ciebie': 'Shoves away every car near you.',
  'Las · kłody i skoki nad rzeką': 'Forest, logs and river jumps',
  'Hawaje · wulkan i rzeki lawy': 'Hawaii, with lava to clear',
  'Zapisywanie…': 'Saving…',
  Okrążenia: 'Laps',
  'Punkty do zwycięstwa': 'Points to win',
  'Nie udało się połączyć z pokojem.': 'Could not connect to the room.',
  'pierwszy gracz': 'The first player',
  'Wróć na stronę główną': 'Back to the home page',
  'Włącz dźwięk': 'Turn sound on',
  'Wycisz dźwięk': 'Mute sound',
  'Pełny ekran': 'Full screen',
  'Zeskanuj, aby dołączyć telefonem': 'Scan to join on your phone',
  '+ Klawiatura': '+ Keyboard',
  'Start wyścigu': 'Start race',
  'Głośność efektów': 'Sound effects volume',
  'Przeglądarka nie udostępniła dźwięku. Spróbuj w aktualnym Chrome, Safari lub Firefox.':
    'Audio is unavailable. Try a current version of Chrome, Safari or Firefox.',
  'Pełny ekran nie jest dostępny w tej przeglądarce.':
    'Full screen is unavailable in this browser.',
  'Utracono połączenie. Próbuję połączyć ponownie.': 'Connection lost. Reconnecting…',
  'Grafika 3D nie mogła wystartować.': 'Could not start the 3D renderer.',
  'Usuń gracza {name}': 'Remove player {name}',
  'Punktacja wyścigu': 'Race standings',
  'Brak przedmiotu': 'No item',
  'Punktacja po rundzie': 'Round scores',
  'Zmiana punktów: {delta}': 'Score change: {delta}',
  'Powrót do lobby za {seconds} s': 'Back to the lobby in {seconds} s',
  Gracz: 'Player',
  Klawiatura: 'Keyboard',
  'Nie udało się uruchomić grafiki 3D.': 'Could not start the 3D renderer.',
  'Włącz akcelerację sprzętową i odśwież stronę w aktualnej przeglądarce.':
    'Enable hardware acceleration and reload in an up-to-date browser.',
  'Część modeli nie została załadowana. Używam pojazdów zastępczych.':
    'Some models could not be loaded. Using fallback vehicles.',
  'Część dekoracji jest niedostępna.': 'Some decorations are unavailable.',
  'Wskakuj do gry': 'Jump into the game',
  'Silniki gotowe': 'Engines ready',
  'Gaz. Chaos. Rewanż.': 'Gas. Chaos. Rematch.',
  'Kolejna runda!': 'Next round!',
  'Remis!': 'It’s a tie!',
  'Nie udało się połączyć z grą.': 'Could not connect to the game.',
  'Brak połączenia z serwerem.': 'No connection to the server.',
  'Pokój jest pełny.': 'The room is full.',
  'Potrzeba co najmniej 2 graczy. Dodaj znajomego lub bota.':
    'At least 2 players are needed. Add a friend or a bot.',
  'Poczekaj, aż gracze będą gotowi.': 'Wait for all players to be ready.',
  'To działanie jest dostępne dla administratora pokoju.': 'Only the room admin can do that.',
  'Nieznane polecenie.': 'Unknown command.',
  'Nie udało się wykonać polecenia.': 'Could not complete the command.',
  'Serwer jest zatrzymywany.': 'The server is shutting down.',
  'Za dużo prób. Poczekaj minutę.': 'Too many attempts. Please wait a minute.',
  'Podaj kod pokoju i nazwę kierowcy.': 'Enter the room code and driver name.',
  'Nieprawidłowy JSON.': 'Invalid JSON.',
  'Błąd serwera.': 'Server error.',
  'Nieznane API.': 'Unknown API endpoint.',
  'Za dużo pokojów. Spróbuj ponownie za minutę.': 'Too many rooms. Try again in a minute.',
  'Nie ma takiego pokoju. Sprawdź kod na ekranie hosta.':
    'There’s no room with that code. Check it on the big screen.',
  'Gra już trwa. Dołącz, gdy host wróci do lobby.':
    'The game has started. Join when the host returns to the lobby.',
  'Wszystkie 8 miejsc jest zajętych.': 'All 8 seats are taken.',
  'Gra już trwa.': 'The game has already started.',
  'Ustawienia zmieniasz przed startem.': 'Change settings before the game starts.',
  'Boty dodajesz w lobby.': 'Add bots in the lobby.',
  'Graczy usuwasz w lobby.': 'Remove players in the lobby.',
  'Nieprawidłowa sesja lub pokój wygasł. Dołącz ponownie.':
    'Invalid session or expired room. Please join again.',
  'Kanion · serpentyny i skok nad wąwozem': 'Canyon with a ravine jump',
  'Ustawienia dźwięku': 'Sound settings',
  Muzyka: 'Music',
  'Głośność muzyki': 'Music volume',
  'Wycisz muzykę': 'Mute music',
  'Włącz muzykę': 'Turn music on',
  'Turbo Rumble, strona główna': 'Turbo Rumble, home page',
  Wypchnij: 'Race your',
  znajomych: 'friends off',
  'z trasy': 'the road',
  'Darmowe wyścigi dla 2 do 8 osób. Wszyscy patrzą na ten ekran i sterują telefonami.':
    'A free racing game for 2 to 8 people. Everyone watches this screen and steers with a phone.',
  'Nie macie pokoju? Otwórz go na telewizorze lub komputerze, żeby wszyscy widzieli.':
    'No room yet? Create one on a TV or computer, where everyone can see it.',
  'Gra działa w przeglądarce, niczego nie instalujesz.':
    'It runs in the browser, so there’s nothing to install.',
  'Masz kod pokoju?': 'Have a room code?',
  Licencje: 'Credits',
  'Kod źródłowy': 'Source code',
  'Gracze online': 'Players online',
  'Otwarte pokoje': 'Rooms open',
  '{rooms} z {limit}': '{rooms} of {limit}',
  Dołączanie: 'Getting in',
  'Otwórz pokój na telewizorze lub komputerze. Reszta skanuje kod QR telefonem albo wpisuje kod pokoju. Kto dołączy pierwszy, wybiera trasę i zasady.':
    'Open a room on a TV or computer. Everyone else scans the QR code with their phone, or types the room code. The first one in picks the track and rules.',
  Jazda: 'Driving',
  'Gaz jest zawsze włączony. Lewo i prawo skręcają, a przytrzymany zakręt wprowadza auto w drift. Puść, żeby odzyskać przyczepność. Oba przyciski naraz hamują. Trzymaj je dalej po zatrzymaniu, a zaczniesz cofać.':
    'The gas is always on. Left and right steer, and holding a turn makes the car drift. Let go to get your grip back. Press both to brake. Keep holding once you’ve stopped and you’ll reverse.',
  Odpadanie: 'Staying in',
  'Zostań za daleko za kamerą albo wpadnij w dziurę, a wracasz dopiero w następnej rundzie.':
    'Fall too far behind the camera or drop into a hole and you’re out until the next round.',
  Wygrana: 'Winning',
  'Każdy zaczyna z 5 punktami. Wygrywa, kto pierwszy dobije do ustalonego progu albo prowadzi po ostatnim okrążeniu.':
    'Everyone starts with 5 points. Reach the target first, or be in the lead when the laps run out.',
  'Co dają złote kryształy': 'What the gold crystals give you',
  'Spójrz na dach auta, żeby zobaczyć, co wiezie.':
    'Look at the roof of a car to see what it’s carrying.',
  'Admin pokoju': 'Room admin',
  'Możesz przekazać pokój każdemu, kto jest połączony. Wyścig trwa dalej.':
    'You can hand it to anyone who’s connected. The race carries on while you do.',
  'Nowy admin': 'New admin',
  'Nikt inny nie jest teraz połączony.': 'Nobody else is connected right now.',
  'Zakończ mecz': 'End match',
  'Przerywa grę wszystkim i wracacie do lobby.':
    'Stops the game for everyone and takes you all back to the lobby.',
  'Przekaż pokój: {name}': 'Make {name} the admin',
  'Ty prowadzisz ten pokój': 'You’re running this room',
  '{name} prowadzi ten pokój': '{name} is running this room',
  'Ten pokój nie ma jeszcze admina': 'This room has no admin yet',
  Trasa: 'Track',
  Zasady: 'Rules',
  Boty: 'Bots',
  '+ Bot': '+ Bot',
  'Ustawienia gry': 'Game setup',
  'Mniej okrążeń': 'Fewer laps',
  'Więcej okrążeń': 'More laps',
  'Niższy próg punktów': 'Fewer points to win',
  'Wyższy próg punktów': 'More points to win',
  '{laps}, do wygranej {points}': '{laps}, first to {points}',
  'Trasa, zasady i boty': 'Track, rules and bots',
  'Zobacz trasę i zasady': 'See the track and rules',
  'Wszyscy od razu widzą zmiany i muszą jeszcze raz potwierdzić gotowość.':
    'Everyone sees your changes right away and has to tap ready again.',
  'Trasę i zasady wybiera {name}.': '{name} picks the track and rules.',
  'Nie ma jeszcze botów.': 'No bots yet.',
  Dźwięk: 'Sound',
  'Silniki i efekty': 'Engines and effects',
  'Wycisz wszystko': 'Mute everything',
  'Gra: Pixel Sprinter, Zane Little': 'Playing: Pixel Sprinter by Zane Little',
  'Ekran nie zgaśnie': 'Screen stays on',
  'Ekran może zgasnąć': 'Screen can turn off',
  Pokój: 'Room',
  'Zeskanuj i graj': 'Scan to join',
  'albo wpisz ten kod na stronie': 'or type this code at',
  'Steruj z tego urządzenia': 'Use this device as a controller',
  'Ładowanie trasy…': 'Loading the track…',
  'Zagraj też': 'Play too',
  Udostępnij: 'Share',
  '{players} z 8 miejsc zajętych': '{players} of 8 seats taken',
  'Gotowi: {ready} z {total}': '{ready} of {total} ready',
  'Gotowi: {ready} z {total}.': '{ready} of {total} ready.',
  'Nikogo tu jeszcze nie ma': 'Nobody here yet',
  'Komplet. Wyścig rusza za 5 sekund.': 'That’s everyone. The race starts in 5 seconds.',
  'Zeskanuj kod telefonem, żeby dołączyć do botów.':
    'Scan the code with your phone to race the bots.',
  'Oglądasz. Wyścig ruszy, gdy wszyscy gracze będą gotowi.':
    'You’re watching. The race starts when all the players are ready.',
  'Zeskanuj kod telefonem albo dodaj bota, żeby mieć z kim jechać.':
    'Scan the code with your phone, or add a bot to race against.',
  'Potrzebny jest jeszcze jeden gracz. Bot też się liczy.':
    'You need one more player. A bot counts too.',
  'Niegotowi: {count}. Potwierdźcie na telefonach.':
    '{count} players aren’t ready. Tap ready on your phone.',
  'Czekamy na: {names}.': 'Waiting for {names}.',
  'Miejsce {number} jest wolne': 'Seat {number} is free',
  Gotowe: 'Ready',
  Czeka: 'Not ready',
  'Cofnij gotowość': 'Undo ready',
  Okrążenie: 'Lap',
  'Uwaga, pada drzewo': 'Watch out: falling tree',
  'Uwaga, pada palma': 'Watch out: falling palm',
  'Uwaga, wali się wieża ciśnień': 'Watch out: water tower collapsing',
  'Uwaga, wali się skała': 'Watch out: rock column collapsing',
  'Uwaga, spadają głazy': 'Watch out: falling rocks',
  'Uwaga, bomby lawowe': 'Watch out: lava bombs',
  'Uwaga, toczą się kłody': 'Watch out: rolling logs',
  'Uwaga, toczy się głaz': 'Watch out: rolling boulder',
  'z {total}': 'of {total}',
  'Runda {round}': 'Round {round}',
  'A i D skręcają, spacja używa przedmiotu, strzałka w dół hamuje':
    'A and D steer, space uses your item, down arrow brakes',
  'Na mecie: {place}': 'Finished, place {place}',
  Odpada: 'Out',
  'Kciuki na przyciski': 'Thumbs on the buttons',
  Pauza: 'Paused',
  'Główny ekran stracił połączenie. Gra ruszy, gdy wróci.':
    'The main screen lost its connection. The game picks up when it’s back.',
  'Koniec rundy {round}': 'Round {round} is over',
  'Najwięcej punktów w tej rundzie: {name}.': '{name} gained the most.',
  'Za chwilę następna runda.': 'The next round starts in a moment.',
  'Za chwilę następna.': 'The next one starts in a moment.',
  'Ta runda': 'This round',
  Razem: 'Total',
  'Zagraj jeszcze raz': 'Play again',
  'Wyjdź z gry': 'Leave the game',
  '{name} wygrywa': '{name} wins',
  '{points} {rounds}.': '{points} {rounds}.',
  '{name} ma {points} mniej.': '{name} was {points} behind.',
  '{name} ma tyle samo punktów.': '{name} finished on the same score.',
  'Klawiatura dodana. Kliknij Gotowe, kiedy chcesz jechać.':
    'Keyboard added. Click Ready when you want to race.',
  'Kto prowadzi?': 'Who’s driving?',
  'Kod z dużego ekranu': 'Code from the big screen',
  'Twój nick': 'Your nickname',
  'Do 18 znaków': 'Up to 18 characters',
  'Po dołączeniu ten telefon staje się twoim padem.':
    'Once you’re in, this phone is your controller.',
  'Zagraj na telefonie': 'Play on your phone',
  'Skieruj aparat na kod, a otworzy się pad.':
    'Point your camera at the code and the controller opens.',
  'Zaproszenie do pokoju': 'You’ve been invited to room',
  'Zagraj na tym urządzeniu': 'Play on this device',
  'Tylko oglądaj': 'Just watch',
  'Spróbuj ponownie': 'Try again',
  'Przejdź na stronę główną': 'Go to the home page',
  'Nie ma już wolnych miejsc. Możesz oglądać albo wrócić do swojego auta.':
    'All the seats are taken. You can watch, or go back to your own car.',
  'Gra już trwa. Możesz oglądać albo wrócić do swojego auta. Nowe osoby dołączą po meczu.':
    'The game is already on. You can watch, or go back to your own car. New players can join after the match.',
  'Najpierw wybierzesz nick. Jeśli to twój powrót do pokoju, odzyskasz swoje auto.':
    'You’ll pick a nickname first. If you’ve already been in this room, you’ll get your old car back.',
  'Łączę z pokojem…': 'Connecting to the room…',
  'Prowadzisz pokój {code}': 'You run room {code}',
  'Pokój {code}': 'Room {code}',
  'Mogę jechać': 'I’m ready',
  'Dotknij, żeby cofnąć': 'Tap to undo',
  'Dotknij, kiedy chcesz ruszać': 'Tap when you want to race',
  'Okrążenie {lap} z {total}, runda {round}': 'Lap {lap} of {total}, round {round}',
  'Zamrożenie. Przez chwilę nie skręcisz.': 'You’re frozen. You can’t steer for a second or so.',
  'Przytrzymaj zakręt, żeby driftować. Obie strzałki hamują.':
    'Hold a turn to drift. Press both arrows to brake.',
  'Przejedź przez złoty kryształ, żeby dostać przedmiot.':
    'Drive over a gold crystal to get an item.',
  'Jeszcze nic': 'No item yet',
  'Użyj: {item}': 'Use {item}',
  'Usunięto cię z pokoju albo ten pad jest otwarty w innym oknie.':
    'You were removed from the room, or this controller is open in another window.',
  'Brak sygnału': 'No signal',
  'Próbujemy cię połączyć. Sprawdź internet.':
    'Trying to get you back in. Check your internet connection.',
  'Kciuki na strzałki': 'Thumbs on the arrows',
  'Czekamy, aż wróci główny ekran.': 'Waiting for the main screen to come back.',
  '1. miejsce': '1st place',
  '2. miejsce': '2nd place',
  'Jesteś na mecie. Czekamy na drugie auto.': 'You crossed the line. Waiting for one more car.',
  'Jesteś na mecie.': 'You crossed the line.',
  Bum: 'Boom',
  'Odpadasz. Wracasz w następnej rundzie.': 'You’re out. You’ll be back next round.',
  'Turbo Rumble robi': 'Turbo Rumble was made by',
  'Kod jest na GitHubie': 'The code is on GitHub',
  'Możesz go czytać, zmieniać i udostępniać, byle nie komercyjnie.':
    'You can read it, change it and share it, as long as it’s not for commercial use.',
  'Otwórz repozytorium': 'Open the repository',
  Gra: 'The game',
  'Kod gry jest na licencji': 'The code is under',
  'Wszystko, co wymieniamy obok, ma własną licencję.':
    'Everything else listed here keeps its own license.',
  'Obrazy w menu': 'Menu pictures',
  'Powstały z pomocą AI na podstawie modeli aut z gry. To ilustracje, więc sam wyścig wygląda inaczej.':
    'Made with AI, using the game’s own car models as reference. They’re illustrations, so the race itself looks different.',
  'Nasze części': 'Our own parts',
  'Kulę mrozu, cewkę impulsu, zbiorniki nitro i mocowania zrobiliśmy do tej gry. Nic tutaj nie pochodzi z Racing Wars.':
    'We built the frost charge, pulse coil, nitro tanks and mounts for this game. Nothing here comes from Racing Wars.',
  'Wróć do gry': 'Back to the game',
  'Modele Kenney': 'Models by Kenney',
  Samochody: 'Cars',
  'Palmy, kaktusy i skały': 'Palms, cacti and rocks',
  Domy: 'Houses',
  'Sklepy i detale ulic': 'Shops and street details',
  'Rakieta i mina, po przeróbkach': 'Rocket and mine, adapted',
  Czcionki: 'Fonts',
  Silniki: 'Engines',
  Poślizgi: 'Skids',
  Zderzenia: 'Crashes',
  Bronie: 'Weapons',
  'Nagrania przycięliśmy, wyrównaliśmy ich głośność i zapętliliśmy.':
    'We trimmed the recordings, evened out the volume and made them loop.',
  Oprogramowanie: 'Software',
  'grafika 3D, MIT': '3D graphics, MIT',
  'fizyka, Apache 2.0': 'physics, Apache 2.0',
  'pokoje i połączenia, MIT': 'rooms and connections, MIT',
  'kody QR, MIT': 'QR codes, MIT',
  'Vite, Express, TypeScript i tsx, licencje w pakietach npm':
    'Vite, Express, TypeScript and tsx, licenses in their npm packages',
  'Kto teraz gra': 'Who’s playing',
  'Teraz online': 'Online now',
  'Osoby z połączonym telefonem': 'People with a phone connected',
  'Teraz w wyścigu': 'Racing now',
  'Najwięcej w tym okresie': 'Most in this period',
  'Najwięcej w historii': 'Most ever',
  'W wyścigu': 'Racing',
  'Najbardziej ruchliwe godziny, czas warszawski': 'Busiest hours, Warsaw time',
  'Najbardziej ruchliwe chwile': 'Busiest moments',
  Czas: 'Time',
  Pokoje: 'Rooms',
  'To najwyższe liczby z każdego przedziału czasu, więc nie muszą pochodzić z tej samej sekundy. Przerwa na wykresie oznacza brak pomiarów.':
    'These are the highest numbers in each time slot, so they may not all fall in the same second. A gap in a chart means nothing was recorded.',
  'Liczymy od {date}, bez botów i ekranów telewizorów. Zapisujemy tylko liczby i czas, na 90 dni. Rekord zostaje na stałe.':
    'Counting since {date}. Bots and TV screens aren’t counted. We store only counts and times, for 90 days. The all-time record stays.',
  'Stan na {date}, odświeżany co 15 s': 'Updated {date}, refreshes every 15 s',
  '{date}, online: {online}, w wyścigu: {playing}': '{date}, online: {online}, racing: {playing}',
  'Online: {count}': 'Online: {count}',
  'Nieznany tryb gry.': 'Unknown game mode.',
  'Tryb gry': 'Game mode',
  Wyścig: 'Race',
  'Trzy trasy': 'Three tracks',
  Arena: 'Arena',
  'Ostatnie auto wygrywa': 'Last car standing',
  'Arena · walka do ostatniego auta': 'Arena, last car standing',
  Zrzuć: 'Knock your',
  kumpli: 'friends off',
  'z areny': 'the arena',
  'Ostatnie auto na arenie bierze rundę. Podłoga spada kawałek po kawałku, z góry lecą stemple, a wy macie rakiety.':
    'Last car on the floor takes the round. The floor drops away piece by piece, presses slam down, and you’ve all got rockets.',
  Rundy: 'Rounds',
  'Mniej rund': 'Fewer rounds',
  'Więcej rund': 'More rounds',
  '{rounds}, wygrywa najwięcej punktów': '{rounds}, most points wins',
  'Start walki': 'Start the fight',
  'Komplet. Walka rusza za 5 sekund.': 'That’s everyone. The fight starts in 5 seconds.',
  'Oglądasz. Walka ruszy, gdy wszyscy gracze będą gotowi.':
    'You’re watching. The fight starts when all the players are ready.',
  Runda: 'Round',
  'Runda {round} z {total}': 'Round {round} of {total}',
  'Ostatni na arenie wygrywa': 'Last one on the floor wins',
  'Zostaje na arenie. Plus 2 punkty.': 'Last car standing. Plus 2 points.',
  'Nikt nie został na arenie.': 'Nobody made it.',
  'Uwaga, stempel': 'Watch out: press coming down',
  'Uwaga, piła': 'Watch out: saw',
  'Uwaga, ramię się kręci': 'Watch out: spinning arm',
  'Zrzut. Trzy rakiety w skrzyni': 'Supply drop: three rockets inside',
  'Zewnętrzny pierścień spada': 'The outer ring is falling',
  'Uwaga, płyty znikają': 'Watch out: floor plates dropping',
  'Został tylko środek': 'Only the middle is left',
  'Podłoga spada za {seconds} s': 'Floor drops in {seconds} s',
  eliminuje: 'knocks out',
  'Punktacja areny': 'Arena standings',
  Nokauty: 'Knockouts',
  '{name} cię wyrzuca. Wracasz w następnej rundzie.':
    '{name} knocked you out. You’ll be back next round.',
  'Zostajesz na arenie. Plus 2 punkty.': 'You’re the last one standing. Plus 2 points.',
  'Spychaj, strzelaj i nie spadnij.': 'Shove, shoot and don’t fall off.',
  'Walczycie o rundy na podłodze, która się rozpada. Taranuj rywali, wpychaj ich pod stemple i piły, kopnij w nich beczkę. Punkt za każdy nokaut, dwa dla ostatniego auta.':
    'You fight for rounds on a floor that falls apart. Ram your rivals, shove them under presses and saws, or kick a barrel at them. One point per knockout, two for the last car standing.',
} as const;
export type Message = keyof typeof EN;
/** Polish has no dictionary: the source keys are the Polish text. */
const DICTIONARIES: Partial<Record<Language, Readonly<Record<Message, string>>>> = {
  en: EN,
  de: DE,
  es: ES,
  fr: FR,
};
export const languageLocale = (language: Language) => LANGUAGES[language].locale;
export type Values = Readonly<Record<string, string | number>>;
/** English unless a supported language was chosen. */
export function parseLanguage(value: unknown): Language {
  return LANGUAGE_CODES.find((code) => code === value) ?? 'en';
}
export function translate(message: string, language: Language, values: Values = {}): string {
  const dictionary = DICTIONARIES[language];
  const template =
    dictionary && Object.hasOwn(dictionary, message) ? dictionary[message as Message] : message;
  // Replacements are inserted once: names containing braces must remain literal.
  return template.replace(/\{(\w+)\}/g, (token, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
}

const COUNTS = {
  points: {
    en: { one: '{n} point', other: '{n} points' },
    de: { one: '{n} Punkt', other: '{n} Punkte' },
    es: { one: '{n} punto', other: '{n} puntos' },
    fr: { one: '{n} point', other: '{n} points' },
    pl: { one: '{n} punkt', few: '{n} punkty', other: '{n} punktów' },
  },
  laps: {
    en: { one: '{n} lap', other: '{n} laps' },
    de: { one: '{n} Runde', other: '{n} Runden' },
    es: { one: '{n} vuelta', other: '{n} vueltas' },
    fr: { one: '{n} tour', other: '{n} tours' },
    pl: { one: '{n} okrążenie', few: '{n} okrążenia', other: '{n} okrążeń' },
  },
  rounds: {
    en: { one: '{n} round', other: '{n} rounds' },
    de: { one: '{n} Lauf', other: '{n} Läufe' },
    es: { one: '{n} ronda', other: '{n} rondas' },
    fr: { one: '{n} manche', other: '{n} manches' },
    pl: { one: '{n} runda', few: '{n} rundy', other: '{n} rund' },
  },
  inRounds: {
    en: { one: 'in {n} round', other: 'in {n} rounds' },
    de: { one: 'in {n} Lauf', other: 'in {n} Läufen' },
    es: { one: 'en {n} ronda', other: 'en {n} rondas' },
    fr: { one: 'en {n} manche', other: 'en {n} manches' },
    pl: { one: 'w {n} rundzie', other: 'w {n} rundach' },
  },
} satisfies Record<
  string,
  Record<Language, Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }>
>;
export type CountKind = keyof typeof COUNTS;
export function countText(kind: CountKind, value: number, language: Language) {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string } =
    COUNTS[kind][language];
  const rule = new Intl.PluralRules(languageLocale(language)).select(value);
  return (forms[rule] ?? forms.other).replace('{n}', String(value));
}
