/**
 * Being hit, made impossible to miss: the edges of the screen flash red, more
 * for a bigger hit. When there's little health left, they glow softly until
 * there's more. Under Reduce Motion the flash is a gentle fade and the glow
 * keeps still (see controls.css).
 *
 * The health bar already says this to screen readers, so this is hidden from
 * them.
 */
const LOW_HEALTH = 30;
/** A hit this big flashes as strongly as it gets. */
const FULL_FLASH_DAMAGE = 35;
const FAINTEST = 0.35;

export class HitFlash {
  readonly element = document.createElement('div');
  private readonly flash = document.createElement('div');

  constructor() {
    this.element.className = 'hit-flash';
    this.element.setAttribute('aria-hidden', 'true');
    this.flash.className = 'hit-flash__edge';
    this.element.appendChild(this.flash);
  }

  hit(damage: number): void {
    const strength = Math.max(FAINTEST, Math.min(1, damage / FULL_FLASH_DAMAGE));
    this.flash.style.setProperty('--strength', strength.toFixed(2));
    this.flash.classList.remove('is-hit');
    void this.flash.offsetWidth; // restart the animation
    this.flash.classList.add('is-hit');
  }

  update(health: number, wrecked: boolean): void {
    this.element.classList.toggle('is-low', !wrecked && health > 0 && health <= LOW_HEALTH);
  }
}
