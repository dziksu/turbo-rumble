# Turbo Rumble

A free party racing game for **2 to 8 people** that runs in the browser. Everyone watches one screen on a TV, projector or computer and steers with a phone. Race on three tracks or fight in the arena, where the last car standing wins. There's drifting, five items and a podium at the end of every match. You can also race with a keyboard or add bots. The game is in English, German, Spanish, French and Polish.

The code was written with **OpenAI Codex** (mostly **GPT-6.1 Sol**) and **Claude Code** (**Claude Opus 5.6**). Benjamin Rast set the requirements, directed the design and playtested the game.

**[Play now → turborumble.rastwork.pl](https://turborumble.rastwork.pl/)**

![Turbo Rumble gameplay: cars dodging falling rocks on Sundown Junction, with live standings](docs/gameplay.png)

## Start a game

1. Open the game on the big screen and choose **Race** or **Arena**, then **Create a room**.
2. Scan the QR code with each phone, or type the room code. Phones can be on a different network.
3. The first person in becomes the room admin and picks the track or the arena, the rules and the bots.
4. Everyone taps **I'm ready** and the race starts in five seconds.

| Home page                                                                                  | Room                                                                                          |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| ![Home page with buttons to create a room or join with a code](docs/screenshots/home.webp) | ![Room with a QR code, eight seats, three tracks and race rules](docs/screenshots/lobby.webp) |

**Share** in the room sends an invitation link. People who open it can play on their own device or just watch. Watching doesn't take a seat or give any control over the room. If a player's phone drops out, scanning the code again brings back their car.

### Your phone is the controller

The controller works upright and sideways, and shows the item you're carrying.

![Three phone screens: getting ready, race setup and driving with a Pulse item](docs/screenshots/phones.webp)

![Controller held sideways with two steering buttons and an item button](docs/screenshots/phone-landscape.webp)

## Run locally

Requirements: **Node.js 26.13 or newer** and npm.

```sh
npm ci
npm run dev
```

Open **http://localhost:4317**, create a room and scan the QR code with your phone. For local play, connect the computer and phones to the same Wi-Fi network. Phones use the host's LAN address, not `localhost`.

## How to play

- The gas is always on. Steer left or right, and hold a turn to drift.
- Press both directions to brake. Keep holding once you've stopped to reverse.
- Drive over gold crystals to get an item, stay on the track and keep up with the shared camera. If you fall behind or drop into a hole, you're out until the next round.
- Everyone starts with 5 points. Reach the target first, or be in the lead when the laps run out.
- When two racers remain, time limits are lifted: finish all laps to earn +2 points for first place and +1 for second. Eliminating a rival still ends the round as usual.
- Keyboard: **A/D** or **←/→** to steer, **Space** to use an item, **↓** to brake and hold at a stop to reverse.

| Item   | What it does                                             |
| ------ | -------------------------------------------------------- |
| Nitro  | A burst of speed. The flames burn whoever is behind you. |
| Rocket | Flies straight ahead. A direct hit knocks a car out.     |
| Mine   | Drops behind your car and waits.                         |
| Frost  | Locks a rival's steering for 1.6 seconds.                |
| Pulse  | Shoves away every car near you.                          |

### Tracks

**Sundown Junction** is a canyon with a ravine jump, shown at the top of this page.

| Timber Run                                                                                 | Aloha Inferno                                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| ![Eight cars jumping the river on the forest track](docs/screenshots/race-timber-run.webp) | ![Cars jumping a river of lava with a boulder rolling ahead](docs/screenshots/race-aloha-inferno.webp) |
| Forest, logs and river jumps                                                               | Hawaii, with lava to clear                                                                             |

### Arena

![Eight cars in the arena with a supply crate landing, live standings and a countdown to the next falling ring](docs/screenshots/arena.webp)

**Crusher Coliseum** has no track. Everyone fights on a floor above molten slag, and the last car standing takes the round.

- Ram a rival and they lose their grip and fly the way you hit them. If they go out within four seconds, the knockout is yours.
- Presses, saws, a spinning arm and dropping plates always warn you first. Dodge them, or shove someone else in.
- Drive into a barrel to send it off with a burning fuse. Blue pads throw you into the air and pink bumpers throw you back.
- A supply crate holds three rockets. In the arena rockets turn slightly towards the car you're aiming at.
- The floor falls away ring by ring until only the middle is left.
- A knockout is worth 1 point and the last car standing gets 2. After the chosen number of rounds, 5 by default, the most points win.

### Scores

| After each round                                                                              | At the end of the match                                                                 |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| ![Round summary with points gained and totals for eight players](docs/screenshots/round.webp) | ![Final podium with the winner and the remaining places](docs/screenshots/results.webp) |

## Share the game

The [`press`](press/README.md) folder has everything you need to post about Turbo Rumble or add it to a game directory: an icon, a logo, pictures, screenshots and descriptions in five languages. Copy the text as it is or change it, and link to [turborumble.rastwork.pl](https://turborumble.rastwork.pl/).

[![Green car with a rocket on its roof jumping a river, with the Turbo Rumble logo](press/art/cover-1920x1080.jpg)](press/README.md)

The arena has [its own press kit](press/arena/README.md) with pictures, texts and a gameplay clip.

## Development and hosting

**TypeScript · Three.js · Rapier · Socket.IO · SQLite**

```sh
npm run check                 # types, lint, formatting and tests
npm run build && npm start    # production build and server
```

[Architecture](docs/ARCHITEKTURA.md) · [Docker / Coolify](docs/COOLIFY.md). Run a single server replica; restarting ends active rooms. Completed results are stored in `DATA_DIR/results.sqlite`. The detailed technical docs are currently in Polish.

## Versioned commits and releases

For a commit **and push**, stage only the reviewed files, then run:

```sh
npm run release -- "feat: describe the change"
```

This local command checks the project, records the Conventional Commit, updates the package/lock versions and [changelog](CHANGELOG.md), rebuilds, and pushes a release commit with its `vX.Y.Z` tag. `feat` means minor, breaking changes mean major, and other Conventional Commit types mean patch. The first semantic release is 1.0.0. No release runs in CI or during deployment. Requirements and recovery: [Local releases](docs/RELEASING.md). The menu footer and health endpoint expose the package version.

## License and credits

Original code and documentation: **[PolyForm Noncommercial 1.0.0](LICENSE)**. Free to use, modify and share for noncommercial purposes under the license terms. The license does not grant permission to commercialize the game's code. Keep [NOTICE](NOTICE) when redistributing. This is a source-available project with a commercial-use restriction.

Third-party assets and libraries retain their own licenses; the project's noncommercial restriction does not replace them. Kenney models: **CC0**. Tire-skid recording: **CC BY 3.0**, with attribution required; see the [audio sources](public/assets/audio/SOURCE.md). The racing backgrounds in the menu are AI-generated illustrations, not gameplay screenshots, and the arena one is rendered by the game; see their [provenance](public/assets/cinematics/SOURCE.md). Further credits and licenses are available [in the game](https://turborumble.rastwork.pl/credits) and in `public/assets/`.

**Created by:** Benjamin Rast · [GitHub](https://github.com/dziksu) · [rastwork.pl](https://rastwork.pl/)
