import { expect, test } from '@playwright/test';
import { audienceOf, bothAgreed, type Audience, type RoomSnapshot } from '../src/rooms/contracts';
import { audience, linhId, samId, snapshot } from './helpers/rooms';

const good = audience({ consent: { [linhId]: true, [samId]: null }, listeners: [{ user_id: 'u-mai', display_name: 'Mai' }, { user_id: 'u-gone', display_name: null }] });
const room = (fields: Record<string, unknown> = {}) => snapshot(fields) as unknown as RoomSnapshot;

test('a well-formed audience is read', () => {
  expect(audienceOf(room({ audience: good }))).toEqual(good);
});

test('a missing audience is undefined', () => {
  expect(audienceOf(room())).toBeUndefined();
});

test('a malformed audience is undefined', () => {
  for (const broken of [{ ...good, listeners: 'Mai' }, { ...good, listeners: [{ display_name: 'Mai' }] }, { ...good, cap: undefined },
    { ...good, consent: [] }, { ...good, consent: { [linhId]: 'yes' } }, { ...good, stopped_by: undefined }, 'yes', null]) {
    expect(audienceOf(room({ audience: broken }))).toBeUndefined();
  }
});

test('both agreed only when both participants say true', () => {
  const read = (consent: object) => ({ ...good, consent }) as unknown as Audience;
  expect(bothAgreed(read({ [linhId]: true, [samId]: null }), room())).toBe(false);
  expect(bothAgreed(read({ [linhId]: true, [samId]: true }), room())).toBe(true);
  // One seat is empty, so nobody has agreed for it.
  expect(bothAgreed(read({ [linhId]: true }), room({ participants: [room().participants[0]] }))).toBe(false);
});
