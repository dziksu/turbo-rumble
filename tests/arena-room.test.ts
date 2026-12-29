import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { ARENA_VIEW, frameCars } from '../client/arena-camera.ts';
import { createGameServer } from '../server/app.ts';
import { loadConfig } from '../server/config.ts';
import { Arena } from '../shared/arena.ts';
import { DEFAULT_SETTINGS } from '../shared/maps.ts';
import {
  parseGameMode,
  parseHostCommand,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '../shared/protocol.ts';
import type { Match } from '../shared/match.ts';
import { Race, initPhysics } from '../shared/simulation.ts';
import type { Session } from '../shared/types.ts';

await initPhysics();
// The page texts look for a document when they load; a bare one is enough for reading them.
const element = { setAttribute() {}, style: {}, dataset: {} };
Object.assign(globalThis, {
  // Rapier reads its clock from window.performance as soon as a window exists.
  window: { addEventListener() {}, performance },
  location: { pathname: '/', search: '', href: 'http://localhost/' },
  document: {
    documentElement: element,
    querySelector: () => element,
    querySelectorAll: () => [],
    addEventListener() {},
  },
});
const { arenaCall, arenaAlertText, floorText, knockouts } = await import('../client/arena-hud.ts');
type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

test('mode and rounds are validated at the boundary; older clients may leave them out', () => {
  for (const value of ['race', 'arena']) assert.equal(parseGameMode(value), value);
  for (const value of [undefined, null, '', 'ARENA', 'toString', {}, 1])
    assert.equal(parseGameMode(value), null);
  const settings = { mapId: 'desert', lapLimit: 3, winningScore: 20 } as const;
  const parse = (extra: object) =>
    parseHostCommand({ action: 'settings', settings: { ...settings, ...extra } });
  assert.ok(parse({}));
  assert.ok(parse({ mode: 'arena', rounds: 9 }));
  for (const extra of [
    { mode: 'soccer' },
    { mode: null },
    { mode: 'arena', rounds: 0 },
    { mode: 'arena', rounds: 10 },
    { mode: 'arena', rounds: 2.5 },
    { mode: 'arena', rounds: '3' },
  ])
    assert.equal(parse(extra), null, JSON.stringify(extra));
});

test(
  'a room opens in the arena, switches to a race and back, and keeps its drivers',
  { timeout: 20_000 },
  async () => {
    const folder = mkdtempSync(join(tmpdir(), 'turbo-arena-'));
    const server = await createGameServer({
      ...loadConfig({}, []),
      production: true,
      dataDir: folder,
      host: '127.0.0.1',
      port: 0,
    });
    const sockets: GameSocket[] = [];
    try {
      const base = `http://127.0.0.1:${await server.listen()}`;
      const post = (path: string, body: object) =>
        fetch(base + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      const connect = async (session: Session) => {
        const socket: GameSocket = io(base, {
          auth: session,
          reconnection: false,
          transports: ['websocket'],
        });
        sockets.push(socket);
        await new Promise<void>((resolve, reject) => {
          socket.once('connect', resolve);
          socket.once('connect_error', reject);
        });
        return socket;
      };
      const unknown = await post('/api/rooms', { mode: 'soccer' });
      assert.equal(unknown.status, 400);
      assert.equal(server.registry.rooms.size, 0);

      const session = (await (await post('/api/rooms', { mode: 'arena' })).json()) as Session;
      const room = server.registry.rooms.get(session.code)!;
      // A function, because switching the mode replaces the match.
      const match = (): Match => room.race;
      assert.ok(match() instanceof Arena);
      const arena = () => {
        const current = match();
        assert.ok(current instanceof Arena);
        return current;
      };
      const host = await connect(session);
      const joined = (await (
        await post('/api/join', { code: session.code, name: 'Admin' })
      ).json()) as Session;
      const admin = await connect(joined);
      await host.timeout(1500).emitWithAck('host', { action: 'bot' });
      const choose = (mode: 'race' | 'arena', rounds = 3) =>
        admin.timeout(1500).emitWithAck('host', {
          action: 'settings',
          settings: { ...DEFAULT_SETTINGS, mode, rounds },
        });
      assert.equal((await choose('race')).ok, true);
      assert.ok(match() instanceof Race);
      assert.equal(match().cars.size, 2);
      assert.equal(match().adminId, joined.playerId);
      assert.equal((await choose('arena')).ok, true);
      assert.ok(match() instanceof Arena);
      assert.equal(arena().rounds, 3);
      assert.equal(match().cars.get(joined.playerId!)!.name, 'Admin');

      await admin.timeout(1500).emitWithAck('ready', true);
      assert.equal((await host.timeout(1500).emitWithAck('host', { action: 'start' })).ok, true);
      assert.equal(match().phase, 'countdown');
      assert.equal((await choose('race')).ok, false, 'the mode is fixed during a match');
      assert.ok(match() instanceof Arena);
    } finally {
      for (const socket of sockets) socket.disconnect();
      await server.close();
      rmSync(folder, { recursive: true, force: true });
    }
  },
);

test('the screen names the round, the knockouts, the next danger and the survivor', () => {
  const match = new Arena(5, { ...DEFAULT_SETTINGS, mode: 'arena', rounds: 2 });
  match.hazardsEnabled = false;
  for (const [slot, name] of ['Ada', 'Bo'].entries())
    match.addDriver({ id: name, name, slot, bot: false, connected: true, ready: true, wins: 0 });
  assert.equal(arenaCall(match.snapshot('T')), null, 'the lobby stays free of match messages');
  match.start();
  while (match.phase !== 'racing') match.step();
  assert.equal(arenaCall(match.snapshot('T'))?.tone, 'go');
  assert.equal(floorText(match.snapshot('T')), 'Floor drops in 15 s');
  match.credit('Bo', 'Ada');
  match.eliminate('Bo', 'rakieta');
  match.step();
  const state = match.snapshot('T');
  const [ko] = knockouts(state);
  assert.deepEqual([ko.victim.name, ko.by?.name, ko.icon], ['Bo', 'Ada', 'rocket']);
  const call = arenaCall(state);
  assert.deepEqual([call?.tone, call?.title], ['winner', 'Ada']);
  while (match.round === 1) match.step();
  assert.deepEqual(
    [arenaCall(match.snapshot('T'))?.tone, arenaCall(match.snapshot('T'))?.title],
    ['round', 'Round 2'],
  );
  assert.equal(arenaAlertText('saw'), 'Watch out: saw');
});

test('the camera shows every car and never leaves its limits', () => {
  const close = frameCars(
      [
        { x: 0, z: 0 },
        { x: 3, z: 2 },
      ],
      45,
      16 / 9,
    ),
    wide = frameCars(
      [
        { x: -28, z: 0 },
        { x: 28, z: 6 },
      ],
      45,
      16 / 9,
    );
  assert.equal(close.distance, ARENA_VIEW.nearest);
  assert.ok(wide.distance > close.distance && wide.distance <= ARENA_VIEW.farthest);
  assert.ok(Math.abs(wide.target.x) < 0.001);
  assert.ok(frameCars([], 45, 1).distance <= ARENA_VIEW.farthest);
});
