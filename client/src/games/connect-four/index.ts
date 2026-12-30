import { CONNECT_FOUR_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { ConnectFourHUD } from './ConnectFourHUD';
import { ConnectFourTable3D } from './ConnectFourTable3D';

export function registerConnectFourClient(): void {
  registerClientGame({
    gameId: CONNECT_FOUR_GAME_ID,
    Table3D: ConnectFourTable3D,
    TableHUD: ConnectFourHUD,
  });
}
