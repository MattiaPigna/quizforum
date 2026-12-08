import type { PluginType } from '../../src/shared/types';
import type { MiniCtx, MiniGame } from './base';
import { HorseRace } from './horse';
import { Penalty } from './penalty';
import { Cups } from './cups';
import { Wheel } from './wheel';
import { Rope } from './rope';
import { Chrono } from './chrono';

export function createMiniGame(type: PluginType, ctx: MiniCtx): MiniGame {
  switch (type) {
    case 'horse': return new HorseRace(ctx);
    case 'penalty': return new Penalty(ctx);
    case 'cups': return new Cups(ctx);
    case 'wheel': return new Wheel(ctx);
    case 'rope': return new Rope(ctx);
    case 'chrono': return new Chrono(ctx);
  }
}

export type { MiniCtx, MiniGame };
