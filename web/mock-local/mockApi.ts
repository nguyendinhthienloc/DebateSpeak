// Fake API for clicking through the app with four accounts. Development only; see web/DEV_GUIDE.md.
// Everything lives in memory and resets when the dev server restarts.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { sampleFeedback, sampleMetrics } from './sampleFeedback';

const password = 'debate-practice';
const now = () => Date.now();
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

interface User {
  id: string; email: string; display_name: string; cefr_level: string; created_at: string; native_language: string | null; goals: string[];
  role: 'LEARNER' | 'ADMIN';
}
interface Session { id: string; user_id: string; created_at: string; last_used_at: string; device: string }
type Side = 'FOR' | 'AGAINST';
interface Seat { user_id: string; side: Side | null; is_creator: boolean; ready: boolean; input: 'VOICE' | 'TYPE' | null }
interface Room {
  id: string; code: string | null; status: 'LOBBY' | 'READY' | 'LIVE' | 'ENDED' | 'CANCELLED'; motion: string;
  format: 'FREE_FLOW' | 'TIMED_TURNS'; duration_seconds: number; random_sides: boolean; expires_at: number;
  started_at: number | null; ended_at: number | null; end_reason: string | null; ended_by: string | null; seats: Seat[];
  turns: { seq: number; user_id: string; text: string; at_ms: number; spoken?: boolean; unclear?: [number, number][]; flagged?: boolean }[];
  extension: { requested_by: string; status: 'PENDING' | 'ACCEPTED' | 'DECLINED'; expires_at: number } | null;
  report?: 'READY' | 'PROCESSING';
  /** The missing parts were asked for again and nobody has read the report since. */
  retrying?: boolean;
  rated?: boolean;
  /** What each person's report says about their own rating, by user id. */
  ratings?: Record<string, { status: 'NOT_RATED'; reason: string } | { status: 'RATED'; before: number; after: number; change: number }>;
  /** `admitted` keeps everyone who was let in, so a listener who was removed can still read why. */
  audience?: { allowed: boolean; code: string | null; consent: Record<string, boolean>; stopped_by: string | null; listeners: string[]; admitted: string[] };
}

const newUser = (email: string, display_name: string, cefr_level: string, role: User['role'] = 'LEARNER'): User =>
  ({ id: randomUUID(), email, display_name, cefr_level, created_at: iso(now()), native_language: null, goals: [], role });
// Three learners and an admin: enough for two rooms at once, or a third person at a full room.
const users = [
  newUser('linh@example.com', 'Linh', 'B1'), newUser('sam@example.com', 'Sam', 'B2'),
  newUser('mai@example.com', 'Mai', 'A2'), newUser('alex@example.com', 'Alex', 'C1', 'ADMIN'),
];
const passwords = new Map(users.map(user => [user.id, password]));
const startRating: Record<string, number> = { A2: 800, B1: 1000, B2: 1200, C1: 1400 };
/** Each person's rating, kept when they change their level. Mai's has just reached B1's start, so a level is suggested. */
const ratings = new Map<string, number>([[users[0].id, 1012], [users[2].id, 1003]]);
const ratingFor = (user: User) => ratings.get(user.id) ?? ratings.set(user.id, startRating[user.cefr_level] ?? 1000).get(user.id)!;
const profile = (user: User) => ({ ...user, rating: ratingFor(user), suggested_level: user === users[2] && user.cefr_level === 'A2' ? 'B1' : null });
const suspended = new Set<string>();
// Each sign-in is one session; both kinds of token point at it, so ending the session ends them all.
const sessions: Session[] = [];
const accessTokens = new Map<string, string>();
const refreshTokens = new Map<string, string>();
const endSessions = (ended: (session: Session) => boolean) => {
  for (const session of sessions.filter(ended)) sessions.splice(sessions.indexOf(session), 1);
};
const rooms: Room[] = [];
interface AbuseReport { id: string; created_at: number; room: Room; reporter: User; reported: User; reason: string; note: string; decided: boolean }
const reports: AbuseReport[] = [];
const topics = [
  ['Social media does more harm than good for teenagers', 'Society', 'B1'],
  ['Cities should ban private cars from the centre', 'Environment', 'B1'],
  ['Homework should be optional in secondary school', 'Education', 'B1'],
  ['Online friendships are as real as offline ones', 'Society', 'B2'],
  ['Video games should count as a sport', 'Culture', 'A2'],
  ['Schools should teach financial literacy', 'Education', 'A2'],
  ['Governments should fund ocean research before space travel', 'Science', 'C1'],
  ['Artificial intelligence will create more jobs than it destroys', 'Technology', 'C1'],
].map(([motion, category, cefr_level], index) => ({ id: `topic-${index + 1}`, motion, category, cefr_level, vocabulary: index ? [] : ['peer pressure', 'screen time'], is_active: true, version: 1 }));

const codeLetters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  for (;;) {
    const code = Array.from({ length: 8 }, () => codeLetters[Math.floor(Math.random() * codeLetters.length)]).join('');
    if (!rooms.some(room => room.code === code || room.audience?.code === code)) return code;
  }
}

