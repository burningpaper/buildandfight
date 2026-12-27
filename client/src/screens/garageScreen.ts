/**
 * The garage (spec §6, reference/1-garage.png): the vehicle on the left, the
 * parts tray on the right, one big yellow button.
 *
 * Tap a part, then tap a glowing mount, or drag the part onto the mount.
 * Yellow plus: empty mount. Dark plus: swap. Minus: take it off.
 * Every change goes through shared/rules/build.ts and is saved straight away.
 */
import type { Build } from '../../../shared/build.ts';
import { PARTS, PART_IDS, MOUNT_NAMES, type MountId, type PartId } from '../../../shared/parts.ts';
import { mountPoint } from '../../../shared/placements.ts';
import { canLeaveGarage, mountsFor, occupant, tapMount } from '../../../shared/rules/build.ts';
import { buildStats } from '../../../shared/rules/stats.ts';
import { tuning } from '../../../shared/tuning.ts';
import type { Profile } from '../../../shared/profile.ts';
import { emptyBuild } from '../../../shared/build.ts';
import type { Screen } from '../app.ts';
import type { ProfileClient } from '../net/profileClient.ts';
import { escapeHtml } from '../ui/html.ts';
import { partIconUrl } from '../ui/partIcons.ts';
import { previewPercent, vehicleSvg } from '../ui/vehiclePreview.ts';

const DRAG_THRESHOLD_PX = 8;
const PLUS = 'M12 5V19M5 12H19';
const MINUS = 'M5 12H19';

export interface GarageOptions {
  ui: HTMLElement;
  player: ProfileClient;
  onGo(build: Build): void;
  onBack(): void;
  /** A part just found in a chest ("Fit it now"): picked and marked New. */
  newPart?: PartId;
  /** Two-player: the strip under the vehicle shows the other player's build. */
  partnerStrip?: HTMLElement;
  /** Two players: told when the build changes, so a "ready" can be taken back. */
  onBuildChanged?(): void;
}

type MountState = 'empty' | 'swap' | 'remove' | 'missing';

export class GarageScreen implements Screen {
  private readonly root = document.createElement('section');
  private build: Build;
  private selected: PartId | null = null;
  private justFitted: MountId | null = null;
  private undoBuild: Build | null = null;
  private undoTimer: ReturnType<typeof setTimeout> | null = null;
  private drag: { part: PartId; ghost: HTMLImageElement | null; startX: number; startY: number; pointer: number } | null = null;
  private suppressClick = false;
  /** Set while this player is ready and waiting for the other one. */
  private waitingLabel: string | null = null;
  private readonly stopListening: () => void;

