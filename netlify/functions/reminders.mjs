// Kola sa3a: kaychouf chkoun wsel l wa9t dyalo w kaysifet lih notification.
import { store, send } from '../lib/server.mjs';
import { emptyState, morningMessage, sundayMessage, nowAtOffset } from '../../public/core.js';

const SUNDAY_HOUR = 19;
const due = (hour, at) => hour >= at && hour < at + 3; // 3 swaye3 ila t3ettlat chi merra

export default async () => {
  const s = store();
  const { blobs } = await s.list({ prefix: 'sub/' });
  await Promise.allSettled(blobs.map(async ({ key }) => {
    try {
      const r = await s.get(key, { type: 'json' });
      if (!r) return;
      const { date, hour } = nowAtOffset(r.offset || 0);
      const morning = due(hour, r.hour) && r.lastMorning !== date;
      const sunday = due(hour, SUNDAY_HOUR) && r.lastSunday !== date;
      if (!morning && !sunday) return;
      const state = (await s.get(`state/${r.user}`, { type: 'json' })) || emptyState();
      const messages = [];
      if (morning) { messages.push(morningMessage(state, date)); r.lastMorning = date; }
      if (sunday) { const m = sundayMessage(state, date); if (m) messages.push(m); r.lastSunday = date; }
      for (const m of messages) {
        if (!(await send(r.sub, m))) { await s.delete(key); return; }
      }
      await s.setJSON(key, r);
    } catch (e) {
      console.error('reminder', key, e.statusCode || '', e.message);
    }
  }));
};

export const config = { schedule: '0 * * * *' };
