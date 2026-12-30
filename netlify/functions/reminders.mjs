// Kola 5 d9aye9: message dyal sba7, dyal l7ed, w reminder f wa9t kola action (b décalage UTC dyal kola appareil).
import { store, send } from '../lib/server.mjs';
import { emptyState, morningMessage, sundayMessage, nowAtOffset, dueReminders, reminderMessage } from '../../public/core.js';

const SUNDAY_HOUR = 19;
const due = (hour, at) => hour >= at && hour < at + 3; // 3 swaye3 ila t3ettlat chi merra
const BACK = 30; // d9aye9: reminder li t3ettel kter mn hadchi ma b9a ynfe3

export async function run(now = new Date()) {
  const s = store(), { blobs } = await s.list({ prefix: 'sub/' });
  await Promise.allSettled(blobs.map(async ({ key }) => {
    try {
      const r = await s.get(key, { type: 'json' });
      if (!r) return;
      const local = nowAtOffset(r.offset || 0, now), { date, hour } = local;
      const state = (await s.get(`state/${r.user}`, { type: 'json' })) || emptyState();
      const list = dueReminders(state, local, BACK).map((x) => ({ id: `${x.d}/${x.g.id}-${x.at}`, m: reminderMessage(state, x), ttl: BACK * 60 }));
      if (due(hour, r.hour) && r.lastMorning !== date) list.push({ id: `${date}/morning`, m: morningMessage(state, date) });
      const sunday = due(hour, SUNDAY_HOUR) && r.lastSunday !== date && sundayMessage(state, date);
      if (sunday) list.push({ id: `${date}/sunday`, m: sunday });
      for (const { id, m, ttl } of list) {
        // Li ja lwel kay7jez: jouj exécutions f nefs l wa9t ma ysiftouch bjoj
        const claim = `sent/${id.slice(0, 10)}/${key.slice(4)}${id.slice(10)}`;
        if (!(await s.setJSON(claim, 1, { onlyIfNew: true })).modified) continue;
        try {
          if (!(await send(r.sub, m, ttl))) { await s.delete(key); return; }
        } catch (e) { await s.delete(claim); throw e; } // mochkil m2a9et: l merra jaya n3awdou
      }
    } catch (e) {
      console.error('reminder', key, e.statusCode || '', e.message);
    }
  }));
  // Merra f nhar: nmes7ou les traces l9dam
  if (now.getUTCHours() === 3 && now.getUTCMinutes() < 5) {
    const old = nowAtOffset(-3 * 1440, now).date, sent = await s.list({ prefix: 'sent/' });
    await Promise.allSettled(sent.blobs.filter((b) => b.key.slice(5, 15) < old).map((b) => s.delete(b.key)));
  }
}

export default () => run();

export const config = { schedule: '*/5 * * * *' };
