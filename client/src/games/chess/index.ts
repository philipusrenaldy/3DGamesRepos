import { CHESS_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { ChessHUD } from './ChessHUD';
import { ChessTable3D } from './ChessTable3D';

export function registerChessClient(): void {
  registerClientGame({
    gameId: CHESS_GAME_ID,
    Table3D: ChessTable3D,
    TableHUD: ChessHUD,
  });
}