// Linh starts with 23 finished debates (two pages) and Sam and Mai with their share; Alex has none, for the empty state.
for (let past = 1; past <= 23; past += 1) {
  const started = now() - past * 26 * 3_600_000;
  const [linh, sam, mai] = users;
  const partner = past % 3 ? sam : mai;
  rooms.push({
    id: randomUUID(), code: null, status: 'ENDED', motion: topics[past % topics.length].motion, format: 'FREE_FLOW', duration_seconds: 600,
    random_sides: true, expires_at: started, started_at: started, ended_at: started + (past % 4 ? 3 + (past % 7) : 10) * 60_000,
    end_reason: ['TIMER', 'MANUAL', 'CONCEDED', 'DISCONNECT'][past % 4], ended_by: past % 4 === 1 || past % 4 === 2 ? partner.id : null,
    seats: [linh, partner].map((user, index) => ({ user_id: user.id, side: (index + past) % 2 ? 'FOR' as const : 'AGAINST' as const, is_creator: index === 0, ready: true, input: 'VOICE' as const })),
    turns: [], extension: null, report: past === 1 ? 'PROCESSING' : past <= 4 ? 'READY' : undefined,
  });
}

// Linh's reports show each kind of rating line: a practice debate, a rated one, and one that was too short.
[{ status: 'NOT_RATED' as const, reason: 'PRACTICE' }, { status: 'RATED' as const, before: 1000, after: 1012, change: 12 }, { status: 'NOT_RATED' as const, reason: 'TOO_SHORT' }]
  .forEach((result, index) => { rooms[index].ratings = { [users[0].id]: result }; });

/** How far back a seeded debate is, for its sample numbers. A debate played on the mock is the newest. */
const seeded = rooms.length;
const ageOf = (room: Room) => {
  const index = rooms.indexOf(room);
  return index >= 0 && index < seeded ? index : 0;
};

/**
 * A debate that ends with at least four turns, taking turns from the first, gets the sample report: it quotes lines 1 to 4.
 * A real server sends PROCESSING first; the sample is written at once.
 */
const writeReport = (room: Room) => {
  const turns = room.turns.slice(0, 4);
  if (turns.length === 4 && turns.every((turn, index) => index === 0 || turn.user_id !== turns[index - 1].user_id)) room.report = 'READY';
  if (room.report && !room.ratings) rate(room);
};

/** The sample judge: whoever spoke first scores 62, the other 48. The formula is the planned one (docs/pa5/PLANNED_FEATURES.md, section 2). */
function rate(room: Room) {
  const people = room.seats.map(seat => users.find(user => user.id === seat.user_id)!);
  const words = (user: User) => room.turns.filter(turn => turn.user_id === user.id).map(turn => turn.text).join(' ').split(/\s+/).length;
  const reason = !room.rated ? 'PRACTICE' : people.some(user => words(user) < 100) ? 'TOO_SHORT' : undefined;
  const before = people.map(ratingFor);
  room.ratings = Object.fromEntries(people.map((user, index) => {
    if (reason) return [user.id, { status: 'NOT_RATED', reason }];
    const limit = (value: number, most: number) => Math.max(-most, Math.min(most, value));
    const expected = 50 + (before[index] - 1000) / 20 + limit((before[index] - before[1 - index]) / 100, 4);
    const change = limit(Math.round((room.turns[0].user_id === user.id ? 62 : 48) - expected), 20);
    ratings.set(user.id, before[index] + change);
    return [user.id, { status: 'RATED', before: before[index], after: before[index] + change, change }];
  }));
}

const spokenTurns = (lines: [number, number, string, [number, number][]?][]) =>
  lines.map(([who, at_ms, text, unclear], index) => ({ seq: index + 1, user_id: users[who].id, text, at_ms, spoken: index !== 4, unclear }));
// Linh's four latest debates have words, and so a sample report; all but the newest are complete.
rooms[3].turns = spokenTurns([
  [0, 2_000, 'Video games should count as a sport because players train every day.'],
  [1, 18_000, 'Training every day does not make something a sport.'],
  [0, 34_000, 'Millions of people watch the big tournaments.'],
  [1, 50_000, 'People watch cooking shows too.'],
  [0, 66_000, 'Cooking is not a competition with rules.'],
]);
rooms[2].turns = spokenTurns([
  [0, 3_000, 'Online friends can help you when you feel alone.'],
  [2, 20_000, 'But you cannot hug an online friend.'],
  [0, 37_000, 'Most of my friends from school talk to me online anyway.'],
  [2, 55_000, 'That is the same friend, not an online friend.'],
  [0, 72_000, 'Then the difference is smaller than people think.'],
]);
rooms[1].turns = spokenTurns([
  [0, 3_000, 'Homework should be optional because students is tired after school.'],
  [1, 19_000, 'Tired students can still do twenty minutes.'],
  [0, 35_000, 'Many studies show that homework does not help young children.'],
  [1, 52_000, 'Without homework nobody will practise at all.'],
  [0, 70_000, 'Practice can happen in class.'],
]);
// One report is waiting, so Alex's queue is not empty on a fresh start.
rooms[0].turns = spokenTurns([
  [0, 4_000, 'Um, private cars are very noisy, and they, they fill the streets.', [[26, 31]]],
  [1, 21_000, 'Noise is not a reason to ban something. Buses are noisy too.'],
  [0, 38_000, 'One bus carries fifty people. One car carries one.'],
  [1, 60_000, 'You are too slow to debate me.'],
  [0, 65_000, 'Please keep to the motion.'],
]);
reports.push({ id: randomUUID(), created_at: rooms[0].ended_at ?? now(), room: rooms[0], reporter: users[0], reported: users[1], reason: 'HARASSMENT', note: 'Kept insulting my English.', decided: false });

