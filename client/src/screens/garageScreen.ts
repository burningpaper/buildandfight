/**
 * The garage (spec §6, reference/1-garage.png): the vehicle on the left, the
 * parts tray on the right, one big yellow button.
 *
 * Tap a part, then tap a glowing mount, or drag the part onto the mount.
 * Yellow plus: empty mount. Dark plus: swap. Minus: take it off.
 * Every change goes through shared/rules/build.ts and is saved straight away.
 *
 * A Car / Helicopter / Walker switch picks the vehicle. Each keeps its own
 * parts and paint: what you do to one never touches the others. The walker is
 * locked until its chest has been found.
 *
 * A vehicle takes two kinds of weapon. With a third in hand, the garage says
 * so, offers to take off either of the two, and lights up only the places
 * where the new one would take an old one's place. Weapons have their own end
 * of the tray, where each shows who it's strong and weak against, and how much
 * ammunition is left in it. So does each weapon on the vehicle.
 *
 * Paint swaps the parts tray for the paint tray (ui/paintTray.ts), and back.
 * The workbench (ui/workbench.ts), where weapons are built and reloaded, opens
 * over it all.
 */
import { BODIES, bodyOf, type Body, type Build } from '../../../shared/build.ts';
import { BOSS_WORDS } from '../../../shared/names.ts';
import { BOSS_PRIZES, PARTS, MOUNT_NAMES, isGun, isRolling, type GunId, type MountId, type PartId, type PrizeId } from '../../../shared/parts.ts';
import { GETTABLE_PARTS } from '../../../shared/level/chests.ts';
import { mountPoint } from '../../../shared/placements.ts';
import { canLeaveGarage, isThirdKind, mountsFor, occupant, stripParts, takeOffKind, tapMount, weaponKinds } from '../../../shared/rules/build.ts';
import { buildFor } from '../../../shared/rules/builds.ts';
import { buildStats } from '../../../shared/rules/stats.ts';
import { tuning } from '../../../shared/tuning.ts';
import { isWeaponId, type WeaponId } from '../../../shared/pieces.ts';
import type { Profile } from '../../../shared/profile.ts';
import { paintColours, repaint, type Coat, type PaintColours, type PaintId } from '../../../shared/paint.ts';
import type { Screen } from '../app.ts';
import type { SoundPlayer } from '../audio/soundPlayer.ts';
import type { ProfileClient } from '../net/profileClient.ts';
import { ammoGauge, gaugeHtml, gaugeWords, type AmmoGauge } from '../ui/ammoGauge.ts';
import { fittedGauges } from '../ui/fittedGauges.ts';
import { escapeHtml } from '../ui/html.ts';
import { PaintTray, paintSplash } from '../ui/paintTray.ts';
import { seenPieces } from '../ui/seenPieces.ts';
import { soundButton } from '../ui/soundButton.ts';
import { STRENGTH_KEY, strengthLines, strengthWords } from '../ui/robotGroups.ts';
import { prefersReducedMotion } from '../shell/deviceShell.ts';
import { paintedIconUrl } from '../ui/partIcons.ts';
import { previewPercent, vehicleSvg } from '../ui/vehiclePreview.ts';
import { Workbench } from '../ui/workbench.ts';
import { benchNews, benchWeapon, pieceCount } from '../ui/workbenchView.ts';

const DRAG_THRESHOLD_PX = 8;
const PLUS = 'M12 5V19M5 12H19';
const MINUS = 'M5 12H19';
/** On the tile of a boss's prize until it's won. There's one, so far. */
const BEAT_BOSS = `Beat ${BOSS_WORDS['big-grudge'].name}`;

export interface GarageOptions {
  ui: HTMLElement;
  player: ProfileClient;
  onGo(build: Build): void;
  onBack(): void;
  /** Just found in a chest ("Fit it now"): a part is picked and marked New; the walking robot is switched to. */
  sounds: SoundPlayer;
  newPart?: PrizeId;
  /** Opens straight at the workbench, at this weapon. */
  workbench?: WeaponId;
  /** Together: the strip under the vehicle shows the friends' builds. */
  partnerStrip?: HTMLElement;
  /** Together: told when the build changes, so a "ready" can be taken back. */
  onBuildChanged?(): void;
}

