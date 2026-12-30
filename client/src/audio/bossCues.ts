/**
 * The bosses' sounds. They borrow the robots', deeper: Clankosaurus until he
 * gets a voice of his own (Stage 88), and Big Grudge with an engine's growl
 * and a different sound for each warning, so you can hear what's coming.
 */
import type { ExploreEvent } from '../../../shared/sim/exploreRun.ts';
import type { BossAttack, BossKind } from '../../../shared/sim/boss/index.ts';
import type { Cue, Point } from './cues.ts';

export function bossCues(event: ExploreEvent, boss: BossKind = 'clankosaurus'): Cue[] {
  return (boss === 'big-grudge' ? grudgeCues(event) : null) ?? anyBossCues(event);
}

const onTheGround = ({ x }: { x: number }): Point => ({ x, y: 0 });

function anyBossCues(event: ExploreEvent): Cue[] {
  switch (event.type) {
    case 'bossWarning':
      return [{ sound: 'warning', pitch: 0.6 }];
    case 'bossSpat':
      return [{ sound: 'cannon', pitch: 0.6 }];
    case 'lumpLanded':
      return [{ sound: 'thud', at: event }];
    case 'bossStomped':
    case 'bossLanded':
      return [{ sound: 'stomp', at: onTheGround(event), pitch: 0.75 }];
    case 'bossCrashed':
      return [{ sound: 'crash', at: onTheGround(event), pitch: 0.7 }];
    case 'shieldBroke':
      return [{ sound: 'crash', at: event }];
    case 'bossDefeated':
      return [{ sound: 'explosion', at: onTheGround(event), pitch: 0.8 }];
    default:
      return [];
  }
}

/** What goes with the two notes of "look out": engine revs, springs creaking down, wheels in the dirt, steel, and gas. */
const GRUDGE_WARNINGS: Partial<Record<BossAttack, Cue>> = {
  charge: { sound: 'fenceUp', pitch: 0.55 },
  pounce: { sound: 'stomp', pitch: 1.4, gain: 0.6 },
  spit: { sound: 'rocket', pitch: 0.6 },
  snap: { sound: 'ting', pitch: 0.6 },
  flame: { sound: 'launch', pitch: 0.6 },
};

/** Only where he differs from any other boss. */
function grudgeCues(event: ExploreEvent): Cue[] | null {
  switch (event.type) {
    case 'bossWarning': {
      const own = GRUDGE_WARNINGS[event.attack];
      return [{ sound: 'warning', pitch: 0.7 }, ...(own ? [own] : [])];
    }
    case 'bossSnapped':
      return [{ sound: 'chomp', at: onTheGround(event), pitch: 0.7 }];
    case 'bossFlamed':
      return [{ sound: 'blast', at: onTheGround(event), pitch: 0.8 }, { sound: 'rocket', at: onTheGround(event), pitch: 0.7 }];
    case 'shieldBroke':
      // A bang, and the air rushing out.
      return [{ sound: 'robotPop', at: event, pitch: 1.2 }, { sound: 'launch', at: event, pitch: 1.4, gain: 0.7 }];
    case 'shieldClosed':
      return [{ sound: 'pump' }];
    default:
      return null;
  }
}