/** Applies expiry and the time limit before every read and write, like RoomService.settle. */
function settle(room: Room) {
  if ((room.status === 'LOBBY' || room.status === 'READY') && now() > room.expires_at) {
    Object.assign(room, { status: 'CANCELLED', end_reason: 'EXPIRED', ended_at: now(), code: null });
  }
  if (room.status === 'LIVE' && room.started_at && now() > room.started_at + room.duration_seconds * 1000) {
    Object.assign(room, { status: 'ENDED', end_reason: 'TIMER', ended_at: room.started_at + room.duration_seconds * 1000 });
    writeReport(room);
  }
  if (room.extension?.status === 'PENDING' && now() >= room.extension.expires_at) room.extension.status = 'DECLINED';
  if (room.audience && (room.status === 'ENDED' || room.status === 'CANCELLED')) { room.audience.code = null; removeListeners(room); }
}

const audienceCap = 5;
const allConsent = (room: Room) => room.seats.length === 2 && room.seats.every(seat => room.audience?.consent[seat.user_id]);

function removeListeners(room: Room) {
  for (const id of room.audience?.listeners.splice(0) ?? []) listeners.get(`${room.id}:${id}`)?.response.end();
}

/** Listeners get no code and no answers; before the start, a debater gets only their own. */
function audienceFor(room: Room, me: User) {
  const { audience } = room;
  if (!audience) return {};
  const seated = room.seats.some(seat => seat.user_id === me.id);
  const started = room.status === 'LIVE' || room.status === 'ENDED';
  return {
    ...(seated ? {} : { viewer: 'LISTENER' }),
    audience: { allowed: audience.allowed, code: seated ? audience.code : null, cap: audienceCap, stopped_by: audience.stopped_by,
      consent: Object.fromEntries(room.seats.filter(seat => seated && (started || seat.user_id === me.id)).map(seat => [seat.user_id, audience.consent[seat.user_id] ?? null])),
      listeners: audience.listeners.map(id => ({ user_id: id, display_name: users.find(user => user.id === id)?.display_name ?? null })) },
  };
}

/** Typed debates only: the mock has no speech-to-text. Linh's two latest debates have spoken samples. */
const hasTranscript = (room: Room) => room.status === 'ENDED' && room.turns.length > 0;

function view(room: Room, me: User) {
  const seated = room.seats.some(seat => seat.user_id === me.id);
  return {
    id: room.id, code: seated ? room.code : null, status: room.status, motion: room.motion, format: room.format,
    duration_seconds: room.duration_seconds, expires_at: iso(room.expires_at),
    started_at: room.started_at ? iso(room.started_at) : null, ended_at: room.ended_at ? iso(room.ended_at) : null,
    end_reason: room.end_reason, ended_by: room.ended_by, server_now: iso(now()),
    ...(room.rated === undefined ? {} : { rated: room.rated }),
    ...audienceFor(room, me),
    ...(seated && (room.status === 'LIVE' || room.status === 'ENDED') ? { can_report: true } : {}),
    ...(room.status === 'LIVE' && room.seats.some(seat => seat.input === 'VOICE') ? { captions: 'ON' } : {}),
    ...(seated && hasTranscript(room) ? { has_transcript: true } : {}),
    ...(seated && room.status === 'ENDED' ? { report_status: room.report ?? 'UNAVAILABLE' } : {}),
    extension: room.extension && { ...room.extension, expires_at: iso(room.extension.expires_at) },
    participants: room.seats.map(seat => ({ ...seat, display_name: users.find(user => user.id === seat.user_id)?.display_name ?? 'Learner' })),
  };
}

const line = (turn: Room['turns'][number]) => ({ id: String(turn.seq), user_id: turn.user_id, at_ms: turn.at_ms, text: turn.text, source: turn.spoken ? 'SPOKEN' : 'TYPED',
  ...(turn.unclear ? { unclear: turn.unclear } : {}), ...(turn.spoken ? { flagged: turn.flagged ?? false } : {}) });

function deviceName(agent = '') {
  const browser = /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : 'Browser';
  return `${browser} on ${/Windows/.test(agent) ? 'Windows' : /Android/.test(agent) ? 'Android' : /Mac OS/.test(agent) ? 'macOS' : 'this computer'}`;
}

function signIn(user: User, request: IncomingMessage): Session {
  const session = { id: randomUUID(), user_id: user.id, created_at: iso(now()), last_used_at: iso(now()), device: deviceName(request.headers['user-agent']) };
  sessions.push(session);
  return session;
}

