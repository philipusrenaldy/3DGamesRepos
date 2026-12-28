import { BLACKJACK_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { BlackjackHUD } from './BlackjackHUD';
import { BlackjackTable3D } from './BlackjackTable3D';

export function registerBlackjackClient(): void {
  registerClientGame({
    gameId: BLACKJACK_GAME_ID,
    Table3D: BlackjackTable3D,
    TableHUD: BlackjackHUD,
  });
}