/** The two ends of the tray. */
const TRAY_GROUPS = [
  { id: 'parts', name: 'Parts', shows: GETTABLE_PARTS.filter((id) => !isGun(id)) },
  { id: 'weapons', name: 'Weapons', shows: GETTABLE_PARTS.filter(isGun) },
] as const;
type TrayGroup = (typeof TRAY_GROUPS)[number]['id'];

type MountState = 'empty' | 'swap' | 'remove' | 'missing';

const BODY_LABELS: Record<Body, { name: string; art: 'chassis' | 'flyer' | 'walker' }> = {
  car: { name: 'Car', art: 'chassis' },
  helicopter: { name: 'Helicopter', art: 'flyer' },
  walker: { name: 'Walker', art: 'walker' },
};

function tileHtml(id: PartId): string {
  const gun = isGun(id);
  return `
    <button type="button" class="part-tile${gun ? ' part-tile--weapon' : ''}" data-part="${id}">
      <img alt="" draggable="false" />
      <span class="part-tile__name"></span>
      ${gun ? `<span class="part-tile__match">${strengthLines(id)}</span><span class="part-tile__on">On</span><span class="part-tile__ammo"></span>` : ''}
    </button>`;
}

export class GarageScreen implements Screen {
  private readonly root = document.createElement('section');
  private build: Build;
  private selected: PartId | null = null;
  private justFitted: MountId | null = null;
  private undoBuild: Build | null = null;
  private undoTimer: ReturnType<typeof setTimeout> | null = null;
  private drag: { part: PartId; ghost: HTMLImageElement | null; startX: number; startY: number; pointer: number } | null = null;
  private suppressClick = false;
  /** The build is being changed here, and will be drawn once that's done. */
  private changing = false;
  /** Set while this player is ready and waiting for the others. */
  private waitingLabel: string | null = null;
  private readonly stopListening: () => void;
  private readonly paintTray = new PaintTray((coat, paint) => this.paint(coat, paint));
  /** The paint tray is out instead of the parts. */
  private painting = false;
  private workbench: Workbench | null = null;
  /** The part marked New! in the tray: from a chest, or just built. */
  private newPart: PrizeId | undefined;