function tokens(user: User, session: Session, response: ServerResponse) {
  const access = randomUUID();
  const refresh = randomUUID();
  accessTokens.set(access, session.id);
  refreshTokens.set(refresh, session.id);
  response.setHeader('Set-Cookie', `mock_refresh=${refresh}; Path=/api/v1/auth; HttpOnly; SameSite=Lax`);
  const { native_language: _language, goals: _goals, ...plain } = user;
  return { access_token: access, token_type: 'bearer', expires_in: 3600, user: plain };
}

async function body(request: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of request) text += chunk;
  try { return text ? JSON.parse(text) : {}; } catch { return {}; }
}

type Reply = [number, unknown?];
const fail = (status: number, code: string): Reply => [status, { code }];

async function handle(request: IncomingMessage, response: ServerResponse): Promise<Reply> {
  const url = new URL(request.url ?? '/', 'http://local');
  const path = url.pathname.replace(/^\/api\/v1/, '');
  const method = request.method ?? 'GET';
  const input = method === 'GET' ? {} : await body(request);
  const cookie = /mock_refresh=([^;]+)/.exec(request.headers.cookie ?? '')?.[1];

  if (path === '/auth/login' && method === 'POST') {
    const user = users.find(item => item.email === String(input.email).toLowerCase());
    if (!user || passwords.get(user.id) !== input.password) return fail(401, 'invalid_credentials');
    if (suspended.has(user.id)) return fail(403, 'account_suspended');
    return [200, tokens(user, signIn(user, request), response)];
  }
  if (path === '/auth/register' && method === 'POST') {
    const email = String(input.email).toLowerCase();
    if (users.some(user => user.email === email)) return fail(409, 'email_taken');
    const user = newUser(email, String(input.display_name || email.split('@')[0]), String(input.cefr_level || 'B1'));
    users.push(user);
    passwords.set(user.id, String(input.password));
    const { native_language: _language, goals: _goals, ...plain } = user;
    return [201, plain];
  }
  if (path === '/auth/refresh' && method === 'POST') {
    const session = sessions.find(item => item.id === (cookie && refreshTokens.get(cookie)));
    const user = users.find(item => item.id === session?.user_id);
    if (!user || !session || !cookie) return fail(401, 'no_session');
    refreshTokens.delete(cookie);
    return [200, tokens(user, session, response)];
  }
  if (path === '/auth/logout' && method === 'POST') {
    const ended = cookie && refreshTokens.get(cookie);
    endSessions(session => session.id === ended);
    response.setHeader('Set-Cookie', 'mock_refresh=; Path=/api/v1/auth; Max-Age=0');
    return [204];
  }

  const bearer = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
  const session = sessions.find(item => item.id === (bearer && accessTokens.get(bearer)));
  const me = users.find(user => user.id === session?.user_id);
  if (!me || !session) return fail(401, 'unauthorized');
  session.last_used_at = iso(now());

  if (path === '/users/me' && method === 'GET') return [200, profile(me)];
  if (path === '/users/me' && method === 'PATCH') { ratingFor(me); Object.assign(me, input, { native_language: (input.native_language ?? me.native_language) || null }); return [200, profile(me)]; }
  if (path === '/users/me' && method === 'DELETE') {
    if (passwords.get(me.id) !== input.password) return fail(403, 'invalid_password');
    endSessions(item => item.user_id === me.id);
    users.splice(users.indexOf(me), 1);
    return [202, { status: 'scheduled' }];
  }
  if (path === '/auth/sessions' && method === 'GET') {
    return [200, { sessions: sessions.filter(item => item.user_id === me.id)
      .map(({ user_id: _user, ...item }) => ({ ...item, current: item.id === session.id })) }];
  }
  const revoke = /^\/auth\/sessions\/([0-9a-f-]{36})$/.exec(path);
  if (revoke && method === 'DELETE') {
    endSessions(item => item.id === revoke[1] && item.user_id === me.id);
    return [204];
  }
  if (path.startsWith('/admin/')) {
    if (me.role !== 'ADMIN') return fail(403, 'forbidden');
    const row = (item: AbuseReport) => {
      settle(item.room);
      return { id: item.id, created_at: iso(item.created_at), reason: item.reason, motion: item.room.motion, room_live: item.room.status === 'LIVE',
        reported_name: item.reported.display_name, reporter_name: item.reporter.display_name };
    };
    if (path === '/admin/reports' && method === 'GET') {
      return [200, { reports: reports.filter(item => !item.decided).map(row).sort((a, b) => Number(b.room_live) - Number(a.room_live)).slice(0, 50) }];
    }
    const reportPath = /^\/admin\/reports\/([0-9a-f-]{36})(\/resolve)?$/.exec(path);
    if (reportPath) {
      const item = reports.find(report => report.id === reportPath[1]);
      if (!item) return fail(404, 'report_not_found');
      const own = item.room.seats.some(seat => seat.user_id === me.id);
      if (!reportPath[2]) {
        const before = item.created_at - (item.room.started_at ?? 0);
        return [200, { ...row(item), note: item.note, own_debate: own, context: item.room.turns.filter(turn => turn.at_ms <= before).slice(-10)
          .map(turn => ({ name: users.find(user => user.id === turn.user_id)?.display_name ?? 'Learner', text: turn.text })) }];
      }
      if (own) return fail(403, 'own_debate');
      const live = row(item).room_live;
      if (item.decided || (input.action === 'END_DEBATE' && !live)) return fail(409, 'report_changed');
      if (!['DISMISS', 'END_DEBATE', 'SUSPEND'].includes(String(input.action)) || !String(input.reason ?? '').trim()) return fail(422, 'invalid_decision');
      item.decided = true;
      if (input.action !== 'DISMISS' && live) Object.assign(item.room, { status: 'ENDED', end_reason: 'MODERATED', ended_by: null, ended_at: now() });
      if (input.action === 'SUSPEND') { suspended.add(item.reported.id); endSessions(entry => entry.user_id === item.reported.id); }
      return [200, { status: 'resolved' }];
    }
    if (path === '/admin/topics' && method === 'GET') return [200, { topics }];
    const action = /^\/admin\/users\/([0-9a-f-]{36})\/(suspend|reactivate)$/.exec(path);
    const target = users.find(user => (action ? user.id === action[1] : user.email === url.searchParams.get('email')?.toLowerCase()));
    if (!target) return fail(404, 'user_not_found');
    if (action && method === 'POST') {
      if (action[2] === 'reactivate') suspended.delete(target.id);
      else { suspended.add(target.id); endSessions(item => item.user_id === target.id); }
    }
    const { id, email, display_name, role, created_at } = target;
    return [200, { id, email, display_name, role, created_at, is_suspended: suspended.has(id) }];
  }
  if (path === '/topics' && method === 'GET') {
    return [200, { topics: topics.filter(topic => topic.is_active).map(({ id, motion, category, cefr_level, vocabulary }) => ({ id, motion, category, cefr_level, vocabulary })) }];
  }
  if (path.startsWith('/topics')) {
    if (me.role !== 'ADMIN') return fail(403, 'forbidden');
    const { version, ...fields } = input;
    if (path === '/topics' && method === 'POST') {
      const topic = { id: `topic-${topics.length + 1}`, is_active: true, version: 1, ...fields } as typeof topics[number];
      topics.push(topic);
      return [201, topic];
    }
    const topic = topics.find(item => `/topics/${item.id}` === path);
    if (!topic || method !== 'PATCH') return fail(404, 'topic_not_found');
    if (version !== topic.version) return fail(409, 'stale_version');
    Object.assign(topic, fields, { version: topic.version + 1 });
    return [200, topic];
  }
  if (path === '/me/progress' && method === 'GET') {
    rooms.forEach(settle);
    // The caller's last five finished reports, oldest first, with the same numbers as each report page.
    const ready = rooms.filter(item => item.report === 'READY' && item.seats.some(seat => seat.user_id === me.id))
      .sort((a, b) => (a.ended_at ?? 0) - (b.ended_at ?? 0)).slice(-5);
    const values = ready.map(item => sampleMetrics(ageOf(item)));
    const ids = ready.map(item => item.id);
    return [200, {
      reports: ready.map(item => ({ room_id: item.id, ended_at: iso(item.ended_at ?? 0) })),
      metrics: Object.fromEntries((['words_per_minute', 'fillers_per_100_words', 'longest_pause_ms', 'lexical_diversity'] as const)
        .map(name => [name, values.map(value => value[name])])),
      // Every sample report has these two notes on the caller's own lines.
      recurring: ids.length < 2 ? [] : [
        { kind: 'EVIDENCE', label: 'Sample pattern, no AI: a claim with nothing to back it up.', room_ids: ids },
        { kind: 'CLARITY', label: 'Sample pattern, no AI: the sentence starts before the main idea is ready.', room_ids: ids },
      ],
    }];
  }
  if (path === '/me/debates' && method === 'GET') {
    rooms.forEach(settle);
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const mine = rooms.filter(item => item.status === 'ENDED' && item.seats.some(seat => seat.user_id === me.id))
      .sort((a, b) => (b.ended_at ?? 0) - (a.ended_at ?? 0));
    return [200, { next_page: mine.length > page * 20 ? page + 1 : null, debates: mine.slice((page - 1) * 20, page * 20).map(item => ({
      room_id: item.id, motion: item.motion, side: item.seats.find(seat => seat.user_id === me.id)?.side,
      partner_name: users.find(user => user.id !== me.id && item.seats.some(seat => seat.user_id === user.id))?.display_name ?? null,
      started_at: iso(item.started_at ?? 0), ended_at: iso(item.ended_at ?? 0), end_reason: item.end_reason, report_status: item.report ?? 'UNAVAILABLE',
      ...(hasTranscript(item) ? { has_transcript: true } : {}),
    })) }];
  }

  if (path === '/rooms' && method === 'POST') {
    const topic = topics.find(item => item.id === input.topic_id && item.is_active);
    const minutes = Number(input.duration_minutes);
    if (!topic || ![5, 10, 15, 20].includes(minutes)) return fail(422, 'invalid_room');
    const side = input.side === 'FOR' || input.side === 'AGAINST' ? input.side : null;
    const room: Room = {
      id: randomUUID(), code: newCode(), status: 'LOBBY', motion: topic.motion,
      format: input.format === 'TIMED_TURNS' ? 'TIMED_TURNS' : 'FREE_FLOW',
      duration_seconds: input.format === 'TIMED_TURNS' ? 390 : minutes * 60, random_sides: side === null,
      expires_at: now() + 30 * 60_000, started_at: null, ended_at: null, end_reason: null, ended_by: null,
      seats: [{ user_id: me.id, side, is_creator: true, ready: false, input: null }], turns: [], extension: null,
      rated: input.rated === true,
      audience: { allowed: false, code: null, consent: {}, stopped_by: null, listeners: [], admitted: [] },
    };
    rooms.push(room);
    return [201, view(room, me)];
  }

  if ((path === '/rooms/lookup' || path === '/rooms/join') && method === 'POST') {
    rooms.forEach(settle);
    const room = rooms.find(item => item.code !== null && item.code === String(input.code).toUpperCase());
    if (!room) return fail(404, 'invite_invalid');
    const seated = room.seats.some(seat => seat.user_id === me.id);
    if (path === '/rooms/lookup') {
      if (!seated && room.seats.length === 2) return fail(409, 'room_full');
      const creator = room.seats.find(seat => seat.is_creator)!;
      return [200, { room_id: seated ? room.id : null, motion: room.motion, format: room.format, duration_seconds: room.duration_seconds,
        creator_name: users.find(user => user.id === creator.user_id)?.display_name, stance_mode: room.random_sides ? 'RANDOM' : 'CREATOR_PICKS', rated: room.rated }];
    }
    if (seated) return [200, view(room, me)];
    if (room.seats.length === 2) return fail(409, 'room_full');
    const creator = room.seats[0];
    if (room.random_sides) creator.side = Math.random() < 0.5 ? 'FOR' : 'AGAINST';
    room.seats.push({ user_id: me.id, side: creator.side === 'FOR' ? 'AGAINST' : 'FOR', is_creator: false, ready: false, input: null });
    room.status = 'READY';
    // A listener who takes the seat is a debater from now on.
    if (room.audience) for (const list of ['listeners', 'admitted'] as const) room.audience[list] = room.audience[list].filter(id => id !== me.id);
    return [200, view(room, me)];
  }

  if ((path === '/rooms/watch/lookup' || path === '/rooms/watch') && method === 'POST') {
    rooms.forEach(settle);
    const room = rooms.find(item => item.audience?.code && item.audience.code === String(input.code).toUpperCase());
    if (!room?.audience) return fail(404, 'invite_invalid');
    const { audience } = room;
    const seated = room.seats.some(seat => seat.user_id === me.id);
    const closed = audience.stopped_by !== null || (room.status === 'LIVE' && !allConsent(room));
    const full = audience.listeners.length >= audienceCap && !audience.listeners.includes(me.id);
    if (path === '/rooms/watch/lookup') {
      return [200, { room_id: seated ? room.id : null, motion: room.motion, format: room.format, duration_seconds: room.duration_seconds,
        debaters: room.seats.map(seat => users.find(user => user.id === seat.user_id)?.display_name ?? 'Learner'), state: closed ? 'CLOSED' : full ? 'FULL' : 'OPEN' }];
    }
    if (seated) return [200, view(room, me)];
    if (closed) return fail(403, 'listeners_not_agreed');
    if (full) return fail(409, 'audience_full');
    for (const list of [audience.listeners, audience.admitted]) if (!list.includes(me.id)) list.push(me.id);
    return [200, view(room, me)];
  }

  const match = /^\/rooms\/([0-9a-f-]{36})(\/[a-z]+(?:\/\d+\/flag|\/retry|\/consent)?)?$/.exec(path);
  const room = match && rooms.find(item => item.id === match[1]);
  const visiting = room?.audience?.admitted.includes(me.id);
  if (!room || !(visiting || room.seats.some(seat => seat.user_id === me.id))) return fail(404, 'room_not_found');
  settle(room);
  const action = match[2] ?? '';
  if (visiting) {
    if (action === '' && method === 'GET') return [200, view(room, me)];
    if (room.status !== 'LIVE' || !room.audience?.listeners.includes(me.id)) return fail(403, 'not_listening');
    if (action === '/token' && method === 'POST') return [200, { token: [room.id, me.id, 'listen'].join(':'), url: 'mock' }];
    if (action !== '/turns' || method !== 'GET') return fail(403, 'listeners_only_listen');
  }
  const seat = room.seats.find(item => item.user_id === me.id)!;

  if (action === '' && method === 'GET') return [200, view(room, me)];
  if (action === '/cancel' && method === 'POST') {
    if (!seat.is_creator) return fail(403, 'not_creator');
    if (room.status !== 'LOBBY' && room.status !== 'READY') return fail(409, 'invalid_state');
    Object.assign(room, { status: 'CANCELLED', end_reason: 'CANCELLED', ended_at: now(), code: null });
    return [200, view(room, me)];
  }
  if (action === '/audience' && method === 'PUT' && room.audience) {
    if (!seat.is_creator) return fail(403, 'not_creator');
    if (room.status !== 'LOBBY' && room.status !== 'READY') return fail(409, 'invalid_state');
    const allowed = input.allowed === true;
    if (allowed !== room.audience.allowed) Object.assign(room.audience, { allowed, code: allowed ? newCode() : null, consent: {} });
    if (!allowed) removeListeners(room);
    return [200, view(room, me)];
  }
  if (action === '/audience/consent' && method === 'PUT' && room.audience) {
    const consent = input.consent === true;
    if (!room.audience.allowed || (room.status !== 'READY' && (consent || room.status !== 'LIVE'))) return fail(409, 'invalid_state');
    room.audience.consent[me.id] = consent;
    if (room.status === 'LIVE') { room.audience.stopped_by ??= me.id; removeListeners(room); }
    return [200, view(room, me)];
  }
  if (action === '/leave' && method === 'POST') {
    if (room.status !== 'LOBBY' && room.status !== 'READY') return fail(409, 'invalid_state');
    if (seat.is_creator) {
      Object.assign(room, { status: 'CANCELLED', end_reason: 'CANCELLED', ended_at: now(), code: null });
    } else {
      room.seats = room.seats.filter(item => item !== seat);
      // A yes was for this partner. The next one gets a new question.
      if (room.audience) room.audience.consent = {};
      for (const other of room.seats) { other.ready = false; other.input = null; if (room.random_sides) other.side = null; }
      Object.assign(room, { status: 'LOBBY', expires_at: now() + 30 * 60_000 });
    }
    return [200, view(room, me)];
  }
  if (action === '/ready' && method === 'PUT') {
    if (room.status !== 'READY') return fail(409, 'invalid_state');
    if (input.consent !== true) return fail(422, 'consent_required');
    Object.assign(seat, { ready: true, input: input.input === 'TYPE' ? 'TYPE' : 'VOICE' });
    if (room.seats.length === 2 && room.seats.every(item => item.ready)) {
      Object.assign(room, { status: 'LIVE', started_at: now() + 3000 });
      if (!allConsent(room)) removeListeners(room);
    }
    return [200, view(room, me)];
  }
  if (action === '/ready' && method === 'DELETE') {
    if (room.status !== 'READY') return fail(409, 'invalid_state');
    Object.assign(seat, { ready: false, input: null });
    return [200, view(room, me)];
  }
  if (action === '/end' && method === 'POST') {
    if (room.status !== 'LIVE') return fail(409, 'invalid_state');
    Object.assign(room, { status: 'ENDED', end_reason: input.reason === 'DISCONNECT' || input.reason === 'CONCEDED' ? input.reason : 'MANUAL', ended_by: me.id, ended_at: now() });
    writeReport(room);
    return [200, view(room, me)];
  }
  if (action === '/reports' && method === 'POST') {
    const other = users.find(user => user.id !== me.id && room.seats.some(item => item.user_id === user.id));
    if ((room.status !== 'LIVE' && room.status !== 'ENDED') || !other) return fail(409, 'invalid_state');
    const note = String(input.note ?? '');
    if (!['HARASSMENT', 'HATE', 'SEXUAL', 'OTHER'].includes(String(input.reason)) || note.length > 500) return fail(422, 'invalid_report');
    const same = reports.find(item => item.room === room && item.reporter === me && item.reason === input.reason && item.note === note);
    const report = same ?? { id: randomUUID(), created_at: now(), room, reporter: me, reported: other, reason: String(input.reason), note, decided: false };
    if (!same) reports.push(report);
    return [201, { id: report.id }];
  }
  if (action === '/extension' && method === 'POST') {
    const { extension, started_at } = room;
    if (room.status !== 'LIVE' || room.format !== 'FREE_FLOW' || !started_at || now() < started_at) return fail(409, 'invalid_state');
    if (input.action === 'REQUEST') {
      if (extension || started_at + room.duration_seconds * 1000 - now() <= 15_000) return fail(409, 'extension_unavailable');
      room.extension = { requested_by: me.id, status: 'PENDING', expires_at: now() + 20_000 };
      return [200, view(room, me)];
    }
    if (extension?.status !== 'PENDING' || extension.requested_by === me.id) return fail(409, 'extension_unavailable');
    if (input.action !== 'ACCEPT' && input.action !== 'DECLINE') return fail(422, 'invalid_action');
    extension.status = input.action === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
    if (input.action === 'ACCEPT') room.duration_seconds += 120;
    return [200, view(room, me)];
  }
  if (action === '/turns' && method === 'POST') {
    if (room.status !== 'LIVE') return fail(409, 'invalid_state');
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    if (text.length < 1 || text.length > 500) return fail(422, 'invalid_text');
    const turn = { seq: room.turns.length + 1, user_id: me.id, text, at_ms: Math.max(0, now() - (room.started_at ?? now())) };
    room.turns.push(turn);
    return [201, turn];
  }
  if (action === '/transcript' && method === 'GET') {
    if (!hasTranscript(room)) return fail(404, 'no_transcript');
    return [200, { status: room === rooms[0] ? 'PARTIAL' : 'COMPLETE', motion: room.motion, started_at: iso(room.started_at ?? 0),
      participants: room.seats.map(item => ({ user_id: item.user_id, side: item.side, display_name: users.find(user => user.id === item.user_id)?.display_name ?? null })),
      lines: room.turns.map(line) }];
  }
  const flag = /^\/transcript\/(\d+)\/flag$/.exec(action);
  if (flag) {
    const turn = room.turns.find(item => String(item.seq) === flag[1]);
    if (!turn || !hasTranscript(room)) return fail(404, 'no_line');
    if (turn.user_id !== me.id || !turn.spoken) return fail(403, 'not_your_spoken_line');
    turn.flagged = method === 'PUT';
    return [200, line(turn)];
  }
  if (action.startsWith('/feedback')) {
    if (!room.report) return fail(404, 'no_feedback');
    const sample = () => ({ ...sampleFeedback(room.turns.map(line), room.motion, me.id, room.report === 'READY', ageOf(room)),
      ...(room.ratings?.[me.id] ? { rating: room.ratings[me.id] } : {}) });
    const writing = () => ({ ...sample(), can_retry: false, evidence: { status: 'PROCESSING' }, practice: { status: 'PROCESSING' } });
    if (action === '/feedback' && method === 'GET') {
      if (!room.retrying) return [200, sample()];
      const body = writing();
      room.retrying = false;
      room.report = 'READY';
      return [200, body];
    }
    if (action === '/feedback/retry' && method === 'POST') {
      // The first read after this still says the parts are being written; the one after has them.
      room.retrying = true;
      return [202, writing()];
    }
  }
  if (action === '/turns' && method === 'GET') {
    const after = Number(url.searchParams.get('after') ?? 0);
    return [200, { turns: room.turns.filter(turn => turn.seq > after) }];
  }
  if (action === '/token' && method === 'POST') {
    if (room.status !== 'LIVE') return fail(409, 'room_not_live');
    return [200, { token: [room.id, me.id, room.seats.find(item => item !== seat)?.user_id].join(':'), url: 'mock' }];
  }
  return fail(501, 'not_in_mock');
}

