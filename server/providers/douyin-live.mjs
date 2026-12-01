import WebSocket from 'ws';

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const roomUrl = id => 'https://live.douyin.com/' + encodeURIComponent(id);

export function parseTarget(kind, input) {
  let value = typeof input === 'string' ? input.trim() : '';
  if (kind === 'live_url') {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.host !== 'live.douyin.com' || url.username || url.password) return null;
      value = decodeURIComponent(url.pathname).replace(/^\/|\/$/g, '');
    } catch { return null; }
  } else if (kind !== 'douyin_handle') return null;
  if (!idPattern.test(value)) return null;
  return { lookupId: value, liveUrl: roomUrl(value) };
}

export function decodeMessage(frame) {
  const common = frame?.common ?? {};
  const user = frame?.user ?? frame?.fromUser ?? {};
  let type;
  let data;
  switch (frame?.method) {
    case 'WebcastRoomUserSeqMessage':
      return frame.total != null ? {roomInfo:{online:String(frame.total).slice(0,24)}} : null;
    case 'WebcastRoomStatsMessage':
      return frame.displayShort ? {roomInfo:{summary:String(frame.displayShort).slice(0,120)}} : null;
    case 'WebcastRoomRankMessage':
      return Array.isArray(frame.ranks) ? {roomInfo:{rankEntries:frame.ranks.length}} : null;
    case 'WebcastControlMessage':
      return frame.action != null ? {roomInfo:{control:String(frame.tips || frame.action).slice(0,120)}} : null;
    case 'WebcastChatMessage':
      type = 'chat';
      data = { text: frame.content };
      break;
    case 'WebcastEmojiChatMessage':
      if (!frame.defaultContent && !frame.content) return {diagnostic:'emoji'};
      type='chat';
      data={text:frame.defaultContent || frame.content};
      break;
    case 'WebcastFansclubMessage':
      return {diagnostic:'fansclub'};
    case 'WebcastLikeMessage':
      type = 'like';
      data = { count: frame.count };
      break;
    case 'WebcastGiftMessage':
      type = 'gift';
      data = { count: frame.repeatCount ?? frame.comboCount ?? frame.groupCount, giftId: frame.giftId ?? frame.gift?.id, groupId: frame.groupId, name: frame.gift?.name };
      break;
    case 'WebcastMemberMessage':
      if (![1, '1', 'ENTER', 'MEMBER_ACTION_ENTER'].includes(frame.action)) return { diagnostic: 'unknown_join_action' };
      type = 'join';
      break;
    case 'WebcastSocialMessage':
      if (['SHARE','SOCIAL_ACTION_SHARE'].includes(frame.action) || (Number(frame.shareType)>0 && typeof frame.shareTarget==='string' && frame.shareTarget.trim())) {
        type='share'; break;
      }
      if (![1, '1', 'FOLLOW', 'SOCIAL_ACTION_FOLLOW'].includes(frame.action)) return { diagnostic: 'unknown_social_action' };
      type = 'follow';
      break;
    default:
      return null;
  }
  return {
    type, data,
    eventId: common.msgId ?? frame.msgId,
    roomId: common.roomId,
    occurredAt: common.createTime ?? frame.eventTime,
    actor: { id: user.idStr ?? user.id, name: user.nickname ?? user.nickName }
  };
}

export class DouyinLiveProvider {
  constructor(base = 'http://127.0.0.1:1088', token = '') {
    this.base = new URL(base);
    if (this.base.protocol !== 'http:' || this.base.hostname !== '127.0.0.1' ||
        this.base.username || this.base.password || this.base.pathname !== '/' || this.base.search || this.base.hash) {
      throw new Error('DOUYINLIVE_URL 必须是 http://127.0.0.1:端口');
    }
    this.headers = token ? { Authorization: 'Bearer ' + token } : {};
  }

  async room(lookupId) {
    const url = new URL('/api/v1/rooms/' + encodeURIComponent(lookupId), this.base);
    const response = await fetch(url, { headers: this.headers, signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('采集服务返回 HTTP ' + response.status);
    const payload = await response.json();
    return payload.data ?? payload;
  }

  watch(lookupId, listeners) {
    const url = new URL('/ws/' + encodeURIComponent(lookupId), this.base);
    url.protocol = 'ws:';
    const socket = new WebSocket(url, { headers: this.headers, handshakeTimeout: 8000, maxPayload: 256 * 1024 });
    let ping;
    let alive = true;
    socket.on('open', () => {
      ping = setInterval(() => {
        if (!alive) return socket.terminate();
        alive = false;
        socket.ping();
      }, 15000);
    });
    socket.on('pong', () => { alive = true; });
    socket.on('message', body => {
      let frame;
      try { frame = JSON.parse(body.toString()); } catch { return; }
      if (frame?.type === 'system' && frame.event === 'live_status') listeners.status(frame);
      else {
        const event = decodeMessage(frame);
        if (event) listeners.event(event);
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      clearInterval(ping);
      listeners.closed();
    });
    return () => {
      clearInterval(ping);
      socket.terminate();
    };
  }
}
