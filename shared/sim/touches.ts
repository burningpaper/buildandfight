/** What a vehicle's pieces are touching: the ground, a rock or something it's riding, but never another car. */
import { Vec2, type Body, type Contact } from 'planck';
import type { Down } from './down.ts';
import type { FixtureTag } from './physicsWorld.ts';

/** The body's touches with anything that isn't a car. */
function* worldTouches(body: Body): Generator<Contact> {
  for (let edge = body.getContactList(); edge; edge = edge.next) {
    const contact = edge.contact;
    // A platform being passed through from below isn't touched.
    if (!contact.isTouching() || !contact.isEnabled()) continue;
    const other = contact.getFixtureA().getBody() === body ? contact.getFixtureB() : contact.getFixtureA();
    const tag = other.getUserData() as FixtureTag | undefined;
    if (tag?.kind === 'ground' || tag?.kind === 'prop') yield contact;
  }
}

/** True on a train, a lift or a crane. */
export function onMover(body: Body): boolean {
  for (const contact of worldTouches(body)) {
    if ([contact.getFixtureA(), contact.getFixtureB()].some((f) => (f.getUserData() as FixtureTag | null)?.deck)) return true;
  }
  return false;
}

export function touchesWorld(body: Body): boolean {
  return !worldTouches(body).next().done;
}

/** Which way the most level thing under a wheel faces, in the vehicle's own heights (down.ts), or null if it touches nothing. */
export function normalUnder(wheel: Body, down: Down): Vec2 | null {
  let best: Vec2 | null = null;
  for (const contact of worldTouches(wheel)) {
    const manifold = contact.getWorldManifold(null);
    if (!manifold) continue;
    // Planck's normal points from fixture A to fixture B; this one points at the wheel.
    const towards = contact.getFixtureB().getBody() === wheel ? 1 : -1;
    const normal = new Vec2(manifold.normal.x * towards, down.own(manifold.normal.y * towards));
    if (!best || normal.y > best.y) best = normal;
  }
  return best;
}
