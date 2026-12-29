import { Application, GlProgram } from 'pixi.js';

/** The one Pixi canvas, drawing at up to 2x resolution (spec §4). */
export async function createPixiStage(host: HTMLElement): Promise<Application> {
  // iPads take 'mediump' at its word, and long repeating textures turn to mush far from the start.
  GlProgram.defaultOptions.preferredFragmentPrecision = 'highp';
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: '#1f2a55',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    powerPreference: 'high-performance',
  });
  host.appendChild(app.canvas);
  return app;
}
