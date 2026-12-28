import { MAHJONG_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { MahjongHUD } from './MahjongHUD';
import { MahjongTable3D } from './MahjongTable3D';

export function registerMahjongClient(): void {
  registerClientGame({
    gameId: MAHJONG_GAME_ID,
    Table3D: MahjongTable3D,
    TableHUD: MahjongHUD,
  });
}
