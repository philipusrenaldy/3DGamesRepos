import { OTHELLO_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { OthelloHUD } from './OthelloHUD';
import { OthelloTable3D } from './OthelloTable3D';

export function registerOthelloClient(): void {
  registerClientGame({
    gameId: OTHELLO_GAME_ID,
    Table3D: OthelloTable3D,
    TableHUD: OthelloHUD,
  });
}
