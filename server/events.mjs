import { randomUUID } from 'node:crypto';

export const eventTypes = new Set(['chat', 'follow', 'join', 'like', 'gift', 'share']);
const string = (value, limit) => {
  if (typeof value === 'string') return value.trim().slice(0, limit);
  if (Number.isSafeInteger(value)) return String(value);
  return '';
};

function timestamp(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  const date = new Date(Number.isFinite(number) ? number * (number < 1e11 ? 1000 : 1) : value);
  return Number.isFinite(date.valueOf()) && date.getUTCFullYear() >= 2020 ? date.toISOString() : null;
}

export function normalizeEvent(raw, context) {
  if (!eventTypes.has(raw?.type)) return null;
  const data = {};
  if (raw.type === 'chat') {
    data.text = string(raw.data?.text, 500);
    if (!data.text) return null;
  }
  if (raw.type === 'like' || raw.type === 'gift') {
    const count = Number(raw.data?.count);
    data.count = Number.isSafeInteger(count) && count > 0 ? count : 1;
  }
  if (raw.type === 'gift') {
    data.groupId = string(raw.data?.groupId,100);
    data.giftId = string(raw.data?.giftId, 100);
    data.name = string(raw.data?.name, 100);
  }
  return {
    v: 1,
    source: context.source,
    sessionId: context.sessionId,
    roomId: context.roomId ?? null,
    eventId: string(raw.eventId, 200) || randomUUID(),
    type: raw.type,
    actor: { id: string(raw.actor?.id, 200), name: string(raw.actor?.name, 80) },
    occurredAt: timestamp(raw.occurredAt),
    receivedAt: new Date().toISOString(),
    data
  };
}
