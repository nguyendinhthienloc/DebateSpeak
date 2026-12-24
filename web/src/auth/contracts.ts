import { reportReasons, type ReportReason } from '../rooms/contracts';

/** Frontend subset of docs/architecture/G1_SPEC_BUILD1.md. */
export const cefrLevels = ['A2', 'B1', 'B2', 'C1'] as const;
export type CefrLevel = typeof cefrLevels[number];

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  display_name?: string;
  cefr_level: CefrLevel;
}

export const userRoles = ['LEARNER', 'ADMIN'] as const;
export type UserRole = typeof userRoles[number];

export interface UserResponse {
  id: string;
  email: string;
  display_name: string;
  cefr_level: CefrLevel;
  created_at: string;
  /** Optional until the backend sends it; absence means LEARNER. */
  role?: UserRole;
}

export interface ProfileResponse extends UserResponse {
  native_language: string | null;
  goals: string[];
  /** The learner's private debate rating and a suggested next level (FR-66). Read them through src/rooms/rating.ts. */
  rating?: unknown;
  suggested_level?: unknown;
}

export type ProfileUpdate = Partial<Pick<ProfileResponse, 'display_name' | 'cefr_level' | 'native_language' | 'goals'>>;

export interface ActiveSession {
  id: string;
  created_at: string;
  last_used_at: string;
  device: string | null;
  current: boolean;
}

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_suspended: boolean;
  created_at: string;
}

export const reportActions = ['DISMISS', 'END_DEBATE', 'SUSPEND'] as const;
export type ReportAction = typeof reportActions[number];

/** One undecided abuse report in the queue: no note, no transcript. */
export interface ReportRow {
  id: string;
  created_at: string;
  reason: ReportReason;
  motion: string;
  room_live: boolean;
  reported_name: string;
  reporter_name: string;
}

/** A report that was opened, with the least context needed to judge it. */
export interface Report extends ReportRow {
  note: string;
  own_debate: boolean;
  context: { name: string; text: string }[];
}

/** A motion as admins manage it: retired ones included. `version` rises with every save. */
export interface AdminTopic {
  id: string;
  motion: string;
  category: string;
  cefr_level: string;
  vocabulary: string[];
  is_active: boolean;
  version: number;
}

export type TopicInput = Pick<AdminTopic, 'motion' | 'category' | 'vocabulary'> & { cefr_level: CefrLevel };

export function isAdminTopic(value: unknown): value is AdminTopic {
  return isRecord(value) && typeof value.id === 'string' && typeof value.motion === 'string' && typeof value.category === 'string'
    && typeof value.cefr_level === 'string' && typeof value.is_active === 'boolean' && typeof value.version === 'number'
    && Array.isArray(value.vocabulary) && value.vocabulary.every(word => typeof word === 'string');
}

export interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: UserResponse;
}

export type AuthField = 'action' | 'email' | 'password' | 'display_name' | 'cefr_level' | 'code'
  | 'native_language' | 'goals' | 'reason' | 'motion' | 'category' | 'vocabulary';
export type FieldErrors = Partial<Record<AuthField, string>>;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === 'string' && uuidPattern.test(value);
const isDisplayName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && [...value].length <= 80;
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && [...value].length <= max;

function isUtcTimestamp(value: unknown): value is string {
  if (typeof value !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/i.test(value)) return false;
  const timestamp = Date.parse(value);
  // Date.parse can normalize impossible dates such as February 30. Reject them.
  return Number.isFinite(timestamp)
    && new Date(timestamp).toISOString().slice(0, 19) === value.slice(0, 19).toUpperCase();
}

export function isUserResponse(value: unknown): value is UserResponse {
  return isRecord(value)
    && isUuid(value.id)
    && isEmail(value.email)
    && isDisplayName(value.display_name)
    && cefrLevels.includes(value.cefr_level as CefrLevel)
    && isUtcTimestamp(value.created_at)
    && (value.role === undefined || userRoles.includes(value.role as UserRole));
}

export function isProfileResponse(value: unknown): value is ProfileResponse {
  return isUserResponse(value) && isRecord(value)
    && (value.native_language === null || isText(value.native_language, 64))
    && Array.isArray(value.goals) && value.goals.length <= 5
    && value.goals.every(goal => isText(goal, 120));
}

function isActiveSession(value: unknown): value is ActiveSession {
  return isRecord(value) && isUuid(value.id)
    && isUtcTimestamp(value.created_at) && isUtcTimestamp(value.last_used_at)
    && (value.device === null || isText(value.device, 120))
    && typeof value.current === 'boolean';
}

export function isSessionList(value: unknown): value is { sessions: ActiveSession[] } {
  return isRecord(value) && Array.isArray(value.sessions) && value.sessions.every(isActiveSession);
}

export function isAdminUser(value: unknown): value is AdminUser {
  return isRecord(value) && isUuid(value.id) && isEmail(value.email)
    && isDisplayName(value.display_name)
    && userRoles.includes(value.role as UserRole)
    && typeof value.is_suspended === 'boolean'
    && isUtcTimestamp(value.created_at);
}

export function isReportRow(value: unknown): value is ReportRow {
  return isRecord(value) && isUuid(value.id) && isUtcTimestamp(value.created_at)
    && typeof value.reason === 'string' && Object.prototype.hasOwnProperty.call(reportReasons, value.reason)
    && typeof value.motion === 'string' && typeof value.room_live === 'boolean'
    && typeof value.reported_name === 'string' && typeof value.reporter_name === 'string';
}

export function isReport(value: unknown): value is Report {
  return isReportRow(value) && isRecord(value) && typeof value.note === 'string' && typeof value.own_debate === 'boolean'
    && Array.isArray(value.context) && value.context.every(line => isRecord(line) && typeof line.name === 'string' && typeof line.text === 'string');
}

export function isTokenResponse(value: unknown): value is TokenResponse {
  return isRecord(value)
    && typeof value.access_token === 'string' && value.access_token.length > 0
    && !/\s/.test(value.access_token)
    && value.token_type === 'bearer'
    && typeof value.expires_in === 'number' && Number.isFinite(value.expires_in)
    && value.expires_in > 0 && value.expires_in <= 2_147_483
    && isUserResponse(value.user);
}
