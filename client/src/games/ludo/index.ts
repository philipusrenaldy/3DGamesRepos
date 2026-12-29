import { LUDO_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { LudoHUD } from './LudoHUD';
import { LudoTable3D } from './LudoTable3D';

export function registerLudoClient(): void {
  registerClientGame({
    gameId: LUDO_GAME_ID,
    Table3D: LudoTable3D,
    TableHUD: LudoHUD,
  });
}
