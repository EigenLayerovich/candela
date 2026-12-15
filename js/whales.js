/* Baizak Charts — large Hyperliquid positions ("whales"). Hyperliquid is an on-chain exchange, so every
 * account's open positions, entry prices and liquidation prices are public. This takes the largest
 * accounts from Hyperliquid's leaderboard (by account value, refreshed every 12 hours) and reads their open
 * positions (every 2 minutes): real liquidation levels, not an estimate. Shared by the app and the alert
 * server; the app asks the server when it runs one (the leaderboard file is about 40 MB). */
(function (root) {
  'use strict';
  const LEADERBOARD = 'https://stats-data.hyperliquid.xyz/Mainnet/leaderboard';
  const INFO = 'https://api.hyperliquid.xyz/info';
  const TOP = 150, LB_TTL = 12 * 3600e3, POS_TTL = 120e3, LS_KEY = 'baizak.hlTop';
  const S = { top: null, topAt: 0, pos: null, posAt: 0, busyTop: null, busyPos: null };

  async function topAccounts() {
    if (S.top && Date.now() - S.topAt < LB_TTL) return S.top;
    if (!S.top && root.localStorage) {
      try { const c = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (c && Date.now() - c.at < LB_TTL) { S.top = c.list; S.topAt = c.at; return S.top; } } catch (e) { /* no cache */ }
    }
    if (!S.busyTop) {
      S.busyTop = (async () => {
        const r = await fetch(LEADERBOARD, { signal: AbortSignal.timeout(90e3) });
        if (!r.ok) throw new Error('Hyperliquid leaderboard: HTTP ' + r.status);
        const j = await r.json(), rows = j.leaderboardRows || [];
        const list = rows.map((x) => ({ a: x.ethAddress, v: +x.accountValue || 0, n: x.displayName || null }))
          .filter((x) => /^0x[0-9a-fA-F]{40}$/.test(x.a) && x.v > 0).sort((x, y) => y.v - x.v).slice(0, TOP);
        S.top = list; S.topAt = Date.now();
        if (root.localStorage) try { localStorage.setItem(LS_KEY, JSON.stringify({ at: S.topAt, list })); } catch (e) { /* full */ }
        return list;
      })().finally(() => { S.busyTop = null; });
    }
    return S.busyTop;
  }

  // every open position of the top accounts: { addr, name, acct, coin, side, size, value, entry, liq, lev, upnl }
  async function allPositions() {
    if (S.pos && Date.now() - S.posAt < POS_TTL) return S.pos;
    if (!S.busyPos) {
      S.busyPos = (async () => {
        const accts = await topAccounts(), out = [];
        let next = 0;
        await Promise.all(Array.from({ length: 6 }, async () => {
          while (next < accts.length) {
            const ac = accts[next++];
            try {
              const r = await fetch(INFO, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'clearinghouseState', user: ac.a }), signal: AbortSignal.timeout(15e3) });
              if (!r.ok) continue;
              const j = await r.json();
              for (const ap of j.assetPositions || []) {
                const p = ap.position || {}, size = +p.szi;
                if (!size) continue;
                out.push({ addr: ac.a, name: ac.n, acct: ac.v, coin: p.coin, side: size > 0 ? 'long' : 'short', size: Math.abs(size), value: +p.positionValue || 0,
                  entry: +p.entryPx || null, liq: p.liquidationPx != null ? +p.liquidationPx : null, lev: p.leverage ? +p.leverage.value : null, upnl: +p.unrealizedPnl || 0 });
              }
            } catch (e) { /* skip this account this time */ }
          }
        }));
        S.pos = out; S.posAt = Date.now();
        return out;
      })().finally(() => { S.busyPos = null; });
    }
    return S.busyPos;
  }

  // the positions on one coin (BTC, ETH…), biggest first. With `via` set (the app with an alert server),
  // the server does the work.
  async function forCoin(coin) {
    if (W.via) return W.via(coin);
    const all = await allPositions();
    return all.filter((p) => p.coin === coin).sort((a, b) => b.value - a.value);
  }
  const W = { forCoin, allPositions, topAccounts, via: null, TOP };
  root.CandelaWhales = W;
})(typeof window !== 'undefined' ? window : globalThis);
