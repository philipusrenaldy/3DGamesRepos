import { POKER_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { PokerHUD } from './PokerHUD';
import { PokerTable3D } from './PokerTable3D';

export function registerPokerClient(): void {
  registerClientGame({
    gameId: POKER_GAME_ID,
    Table3D: PokerTable3D,
    TableHUD: PokerHUD,
  });
}
