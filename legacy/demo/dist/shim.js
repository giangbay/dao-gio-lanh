// Chạy server ngay trong trình duyệt: giả lập các module Node và WebSocket
(function () {
  let ls;
  try { ls = window.localStorage; ls.setItem('_t', '1'); ls.removeItem('_t'); }
  catch (e) {
    const m = {};
    ls = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
    try { Object.defineProperty(window, 'localStorage', { value: ls, configurable: true }); } catch (_) {}
  }
  class Emitter {
    constructor() { this.h = {}; }
    on(e, f) { (this.h[e] = this.h[e] || []).push(f); return this; }
    emit(e, ...a) { (this.h[e] || []).forEach(f => f(...a)); }
  }
  let wss = null;
  class ServerSock extends Emitter {
    constructor(client) { super(); this.client = client; this.readyState = 1; }
    send(s) { const c = this.client; if (c.readyState === 1) setTimeout(() => c._recv(s), 0); }
    close() {
      if (this.readyState !== 1) return;
      this.readyState = 3; this.client.readyState = 3;
      setTimeout(() => { this.emit('close'); if (this.client.onclose) this.client.onclose(); }, 0);
    }
  }
  class FakeWS {
    constructor() {
      this.readyState = 0; this.onopen = this.onmessage = this.onclose = null;
      this.srv = new ServerSock(this);
      setTimeout(() => { this.readyState = 1; wss.emit('connection', this.srv); if (this.onopen) this.onopen(); }, 30);
    }
    send(d) { if (this.readyState === 1) setTimeout(() => this.srv.emit('message', d), 0); }
    _recv(s) { if (this.onmessage) this.onmessage({ data: s }); }
    close() { this.srv.close(); }
  }
  const KEY = 'rpg_world_saves';
  const mods = {
    http: { createServer: () => ({ listen: (...a) => { const cb = a[a.length - 1]; if (typeof cb === 'function') cb(); } }) },
    os: { networkInterfaces: () => ({}) },
    fs: {
      readFileSync: () => { const v = ls.getItem(KEY); if (!v) throw new Error('no save'); return v; },
      writeFileSync: (f, d) => { try { ls.setItem(KEY, d); } catch (e) {} },
      existsSync: f => String(f).endsWith('players.json') && !!ls.getItem(KEY),
      mkdirSync() {}, readFile() {},
    },
    path: { sep: '/', join: (...a) => a.join('/'), normalize: x => x, dirname: x => x, extname: () => '' },
    crypto: { randomBytes: n => ({ toString: () => Array.from(window.crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('') }) },
    ws: { WebSocketServer: class extends Emitter { constructor() { super(); wss = this; } } },
  };
  window.__require = n => mods[n];
  const exitHandlers = [];
  window.__process = { env: {}, on(ev, fn) { if (ev === 'SIGTERM') exitHandlers.push(fn); }, exit() {} };
  // Gọi khi người chơi đăng xuất: lưu ngay thế giới trong trình duyệt (như khi server tắt)
  window.__worldFlush = () => { for (const fn of exitHandlers) { try { fn(); } catch (e) { /* bỏ qua */ } } };
  window.WebSocket = FakeWS;
  window.__ls = ls;
})();