  constructor(private readonly options: GarageOptions) {
    const { player } = options;
    this.build = player.profile.build;
    this.newPart = options.newPart;
    this.root.className = 'garage screen-enter';
    this.root.style.setProperty('--player', player.colour);
    this.root.innerHTML = this.skeleton(player.profile);
    this.root.querySelector('.garage__header')!.append(soundButton(options.sounds));
    options.ui.appendChild(this.root);
    if (options.partnerStrip) {
      this.root.querySelector('.garage__partner')!.replaceWith(options.partnerStrip);
      this.root.classList.add('garage--together');
    }
    this.wire();
    const newBody = options.newPart === 'walker';
    this.selected = options.newPart && options.newPart !== 'walker' ? options.newPart : this.firstMissingPart();
    this.render();
    this.markTrayGroup();
    if (newBody) {
      this.switchTo('walker');
    } else if (options.newPart) {
      this.tileOf(options.newPart)?.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
    if (options.workbench) this.openWorkbench(options.workbench);
    // The server may send a fresher profile (say, a chest found on another screen).
    this.stopListening = player.onChange((profile) => {
      if (this.changing) return;
      this.build = profile.build;
      this.root.querySelector('.garage__owner-name')!.textContent = `${profile.name}'s garage`;
      this.render();
    });
  }

  private skeleton(profile: Profile): string {
    return `
      <header class="garage__header">
        <button type="button" class="back-button" aria-label="Back to start">
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5L8 12L15 19" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <h1 class="garage__title">Build and Fight</h1>
        <div class="garage__owner"><span class="dot"></span><span class="garage__owner-name">${escapeHtml(profile.name)}'s garage</span></div>
      </header>
      <div class="garage__left">
        <section class="panel garage__vehicle" aria-labelledby="garage-vehicle-title">
          <div class="panel__head">
            <div class="panel__titles"><h2 id="garage-vehicle-title">Your vehicle</h2><span class="garage__hint" aria-live="polite"></span></div>
            <div class="garage__tools">
              <button type="button" class="soft-button garage__paint" aria-pressed="false">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 4H17V10H4ZM17 7H21V13H12V16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M10 16H14V22H10Z" fill="currentColor"/></svg>
                <span>Paint</span>
              </button>
              <button type="button" class="soft-button garage__bench" aria-haspopup="dialog">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 5H14L19 8V10H4Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 11V21" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>
                <span class="garage__bench-word">Workbench</span><span class="garage__bench-news"></span>
              </button>
              <button type="button" class="soft-button garage__clear">Start again</button>
            </div>
            <div class="garage__take-off" role="group" aria-label="Weapons on your vehicle" hidden></div>
          </div>
          <div class="garage__stage">
            <div class="garage__beam garage__beam--left"></div>
            <div class="garage__beam garage__beam--right"></div>
            <div class="garage__car"></div>
            ${this.bodySwitch()}
          </div>
          <div class="garage__stats"></div>
        </section>
        <div class="garage__partner"></div>
      </div>
      <section class="panel garage__parts" aria-labelledby="garage-parts-title">
        <div class="panel__head">
          <div class="garage__parts-words"><h2 id="garage-parts-title">Your parts</h2><span class="garage__found"></span></div>
          <div class="garage__jumps">${TRAY_GROUPS.map(({ id, name }) => `<button type="button" class="garage__jump" data-group="${id}" aria-label="Go to ${name.toLowerCase()}">${name}</button>`).join('')}</div>
        </div>
        <div class="garage__tray" role="group" aria-label="Parts" data-scroll></div>
      </section>
      <button type="button" class="big-button garage__go">Go and explore</button>
      <div class="toast" role="status" hidden><span>Started again.</span><button type="button" class="toast__action">Undo</button></div>`;
  }

  private bodySwitch(): string {
    const options = BODIES.map((body) => {
      const { name } = BODY_LABELS[body];
      return `<button type="button" role="radio" class="body-switch__option" data-body="${body}" aria-checked="false">
        <img alt="" draggable="false" /><span>${name}</span>
      </button>`;
    }).join('');
    return `<div class="body-switch" role="radiogroup" aria-label="Vehicle body">${options}</div>`;
  }

  private wire(): void {
    for (const option of this.root.querySelectorAll<HTMLButtonElement>('.body-switch__option')) {
      option.addEventListener('click', () => this.switchTo(option.dataset.body as Body));
      option.addEventListener('keydown', (event) => this.onSwitchKey(event));
    }
    const tray = this.root.querySelector<HTMLElement>('.garage__tray')!;
    tray.innerHTML = TRAY_GROUPS.map(({ id, name, shows }) => `
      <div class="tray-group tray-group--${id}" data-group="${id}">
        <h3 class="tray-group__name">${name}${id === 'weapons' ? `<span class="tray-group__key">${STRENGTH_KEY}</span>` : ''}</h3>
        ${shows.map(tileHtml).join('')}
      </div>`).join('');
    tray.addEventListener('scroll', () => this.markTrayGroup(), { passive: true });
    for (const button of this.root.querySelectorAll<HTMLElement>('.garage__jump')) {
      button.addEventListener('click', () => this.jumpTo(button.dataset.group as TrayGroup));
    }
    for (const tile of tray.querySelectorAll<HTMLButtonElement>('.part-tile')) {
      const part = tile.dataset.part as PartId;
      tile.addEventListener('click', () => {
        if (this.suppressClick) return;
        this.pick(part);
      });
      tile.addEventListener('pointerdown', (event) => this.startDrag(event, part));
    }
    tray.after(this.paintTray.element);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);

    this.root.querySelector('.garage__paint')!.addEventListener('click', () => this.setPainting(!this.painting));
    this.root.querySelector('.garage__bench')!.addEventListener('click', () => this.openWorkbench());
    this.root.querySelector('.garage__clear')!.addEventListener('click', () => this.startAgain());
    this.root.querySelector('.toast__action')!.addEventListener('click', () => this.undo());
    this.root.querySelector('.garage__go')!.addEventListener('click', () => this.go());
    this.root.querySelector('.back-button')!.addEventListener('click', () => this.options.onBack());
  }

