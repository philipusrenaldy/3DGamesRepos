import { SNAKES_LADDERS_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { SnakesLaddersHUD } from './SnakesLaddersHUD';
import { SnakesLaddersTable3D } from './SnakesLaddersTable3D';

export function registerSnakesLaddersClient(): void {
  registerClientGame({
    gameId: SNAKES_LADDERS_GAME_ID,
    Table3D: SnakesLaddersTable3D,
    TableHUD: SnakesLaddersHUD,
  });
}
