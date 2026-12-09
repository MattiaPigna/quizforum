import type { PluginType } from '../../src/shared/types';
import type { MiniCtx, MiniGame } from './base';
import { HorseRace } from './horse';
import { Penalty } from './penalty';
import { Cups } from './cups';
import { Wheel } from './wheel';
import { Rope } from './rope';
import { Chrono } from './chrono';
import { Simon } from './simon';
import { Marbles } from './marbles';
import { Auction } from './auction';
import { CardGame } from './cards';
import { Duel } from './duel';
import { Rating } from './rating';
import { Clock, Website } from './screens';
import { SpotDiff } from './spot';
import { MapPin } from './mappin';

export function createMiniGame(type: PluginType, ctx: MiniCtx): MiniGame {
  switch (type) {
    case 'horse': return new HorseRace(ctx);
    case 'penalty': return new Penalty(ctx);
    case 'cups': return new Cups(ctx);
    case 'wheel': return new Wheel(ctx);
    case 'rope': return new Rope(ctx);
    case 'chrono': return new Chrono(ctx);
    case 'simon': return new Simon(ctx);
    case 'marbles': return new Marbles(ctx);
    case 'auction': return new Auction(ctx);
    case 'cards': return new CardGame(ctx);
    case 'duel': return new Duel(ctx);
    case 'rating': return new Rating(ctx);
    case 'clock': return new Clock(ctx);
    case 'website': return new Website(ctx);
    case 'spot': return new SpotDiff(ctx);
    case 'mappin': return new MapPin(ctx);
  }
}

export type { MiniCtx, MiniGame };