  // ------------------------------------------------------------ actions

  private pick(part: PartId): void {
    if (!this.options.player.owned().has(part)) {
      if (isWeaponId(part)) return this.openWorkbench(part);
      this.shake(this.root.querySelector(`[data-part="${part}"]`));
      return;
    }
    this.selected = this.selected === part ? null : part;
    this.render();
  }

  private openWorkbench(first?: WeaponId): void {
    if (this.workbench) return;
    this.workbench = new Workbench({
      player: this.options.player,
      first,
      onFit: (weapon) => this.takeFromWorkbench(weapon),
      onClose: () => this.closeWorkbench(),
    });
    this.root.append(this.workbench.element);
    this.workbench.focus();
    this.renderWeapons();
  }

  private closeWorkbench(): void {
    this.workbench?.destroy();
    this.workbench = null;
    this.renderWeapons();
    this.root.querySelector<HTMLElement>('.garage__bench')!.focus();
  }

  /** In hand, with the places it can go lit up. */
  private takeFromWorkbench(weapon: WeaponId): void {
    this.closeWorkbench();
    this.newPart = weapon;
    this.selected = weapon;
    this.painting = false;
    this.render();
    const tile = this.tileOf(weapon);
    tile?.scrollIntoView({ inline: 'center', block: 'nearest' });
    tile?.focus({ preventScroll: true });
  }

  private tap(mount: MountId): void {
    const part = this.selected ?? this.firstMissingPart();
    if (!part) return;
    const before = occupant(this.build, part, mount);
    this.change(tapMount(this.build, part, mount));
    this.justFitted = before === part ? null : mount;
    this.render();
    this.justFitted = null;
  }

  /** Both of a pair go at once. The weapon in hand stays there, with somewhere to go now. */
  private takeOff(kind: GunId): void {
    this.change(takeOffKind(this.build, kind));
    this.render();
    if (this.selected) this.tileOf(this.selected)?.focus({ preventScroll: true });
  }

