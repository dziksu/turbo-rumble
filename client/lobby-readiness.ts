import type { CarState } from '../shared/types.ts';

type LobbyDriver = Pick<CarState, 'bot' | 'connected' | 'ready'>;

export function playerReadiness(car: LobbyDriver) {
  if (car.bot) return 'bot';
  if (!car.connected) return 'disconnected';
  return car.ready ? 'ready' : 'waiting';
}

export function lobbyReadiness(cars: readonly LobbyDriver[]) {
  const humans = cars.filter((car) => !car.bot);
  return {
    ready: humans.filter((car) => playerReadiness(car) === 'ready').length,
    total: humans.length,
  };
}

/** Names of the people holding up the start, including anyone who lost their connection. */
export function waitingFor(cars: readonly (LobbyDriver & Pick<CarState, 'name'>)[]) {
  return cars.filter((car) => !car.bot && playerReadiness(car) !== 'ready').map((car) => car.name);
}
