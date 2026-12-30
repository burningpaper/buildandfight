import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cloneBuild, demoBuild, emptyBuild } from '../../shared/build.ts';
import { PLAYER_COLOURS } from '../../shared/names.ts';
import { PAINTS, PAINT_IDS, colourOfArt, paintColours, repaint, sanitisePaint } from '../../shared/paint.ts';
import { STARTER_PARTS } from '../../shared/parts.ts';
import { sanitiseProfile } from '../../shared/profile.ts';
import { fit, sanitiseBuild, stripParts, switchBody } from '../../shared/rules/build.ts';

const own = PLAYER_COLOURS.p1;
const starters = new Set(STARTER_PARTS);
const painted = () => repaint(repaint(demoBuild(), 'body', 'purple'), 'parts', 'lime');

describe('the palette', () => {
  it('has twelve different colours, the three players’ own among them', () => {
    const hexes = PAINT_IDS.map((id) => PAINTS[id].hex);
    expect(new Set(hexes).size).toBe(12);
    expect(hexes).toEqual(expect.arrayContaining(Object.values(PLAYER_COLOURS)));
    for (const hex of hexes) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('painting', () => {
  it('shows the player’s own colour until something is painted', () => {
    expect(paintColours(demoBuild(), own)).toEqual({ body: own, parts: own });
  });

  it('paints one coat and leaves the other, and the build it was given, alone', () => {
    const before = demoBuild();
    const after = repaint(before, 'body', 'pink');
    expect(paintColours(after, own)).toEqual({ body: PAINTS.pink.hex, parts: own });
    expect(before.paint).toBeUndefined();
    expect(after.parts).toEqual(before.parts);
  });

  it('puts the body coat on every body and the cabin, and the other on the parts', () => {
    const colours = paintColours(painted(), own);
    for (const art of ['chassis', 'flyer', 'walker-hull', 'walker', 'cabin']) expect(colourOfArt(art, colours)).toBe(PAINTS.purple.hex);
    for (const art of ['wheel', 'cannon', 'engine', 'wing', 'spikes', 'turbo', 'propeller']) expect(colourOfArt(art, colours)).toBe(PAINTS.lime.hex);
  });

  it('stays on through fitting, swapping body, copying and Start again', () => {
    const { paint } = painted();
    expect(fit(painted(), 'wing', 'bonnet').paint).toEqual(paint);
    expect(switchBody(switchBody(painted(), 'helicopter'), 'car').paint).toEqual(paint);
    expect(cloneBuild(painted()).paint).toEqual(paint);
    expect(stripParts(switchBody(painted(), 'helicopter'))).toEqual({ body: 'helicopter', parts: {}, springs: {}, paint });
  });

  it('both coats show on a car with only starter parts', () => {
    const files = readdirSync('art/parts').filter((f) => readFileSync(`art/parts/${f}`, 'utf8').includes('currentColor'));
    expect(files).toEqual(expect.arrayContaining(['chassis.svg', 'cabin.svg', 'wheel.svg', 'cannon.svg', 'engine.svg']));
  });
});

describe('saved and sent paint', () => {
  it('comes back as it was saved', () => {
    expect(sanitiseBuild(JSON.parse(JSON.stringify(painted())), starters)).toEqual(painted());
    expect(sanitiseProfile({ build: painted() }, 'p1').build.paint).toEqual({ body: 'purple', parts: 'lime' });
  });

  it('a save from before there was paint is unchanged', () => {
    expect(sanitiseBuild(demoBuild(), starters)).toEqual(demoBuild());
    expect('paint' in sanitiseBuild(demoBuild(), starters)).toBe(false);
  });

  it('lets nothing through but colours on the palette', () => {
    for (const bad of [null, 'red', 7, [], {}, { body: '#ff0000' }, { body: 'red"/><script>' }, { body: 'toString' }, { body: '__proto__' }, { roof: 'red' }]) {
      expect(sanitisePaint(bad), JSON.stringify(bad)).toBeUndefined();
    }
    expect(sanitisePaint({ body: 'red', parts: 'nonsense', roof: 'blue' })).toEqual({ body: 'red' });
    expect(sanitiseBuild({ paint: { body: 'red' } }, starters)).toEqual({ ...emptyBuild(), paint: { body: 'red' } });
  });
});