  constructor(private readonly options: GarageOptions) {
    const { player } = options;
    this.build = player.profile.build;
    this.root.className = 'garage screen-enter';
    this.root.style.setProperty('--player', player.profile.colour);
    this.root.innerHTML = this.skeleton(player.profile);
    options.ui.appendChild(this.root);
    if (options.partnerStrip) {
      this.root.querySelector('.garage__partner')!.replaceWith(options.partnerStrip);
      this.root.classList.add('garage--together');
    }
    this.wire();
    this.selected = options.newPart ?? this.firstMissingPart();
    this.render();
    if (options.newPart) {
      const tile = this.root.querySelector<HTMLElement>(`.part-tile[data-part="${options.newPart}"]`);
      tile?.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
    // The server may send a fresher profile (say, a chest found on another screen).
    this.stopListening = player.onChange((profile) => {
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
            <button type="button" class="soft-button garage__clear">Start again</button>
          </div>
          <div class="garage__stage">
            <div class="garage__beam garage__beam--left"></div>
            <div class="garage__beam garage__beam--right"></div>
            <div class="garage__car"></div>
          </div>
          <div class="garage__stats"></div>
        </section>
        <div class="garage__partner"></div>
      </div>
      <section class="panel garage__parts" aria-labelledby="garage-parts-title">
        <div class="panel__head"><h2 id="garage-parts-title">Your parts</h2><span class="garage__found"></span></div>
        <div class="garage__tray" role="group" aria-label="Parts" data-scroll></div>
      </section>
      <button type="button" class="big-button garage__go">Go and explore</button>
      <div class="toast" role="status" hidden><span>Started again.</span><button type="button" class="toast__action">Undo</button></div>`;
  }

  private wire(): void {
    const tray = this.root.querySelector<HTMLElement>('.garage__tray')!;
    tray.innerHTML = PART_IDS.map(
      (id) => `
      <button type="button" class="part-tile" data-part="${id}">
        <img src="${partIconUrl(id, this.options.player.profile.colour)}" alt="" draggable="false" />
        <span class="part-tile__name"></span>
      </button>`,
    ).join('');
    for (const tile of tray.querySelectorAll<HTMLButtonElement>('.part-tile')) {
      const part = tile.dataset.part as PartId;
      tile.addEventListener('click', () => {
        if (this.suppressClick) return;
        this.pick(part);
      });
      tile.addEventListener('pointerdown', (event) => this.startDrag(event, part));
    }
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);

    this.root.querySelector('.garage__clear')!.addEventListener('click', () => this.startAgain());
    this.root.querySelector('.toast__action')!.addEventListener('click', () => this.undo());
    this.root.querySelector('.garage__go')!.addEventListener('click', () => this.go());
    this.root.querySelector('.back-button')!.addEventListener('click', () => this.options.onBack());
  }

  // ------------------------------------------------------------ actions

  private pick(part: PartId): void {
    if (!this.options.player.owned().has(part)) {
      this.shake(this.root.querySelector(`[data-part="${part}"]`));
      return;
    }
    this.selected = this.selected === part ? null : part;
    this.render();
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

  private change(build: Build): void {
    this.build = build;
    this.options.player.saveBuild(build);
    this.options.onBuildChanged?.();
  }

  /** Two players: shows "Waiting for …" on the Go button (tap it again to take it back). */
  setWaiting(label: string | null): void {
    this.waitingLabel = label;
    this.render();
  }

  private startAgain(): void {
    this.undoBuild = this.build;
    this.change(emptyBuild());
    this.selected = 'cabin';
    this.render();
    const toast = this.root.querySelector<HTMLElement>('.toast')!;
    toast.hidden = false;
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => (toast.hidden = true), 6000);
  }

  private undo(): void {
    if (!this.undoBuild) return;
    this.change(this.undoBuild);
    this.undoBuild = null;
    this.root.querySelector<HTMLElement>('.toast')!.hidden = true;
    this.selected = null;
    this.render();
  }

  private go(): void {
    const check = canLeaveGarage(this.build);
    if (check.ok) {
      this.options.onGo(this.build);
      return;
    }
    this.selected = check.missing[0]!.part;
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
    if (!this.options.player.owned().has(part) || event.button > 0) return;
    this.drag = { part, ghost: null, startX: event.clientX, startY: event.clientY, pointer: event.pointerId };
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) return;
      drag.ghost = document.createElement('img');
      drag.ghost.className = 'drag-ghost';
      drag.ghost.src = partIconUrl(drag.part, this.options.player.profile.colour);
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

  private readonly onPointerCancel = () => {
    this.drag?.ghost?.remove();
    this.drag = null;
    this.render();
  };

  private mountUnder(event: PointerEvent): HTMLElement | null {
    const target = document.elementFromPoint(event.clientX, event.clientY);
    return target?.closest<HTMLElement>('.mount') ?? null;
  }

  // ------------------------------------------------------------ drawing

  private render(): void {
    const { profile } = this.options.player;
    const owned = this.options.player.owned();
    const check = canLeaveGarage(this.build);

    const car = this.root.querySelector<HTMLElement>('.garage__car')!;
    car.innerHTML = vehicleSvg(this.build, profile.colour, 'garage__svg') + this.mountButtons(check);
    for (const button of car.querySelectorAll<HTMLButtonElement>('.mount')) {
      button.addEventListener('click', () => this.tap(button.dataset.mount as MountId));
    }
    if (this.justFitted) car.querySelector(`.part[data-mount="${this.justFitted}"]`)?.classList.add('part--new');

    for (const tile of this.root.querySelectorAll<HTMLButtonElement>('.part-tile')) {
      const part = tile.dataset.part as PartId;
      const have = owned.has(part);
      const isNew = have && part === this.options.newPart;
      tile.classList.toggle('is-locked', !have);
      tile.classList.toggle('is-new', isNew);
      tile.classList.toggle('is-selected', this.selected === part);
      tile.setAttribute('aria-pressed', String(this.selected === part));
      const label = have ? `${PARTS[part].name}${isNew ? ', just found' : ''}: ${PARTS[part].does}` : `${PARTS[part].name}, not found yet`;
      tile.setAttribute('aria-label', label);
      tile.querySelector('.part-tile__name')!.textContent = have ? PARTS[part].name : 'Find chest';
    }
    this.root.querySelector('.garage__found')!.textContent = `${owned.size} of ${PART_IDS.length} found`;
    this.root.querySelector('.garage__hint')!.textContent = this.hint();
    this.renderStats();

    const go = this.root.querySelector<HTMLButtonElement>('.garage__go')!;
    const waiting = check.ok && this.waitingLabel !== null;
    go.textContent = check.ok ? (this.waitingLabel ?? 'Go and explore') : check.message;
    go.classList.toggle('is-blocked', !check.ok);
    go.classList.toggle('is-waiting', waiting);
    if (this.options.partnerStrip) go.setAttribute('aria-pressed', String(waiting));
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
        const { left, top } = previewPercent(point.x, point.y);
        const name = (part ?? 'part').toLowerCase();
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
    const part = this.selected;
    if (!part) return 'Pick a part, then tap a mount';
    if (part === 'spring' && !mountsFor('spring', this.build).length) return 'Fit a wheel first';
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
    if (this.undoTimer) clearTimeout(this.undoTimer);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.drag?.ghost?.remove();
    this.root.remove();
  }
}