  /** Scrolls the tray to its parts or its weapons. */
  private jumpTo(group: TrayGroup): void {
    const tray = this.root.querySelector<HTMLElement>('.garage__tray')!;
    const { offsetLeft, offsetTop } = tray.querySelector<HTMLElement>(`[data-group="${group}"]`)!;
    tray.scrollTo({ left: offsetLeft, top: offsetTop, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  /** Lights the button of whichever end of the tray is in sight. */
  private markTrayGroup(): void {
    const tray = this.root.querySelector<HTMLElement>('.garage__tray')!;
    const weapons = tray.querySelector<HTMLElement>('[data-group="weapons"]')!;
    const inSight = tray.scrollLeft + tray.clientWidth / 2 >= weapons.offsetLeft && tray.scrollTop + tray.clientHeight / 2 >= weapons.offsetTop;
    for (const button of this.root.querySelectorAll<HTMLElement>('.garage__jump')) {
      button.setAttribute('aria-current', String((button.dataset.group === 'weapons') === inSight));
    }
  }

  private setPainting(painting: boolean): void {
    this.painting = painting;
    this.render();
  }

  private paint(coat: Coat, paint: PaintId): void {
    this.change(repaint(this.build, coat, paint));
    this.render();
    const car = this.root.querySelector<HTMLElement>('.garage__car')!;
    car.querySelector('.garage__svg')!.classList.add('is-painted');
    car.append(paintSplash(paint));
  }

  private switchTo(body: Body): void {
    if (bodyOf(this.build) === body) return;
    if (!this.hasBody(body)) {
      this.shake(this.root.querySelector(`.body-switch__option[data-body="${body}"]`));
      this.root.querySelector('.garage__hint')!.textContent = 'Find the walker in a chest in Dino Volcano';
      return;
    }
    this.forgetUndo();
    const next = buildFor(this.options.player.profile, body);
    this.change(next);
    // Someone holding a turbo rotor switched so they could fit it: keep it in hand.
    const canFitNow = this.selected !== null && this.selected === 'turbo' && body === 'helicopter' && !next.parts.rotor;
    if (!canFitNow) this.selected = this.firstMissingPart();
    this.render();
    this.playSwap();
    this.root.querySelector<HTMLElement>(`.body-switch__option[data-body="${body}"]`)?.focus();
  }

  /** Cars and helicopters are there from the start; the walker has to be found. */
  private hasBody(body: Body): boolean {
    return body !== 'walker' || this.options.player.owned().has('walker');
  }

  /** Arrow keys move between the bodies, as in any radio group, past a locked one. */
  private onSwitchKey(event: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const bodies = BODIES.filter((body) => this.hasBody(body));
    const index = bodies.indexOf(bodyOf(this.build));
    this.switchTo(bodies[(index + step + bodies.length) % bodies.length]!);
  }

  private playSwap(): void {
    const car = this.root.querySelector<HTMLElement>('.garage__car');
    if (!car) return;
    car.classList.remove('is-swapping');
    void car.offsetWidth;
    car.classList.add('is-swapping');
  }

  /** Whoever calls this draws the garage afterwards, once. */
  private change(build: Build): void {
    this.build = build;
    this.changing = true;
    this.options.player.saveBuild(build);
    this.options.onBuildChanged?.();
    this.changing = false;
  }

  /** Together: shows "Waiting for …" on the Go button (tap it again to take it back). */
  setWaiting(label: string | null): void {
    this.waitingLabel = label;
    if (!this.changing) this.render();
  }

  private startAgain(): void {
    this.undoBuild = this.build;
    this.change(stripParts(this.build));
    this.selected = this.firstMissingPart() ?? 'cabin';
    this.painting = false;
    this.render();
    const toast = this.root.querySelector<HTMLElement>('.toast')!;
    toast.hidden = false;
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => (toast.hidden = true), 6000);
  }

  private undo(): void {
    // Another device may have switched vehicle since: its parts aren't for this one.
    if (!this.undoBuild || bodyOf(this.undoBuild) !== bodyOf(this.build)) return this.forgetUndo();
    // Only the parts come back: a coat of paint put on since stays.
    this.change({ ...this.undoBuild, paint: this.build.paint });
    this.forgetUndo();
    this.selected = null;
    this.render();
  }

  private forgetUndo(): void {
    this.undoBuild = null;
    this.root.querySelector<HTMLElement>('.toast')!.hidden = true;
  }

  private go(): void {
    const check = canLeaveGarage(this.build);
    if (check.ok) {
      this.options.onGo(this.build);
      return;
    }
    this.selected = check.missing[0]!.part;
    this.painting = false;
    this.render();
    this.shake(this.root.querySelector('.garage__go'));
  }

  private firstMissingPart(): PartId | null {
    const check = canLeaveGarage(this.build);
    return check.ok ? null : check.missing[0]!.part;
  }

  private shake(element: Element | null): void {
    if (!element) return;
    element.classList.remove('shake');
    void (element as HTMLElement).offsetWidth;
    element.classList.add('shake');
  }

  // ------------------------------------------------------------ drag and drop

  private startDrag(event: PointerEvent, part: PartId): void {
    // One part at a time, with the first finger down.
    if (!event.isPrimary || !this.options.player.owned().has(part) || event.button > 0) return;
    this.drag?.ghost?.remove();
    this.drag = { part, ghost: null, startX: event.clientX, startY: event.clientY, pointer: event.pointerId };
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) return;
      drag.ghost = document.createElement('img');
      drag.ghost.className = 'drag-ghost';
      drag.ghost.src = paintedIconUrl(drag.part, this.colours());
      drag.ghost.alt = '';
      document.body.appendChild(drag.ghost);
      this.selected = drag.part;
      this.render();
    }
    drag.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY}px) translate(-50%, -50%)`;
    const over = this.mountUnder(event);
    for (const m of this.root.querySelectorAll('.mount')) m.classList.toggle('is-target', m === over);
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    this.drag = null;
    if (!drag.ghost) return; // just a tap; the click handler picks the part
    drag.ghost.remove();
    const mount = this.mountUnder(event);
    if (mount) this.tap(mount.dataset.mount as MountId);
    else this.render();
    // The tile also gets a click after a drag; ignore that one.
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false), 0);
  };

  private readonly onPointerCancel = (event: PointerEvent) => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    this.drag = null;
    if (!drag.ghost) return; // most often the iPhone's tray being scrolled
    drag.ghost.remove();
    this.render();
  };

  private mountUnder(event: PointerEvent): HTMLElement | null {
    const target = document.elementFromPoint(event.clientX, event.clientY);
    return target?.closest<HTMLElement>('.mount') ?? null;
  }

  // ------------------------------------------------------------ drawing

  private colours(): PaintColours {
    return paintColours(this.build, this.options.player.colour);
  }

  /** The tray's pictures and the body switch wear the vehicle's paint too. */
  private renderPaint(): void {
    const colours = this.colours();
    const dress = (selector: string, art: Parameters<typeof paintedIconUrl>[0]) => {
      const img = this.root.querySelector<HTMLImageElement>(`${selector} img`)!;
      const url = paintedIconUrl(art, colours);
      if (img.src !== url) img.src = url;
    };
    for (const id of GETTABLE_PARTS) dress(`.part-tile[data-part="${id}"]`, id);
    for (const body of BODIES) dress(`.body-switch__option[data-body="${body}"]`, BODY_LABELS[body].art);
    this.paintTray.show(colours);

    this.root.querySelector<HTMLElement>('.garage__tray')!.hidden = this.painting;
    this.paintTray.element.hidden = !this.painting;
    this.root.querySelector('#garage-parts-title')!.textContent = this.painting ? 'Paint shop' : 'Your parts';
    for (const words of ['.garage__found', '.garage__jumps']) this.root.querySelector<HTMLElement>(words)!.hidden = this.painting;
    const button = this.root.querySelector<HTMLButtonElement>('.garage__paint')!;
    button.setAttribute('aria-pressed', String(this.painting));
  }

  private tileOf(part: PrizeId): HTMLElement | null {
    return this.root.querySelector<HTMLElement>(`.part-tile[data-part="${part}"]`);
  }

  /** Weapons aren't in chests: until one is built, its tile counts its pieces and leads to the workbench. */
  private renderWeapons(): void {
    const { profile } = this.options.player;
    for (const id of GETTABLE_PARTS.filter(isWeaponId)) {
      const weapon = benchWeapon(profile, id);
      const tile = this.tileOf(id)!;
      tile.classList.toggle('is-unbuilt', weapon.state !== 'built');
      tile.classList.toggle('is-ready', weapon.state === 'ready');
      const gauge = this.gaugeOf(id);
      tile.querySelector('.part-tile__ammo')!.innerHTML = gauge ? gaugeHtml(gauge) : '';
      if (weapon.state === 'built') continue;
      tile.querySelector('.part-tile__name')!.innerHTML = `${weapon.name}<span class="part-tile__count"><span class="part-tile__build">Build it</span> <span class="part-tile__pieces">${pieceCount(weapon)}</span></span>`;
      tile.setAttribute('aria-label', `${weapon.name}, ${pieceCount(weapon)} pieces found. Open the workbench. ${strengthWords(id)}`);
      tile.removeAttribute('aria-pressed');
    }
    const { badge, label } = benchNews(profile, seenPieces(profile));
    const button = this.root.querySelector<HTMLElement>('.garage__bench')!;
    button.setAttribute('aria-label', label);
    button.classList.toggle('has-news', badge !== '');
    button.querySelector('.garage__bench-news')!.textContent = badge;
  }

  /** How full a weapon is. None for the cannon, which never runs out, or one that isn't built. */
  private gaugeOf(part: PartId): AmmoGauge | null {
    const { player } = this.options;
    const ammo = isWeaponId(part) && player.owned().has(part) ? player.profile.ammo[part] : undefined;
    return isWeaponId(part) && ammo ? ammoGauge(part, ammo) : null;
  }

  private render(): void {
    const owned = this.options.player.owned();
    const kinds = weaponKinds(this.build);
    const check = canLeaveGarage(this.build);

    const car = this.root.querySelector<HTMLElement>('.garage__car')!;
    const mounts = this.painting ? '' : this.mountButtons(check);
    // The buttons go where the gauges are, so it's one or the other.
    car.innerHTML = vehicleSvg(this.build, this.options.player.colour, 'garage__svg') + (mounts || fittedGauges(this.build, this.options.player.profile.ammo));
    for (const button of car.querySelectorAll<HTMLButtonElement>('.mount')) {
      button.addEventListener('click', () => this.tap(button.dataset.mount as MountId));
    }
    if (this.justFitted) car.querySelector(`.part[data-mount="${this.justFitted}"]`)?.classList.add('part--new');

    for (const tile of this.root.querySelectorAll<HTMLButtonElement>('.part-tile')) {
      const part = tile.dataset.part as PartId;
      const have = owned.has(part);
      const isNew = have && part === this.newPart;
      const fromBoss = BOSS_PRIZES.includes(part);
      tile.classList.toggle('is-locked', !have);
      tile.classList.toggle('is-new', isNew);
      tile.classList.toggle('is-selected', this.selected === part);
      tile.setAttribute('aria-pressed', String(this.selected === part));
      const on = isGun(part) && kinds.includes(part);
      tile.classList.toggle('is-on', on);
      const gauge = this.gaugeOf(part);
      const about = isGun(part) ? `. ${strengthWords(part)}${on ? '. On your vehicle' : ''}${gauge ? `. ${gaugeWords(gauge)}` : ''}` : '';
      const label = have ? `${PARTS[part].name}${isNew ? `, just ${fromBoss ? 'won' : 'found'}` : ''}: ${PARTS[part].does}` : `${PARTS[part].name}, ${fromBoss ? `not won yet. ${BEAT_BOSS}` : 'not found yet'}`;
      tile.setAttribute('aria-label', label + about);
      tile.querySelector('.part-tile__name')!.textContent = have ? PARTS[part].name : fromBoss ? BEAT_BOSS : 'Find chest';
    }
    this.renderWeapons();
    const body = bodyOf(this.build);
    for (const option of this.root.querySelectorAll<HTMLButtonElement>('.body-switch__option')) {
      const on = option.dataset.body === body;
      option.setAttribute('aria-checked', String(on));
      option.tabIndex = on ? 0 : -1;
      const { name } = BODY_LABELS[option.dataset.body as Body];
      const have = this.hasBody(option.dataset.body as Body);
      option.classList.toggle('is-locked', !have);
      option.setAttribute('aria-disabled', String(!have));
      option.setAttribute('aria-label', have ? name : `${name}, not found yet`);
    }
    this.root.querySelector('.garage__found')!.textContent = `You have ${GETTABLE_PARTS.filter((id) => owned.has(id)).length} of ${GETTABLE_PARTS.length}`;
    this.root.querySelector('.garage__hint')!.textContent = this.hint();
    this.renderTakeOff(kinds);
    this.renderStats();
    this.renderPaint();

    const go = this.root.querySelector<HTMLButtonElement>('.garage__go')!;
    const waiting = check.ok && this.waitingLabel !== null;
    go.textContent = check.ok ? (this.waitingLabel ?? 'Go and explore') : check.message;
    go.classList.toggle('is-blocked', !check.ok);
    go.classList.toggle('is-waiting', waiting);
    if (this.options.partnerStrip) go.setAttribute('aria-pressed', String(waiting));
  }

  /** With a third kind of weapon in hand, the two that are on, each with its way off, where the tools usually are. */
  private renderTakeOff(kinds: readonly GunId[]): void {
    const full = this.holdsThirdKind();
    this.root.querySelector<HTMLElement>('.garage__tools')!.hidden = full;
    this.root.querySelector('.garage__vehicle')!.classList.toggle('is-full', full);
    const box = this.root.querySelector<HTMLElement>('.garage__take-off')!;
    box.hidden = !full;
    box.replaceChildren(...(full ? kinds.map((kind) => this.takeOffButton(kind)) : []));
  }

  private takeOffButton(kind: GunId): HTMLButtonElement {
    const button = document.createElement('button');
    const { name } = PARTS[kind];
    button.type = 'button';
    button.className = 'soft-button take-off';
    button.setAttribute('aria-label', `Take the ${name.toLowerCase()} off`);
    button.innerHTML = `<img src="${paintedIconUrl(kind, this.colours())}" alt=""><span><b>${name}</b>Take off</span>`;
    button.addEventListener('click', () => this.takeOff(kind));
    return button;
  }

  private holdsThirdKind(): boolean {
    return !this.painting && this.selected !== null && isThirdKind(this.selected, this.build);
  }

  private mountButtons(check: ReturnType<typeof canLeaveGarage>): string {
    const part = this.selected;
    const mounts: { mount: MountId; state: MountState }[] = [];
    if (part) {
      for (const mount of mountsFor(part, this.build)) {
        const there = occupant(this.build, part, mount);
        mounts.push({ mount, state: there === part ? 'remove' : there ? 'swap' : 'empty' });
      }
    } else if (!check.ok) {
      for (const missing of check.missing) for (const mount of missing.mounts) mounts.push({ mount, state: 'missing' });
    }
    return mounts
      .map(({ mount, state }) => {
        const point = mountPoint(this.build, mount);
        if (!point) return '';
        const { left, top } = previewPercent(this.build, point.x, point.y);
        const name = part ? PARTS[part].name.toLowerCase() : 'part';
        const label =
          state === 'remove'
            ? `Take the ${name} off the ${MOUNT_NAMES[mount]}`
            : state === 'missing'
              ? `Add a part to the ${MOUNT_NAMES[mount]}`
              : `Fit the ${name} to the ${MOUNT_NAMES[mount]}`;
        return `<button type="button" class="mount mount--${state}" data-mount="${mount}" style="left:${left};top:${top}" aria-label="${label}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${state === 'remove' ? MINUS : PLUS}" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" fill="none"/></svg>
        </button>`;
      })
      .join('');
  }

  private hint(): string {
    if (this.painting) return 'Pick a colour';
    const part = this.selected;
    if (!part) return 'Pick a part, then tap a mount';
    if (bodyOf(this.build) === 'helicopter' && (isRolling(part) || part === 'spring')) return 'Helicopters have skids, not wheels';
    if (bodyOf(this.build) === 'walker' && (isRolling(part) || part === 'spring')) return 'Walkers have legs, not wheels';
    if (part === 'turbo' && bodyOf(this.build) !== 'helicopter') return 'Switch to the helicopter to fit this';
    if (part === 'spring' && !mountsFor('spring', this.build).length) return 'Fit a wheel first';
    if (this.holdsThirdKind()) {
      const canSwap = mountsFor(part, this.build).length > 0;
      return `Two kinds of weapon at a time. ${canSwap ? 'Swap one, or take one off.' : 'Take one off first.'}`;
    }
    if (this.gaugeOf(part)?.level === 'empty') return 'Empty! Reload it at the workbench';
    if (part === 'cabin') return 'Tap a spot for the cabin';
    return `Tap a spot to fit the ${PARTS[part].name.toLowerCase()}`;
  }

  private renderStats(): void {
    const stats = buildStats(this.build, tuning);
    const box = this.root.querySelector<HTMLElement>('.garage__stats')!;
    if (!box.children.length) {
      box.innerHTML = (
        [
          ['speed', 'Speed'],
          ['firepower', 'Firepower'],
          ['toughness', 'Toughness'],
        ] as const
      )
        .map(
          ([key, label]) => `
          <div class="stat stat--${key}">
            <div class="stat__label" id="stat-${key}">${label}</div>
            <div class="stat__track" role="meter" aria-labelledby="stat-${key}" aria-valuemin="0" aria-valuemax="100"><div class="stat__fill"></div></div>
          </div>`,
        )
        .join('');
    }
    for (const key of ['speed', 'firepower', 'toughness'] as const) {
      const stat = box.querySelector<HTMLElement>(`.stat--${key}`)!;
      stat.querySelector<HTMLElement>('.stat__fill')!.style.width = `${stats[key]}%`;
      stat.querySelector('.stat__track')!.setAttribute('aria-valuenow', String(stats[key]));
    }
  }

  destroy(): void {
    this.stopListening();
    this.workbench?.destroy();
    if (this.undoTimer) clearTimeout(this.undoTimer);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.drag?.ghost?.remove();
    this.root.remove();
  }
}
