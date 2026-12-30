import { COLOR_CARDS_GAME_ID } from '@3dgames/shared';
import { registerClientGame } from '../../core/gameClientRegistry';
import { ColorCardsHUD } from './ColorCardsHUD';
import { ColorCardsTable3D } from './ColorCardsTable3D';

export function registerColorCardsClient(): void {
  registerClientGame({
    gameId: COLOR_CARDS_GAME_ID,
    Table3D: ColorCardsTable3D,
    TableHUD: ColorCardsHUD,
  });
}