// Who is listening in each room, for mockAudio.ts. Keyed by "room:user".
const listeners = new Map<string, { response: ServerResponse; muted: boolean }>();

/** GET streams the partner's events; POST passes one event on to the partner, and to anyone listening. */
async function relay(request: IncomingMessage, response: ServerResponse) {
  const [room, me, partner] = (new URL(request.url ?? '/', 'http://local').searchParams.get('token') ?? '').split(':');
  const audience = () => rooms.find(item => item.id === room)?.audience?.listeners ?? [];
  if (partner === 'listen') {
    if (request.method !== 'GET' || !audience().includes(me)) { response.statusCode = 403; return response.end(); }
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    response.write(': open\n\n');
    const entry = { response, muted: true };
    listeners.set(`${room}:${me}`, entry);
    request.on('close', () => { if (listeners.get(`${room}:${me}`) === entry) listeners.delete(`${room}:${me}`); });
    return;
  }
  const seats = rooms.find(item => item.id === room)?.seats.map(seat => seat.user_id) ?? [];
  if (!seats.includes(me) || !seats.includes(partner)) { response.statusCode = 403; return response.end(); }
  const mine = `${room}:${me}`;
  const theirs = `${room}:${partner}`;
  const tell = (key: string, event: unknown) => listeners.get(key)?.response.write(`data: ${JSON.stringify(event)}\n\n`);
  if (request.method === 'POST') {
    const event = await body(request);
    const self = listeners.get(mine);
    if (event.type === 'level' || event.type === 'turn') audience().forEach(id => tell(`${room}:${id}`, { ...event, from: me }));
    if (event.type === 'state') {
      if (self) self.muted = event.muted === true;
      tell(theirs, { type: 'partner', present: true, muted: event.muted === true });
    } else tell(theirs, event);
    response.statusCode = self ? 204 : 409;
    return response.end();
  }
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  response.write(': open\n\n');
  const entry = { response, muted: true };
  listeners.set(mine, entry);
  const other = listeners.get(theirs);
  if (other) tell(mine, { type: 'partner', present: true, muted: other.muted });
  tell(theirs, { type: 'partner', present: true, muted: true });
  request.on('close', () => {
    if (listeners.get(mine) !== entry) return;
    listeners.delete(mine);
    tell(theirs, { type: 'partner', present: false, muted: false });
  });
}

export function mockApi(): Plugin {
  return {
    name: 'debatespeak-mock-api',
    // Before the app, so debateAudio.ts finds the stand-in for LiveKit.
    transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: '/mock-local/mockAudio.ts' }, injectTo: 'head-prepend' }],
    configureServer(server) {
      server.middlewares.use('/mock-audio', (request, response) => { void relay(request, response); });
      server.middlewares.use('/api/v1', (request, response) => {
        request.url = `/api/v1${request.url ?? ''}`;
        handle(request, response).then(([status, payload]) => {
          response.statusCode = status;
          if (payload === undefined) return response.end();
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify(payload));
        }, error => { response.statusCode = 500; response.end(String(error)); });
      });
      server.httpServer?.once('listening', () => {
        const lines = users.map(user => `  http://${user.display_name.toLowerCase()}.localhost:5174  ${user.email}${user.role === 'ADMIN' ? '  (admin)' : ''}`);
        server.config.logger.info(`\n  Mock API on, password "${password}". One address per person keeps their sign-ins apart:\n${lines.join('\n')}\n`);
      });
    },
  };
}
