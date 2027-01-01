/** The pop-gun: a red barrel with a cork in it, which springs up out of the vehicle when nothing else can fire (shared/sim/popGun.ts). */
import { Container, Graphics } from 'pixi.js';
import type { Build } from '../../../shared/build.ts';
import { popGunAt } from '../../../shared/sim/popGun.ts';

/** Seconds to come up. */
const RISE = 0.3;

export class PopGunView {
  /** In chassis art units, y down. */
  readonly root = new Container();
  private readonly barrel = new Graphics();
  private up = 0;

  constructor(build: Build, private readonly calm: boolean) {
    this.root.position.copyFrom(popGunAt(build));
    // A spring, squashed between the barrel and what it came out of.
    const stand = new Graphics().poly([0, 4, -9, 12, 9, 18, -9, 24, 9, 30], false).stroke({ color: 0x3b2a1c, width: 9, join: 'round', cap: 'round' }).poly([0, 4, -9, 12, 9, 18, -9, 24, 9, 30], false).stroke({ color: 0xc7cfe2, width: 4, join: 'round', cap: 'round' });
    this.barrel
      .roundRect(58, -10, 20, 20, 7).fill(0xe3b778).stroke({ color: 0x3b2a1c, width: 3 })
      .roundRect(-22, -14, 84, 28, 9).fill(0xe2483d).stroke({ color: 0x3b2a1c, width: 3 })
      .roundRect(50, -17, 12, 34, 4).fill(0xffc928).stroke({ color: 0x3b2a1c, width: 3 })
      .circle(0, 0, 8).fill(0xffc928);
    this.root.addChild(stand, this.barrel);
    this.root.visible = false;
  }

  /** `aim`: where it points, radians anticlockwise from ahead, or null while there's no need of it. */
  update(aim: number | null, dt: number): void {
    this.root.visible = aim !== null;
    if (aim === null) return;
    this.up = this.calm ? 1 : Math.min(1, this.up + dt / RISE);
    // A little too far, and back: it springs up.
    this.root.scale.set(this.up * (1 + 0.35 * Math.sin(this.up * Math.PI)));
    this.barrel.rotation = -aim;
  }
}
