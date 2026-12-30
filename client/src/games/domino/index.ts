import { DOMINO_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { DominoHUD } from './DominoHUD';
import { DominoTable3D } from './DominoTable3D';

export function registerDominoClient(): void {
  registerClientGame({
    gameId: DOMINO_GAME_ID,
    Table3D: DominoTable3D,
    TableHUD: DominoHUD,
  });
}
