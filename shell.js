// Shared by the portal and every game: home-screen install, offline copy, and updates.
// Raise VERSION with every release; installed copies compare it with the hosted one.
(() => {
  const VERSION = '3.6';
  const STATS = 'rift-arcade';   // GoatCounter site code; leave empty for no play counts at all
  const root = new URL('.', document.currentScript.src).href;
  let hosted = false;
  try { hosted = window.top === window.self && (location.protocol === 'https:' || location.hostname === 'localhost'); } catch {}

  let updateReady = null, lastCheck = 0;
  const Shell = window.Shell = {
    VERSION, root, hosted,
    canReload: () => true,          // a game replaces this so a run in progress is never interrupted
    applyUpdate() {
      if (!updateReady || !Shell.canReload()) return;
      try {
        if (sessionStorage.getItem('riftwardens.reloaded') === updateReady) return;   // never reload twice for one version
        sessionStorage.setItem('riftwardens.reloaded', updateReady);
      } catch { return; }
      location.reload();
    },
    async checkForUpdate(force) {
      if (!force && Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      try {
        const res = await fetch(root + 'shell.js', { cache: 'no-store' });
        if (!res.ok) return;
        const found = /const VERSION = '([^']+)'/.exec(await res.text());
        if (found && found[1] !== VERSION) { updateReady = found[1]; Shell.applyUpdate(); }
      } catch {}
    },
  };
  // ---------- play counts ----------
  // Sends only the name of what happened, such as "voidswarm-won". Counts made offline wait for a connection.
  // Players can switch this off on the front page.
  const QUEUE = 'riftarcade.counts.v1', OFF = 'riftarcade.nocount.v1';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // How many different phones play. Each phone remembers that it has been counted, once ever and once a week, and
  // sends only "one more". The letter is picked at random each time and not kept: GoatCounter merges matching phones
  // on one Wi-Fi when they send the same name, and different letters keep them apart.
  const SEEN = 'riftarcade.seen.v1', letter = () => 'abcdef'[Math.floor(Math.random() * 6)];
  function players() {
    const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    const week = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'), last = get(SEEN), out = [];
    if (last === week) return out;
    if (!last) out.push('player-new-' + letter());
    out.push(`player-week-${week}-${letter()}`); put(SEEN, week); return out;
  }
  const counting = () => !!STATS && hosted && !navigator.webdriver && !get(OFF);
  const waiting = () => { const q = get(QUEUE); return Array.isArray(q) ? q : []; };
  let sending = false;
  async function sendCounts() {
    if (sending || !counting() || !navigator.onLine) return;
    sending = true;
    try {
      for (let q = waiting(); q.length && counting(); q = waiting()) {
        await fetch(`https://${STATS}.goatcounter.com/count?e=true&p=${encodeURIComponent(q[0])}&rnd=${Math.random().toString(36).slice(2)}`, { mode: 'no-cors', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' });
        put(QUEUE, waiting().slice(1));
        await new Promise(done => setTimeout(done, 400));      // the service accepts a few a second
      }
    } catch {}
    sending = false;
  }
  Object.assign(Shell, {
    hasCounts: !!STATS && hosted,
    get counting() { return !get(OFF); },
    setCounting(on) { put(OFF, !on); if (!on) put(QUEUE, []); },
    count(name) { if (!counting()) return; put(QUEUE, [...waiting(), name, ...(/-open$/.test(name) && name !== 'arcade-open' ? players() : [])].slice(-80)); sendCounts(); },
  });
  if (!hosted) return;
  addEventListener('online', sendCounts);
  setTimeout(sendCounts, 1500);

  const head = (rel, file) => { const l = document.createElement('link'); l.rel = rel; l.href = root + file; document.head.appendChild(l); };
  head('manifest', 'manifest.webmanifest');
  head('apple-touch-icon', 'icon-180.png');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(root + 'sw.js', { updateViaCache: 'none' })
      .then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }))
      .catch(() => {});
  }
  setTimeout(() => Shell.checkForUpdate(), 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Shell.checkForUpdate(); });
})();
