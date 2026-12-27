/**
 * Runs physics at a fixed 1/60 s whatever the screen's frame rate, and says
 * how far between two physics steps the current frame is, so drawing can blend
 * smoothly. Long pauses (Safari in the background) are capped so the world
 * doesn't try to catch up on minutes of missed time.
 */
export class FixedStep {
  private accumulator = 0;

  constructor(
    private readonly step: () => number,
    private readonly maxFrameSeconds = 0.25,
  ) {}

  /** Advances by `frameSeconds`; calls `tick` once per physics step. Returns the blend 0..1. */
  advance(frameSeconds: number, tick: (dt: number) => void): number {
    const dt = this.step();
    this.accumulator += Math.min(frameSeconds, this.maxFrameSeconds);
    while (this.accumulator >= dt) {
      tick(dt);
      this.accumulator -= dt;
    }
    return this.accumulator / dt;
  }

  reset(): void {
    this.accumulator = 0;
  }
}
