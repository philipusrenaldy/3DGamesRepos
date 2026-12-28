import { CAPSA_BANTING_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { CapsaHUD } from './CapsaHUD';
import { CapsaTable3D } from './CapsaTable3D';

export function registerCapsaBantingClient(): void {
  registerClientGame({
    gameId: CAPSA_BANTING_GAME_ID,
    Table3D: CapsaTable3D,
    TableHUD: CapsaHUD,
  });
}
