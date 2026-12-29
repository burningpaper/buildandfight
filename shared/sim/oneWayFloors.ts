/**
 * The floors of a tower, and what swings and rises between them (Skyscraper
 * Site). They hold vehicles up from above and let them through from below, so
 * a lift can carry you up through a floor with no hole in it.
 *
 * A floor holds up the whole of a vehicle or none of it. Judged wheel by
 * wheel, a car that just missed the edge hung there, its nose on the floor and
 * its wheels under it, and nothing a child could press would free it. Now it
 * drops, and comes back at the flag.
 */
import { CircleShape, PolygonShape, Vec2, type Body, type Contact, type Fixture } from 'planck';
import { topNear } from './movers.ts';
import type { FixtureTag } from './physicsWorld.ts';

const ONE_WAY = {
  /** With the bottom of any wheel or part this far under the floor, a vehicle has missed it, metres. Half a wheel: less, and it bumps up onto it. */
  missedBy: 0.2,
  /** ...as long as it's no further than this past the floor's end: the rear wheels may still be on something lower. */
  nearEnd: 1.2,
} as const;

/** Listen to 'pre-solve' with this. */
export function allOrNothing(contact: Contact): void {
  const [a, b] = [contact.getFixtureA(), contact.getFixtureB()];
  const deck = isStorey(a) ? a : isStorey(b) ? b : null;
  if (!deck) return;
  const rider = deck === a ? b : a;
  if (missed(rider.getBody(), deck)) contact.setEnabled(false);
}

const tagOf = (fixture: Fixture) => fixture.getUserData() as FixtureTag | null;
const isStorey = (fixture: Fixture) => tagOf(fixture)?.storey === true;

/** Whether any part of the vehicle this body belongs to is hanging below the floor. */
function missed(body: Body, deck: Fixture): boolean {
  return vehicleOf(body).some((one) => {
    for (let fixture = one.getFixtureList(); fixture; fixture = fixture.getNext()) {
      if (!fixture.isSensor() && lowPoints(fixture).some((point) => isUnder(point, deck))) return true;
    }
    return false;
  });
}

/** A chassis and its wheels, whichever of them you ask about. */
function vehicleOf(body: Body): Body[] {
  const found = [body];
  for (const one of found) {
    for (let edge = one.getJointList(); edge; edge = edge.next ?? null) if (edge.other && !found.includes(edge.other)) found.push(edge.other);
  }
  return found;
}

/** The corners of a part, or the bottom of a wheel, in the world. Corners, because a car climbing a ramp has its tail lower than its nose. */
function lowPoints(fixture: Fixture): { x: number; y: number }[] {
  const shape = fixture.getShape();
  const body = fixture.getBody();
  if (shape instanceof PolygonShape) return shape.m_vertices.map((corner) => body.getWorldPoint(corner));
  const { x, y } = body.getWorldPoint(shape instanceof CircleShape ? shape.getCenter() : Vec2.zero());
  return [{ x, y: y - shape.getRadius() }];
}

function isUnder({ x, y }: { x: number; y: number }, deck: Fixture): boolean {
  const at = deck.getBody().getPosition();
  const top = tagOf(deck)!.deck!;
  const past = Math.max(at.x + top[0]![0] - x, x - at.x - top[top.length - 1]![0]);
  return past < ONE_WAY.nearEnd && at.y + topNear(top, x - at.x) - y > ONE_WAY.missedBy;
}
