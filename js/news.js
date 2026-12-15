/* Baizak Charts — crypto news and the economic calendar.
 *   news(coin)   → the latest headlines from CoinDesk, Cointelegraph and Decrypt (their public RSS feeds),
 *                  the ones about the coin first
 *   calendar()   → this week's economic events (ForexFactory's public calendar): time, currency, impact,
 *                  forecast and previous value
 * These sites don't let web pages read them directly, so the app asks the alert server (desktop app or
 * node server.js), which runs this file too. */
(function (root) {
  'use strict';
  const FEEDS = [
    ['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'],
    ['Cointelegraph', 'https://cointelegraph.com/rss'],
    ['Decrypt', 'https://decrypt.co/feed'],
  ];
  const CAL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
  // words that mark a headline as being about a coin
  const NAMES = { BTC: ['bitcoin', 'btc'], ETH: ['ethereum', 'ether', 'eth'], SOL: ['solana', 'sol'], XRP: ['xrp', 'ripple'], DOGE: ['dogecoin', 'doge'], BNB: ['bnb', 'binance coin'],
    ADA: ['cardano', 'ada'], AVAX: ['avalanche', 'avax'], LINK: ['chainlink', 'link'], DOT: ['polkadot'], LTC: ['litecoin', 'ltc'], TRX: ['tron', 'trx'], TON: ['toncoin', 'ton'],
    SUI: ['sui'], HYPE: ['hyperliquid', 'hype'], PEPE: ['pepe'], SHIB: ['shiba', 'shib'], ARB: ['arbitrum'], OP: ['optimism'], NEAR: ['near protocol', 'near'], APT: ['aptos'] };
  const C = { news: null, newsAt: 0, cal: null, calAt: 0 };

  const unxml = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
  const tag = (item, t) => { const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i').exec(item); return m ? unxml(m[1]) : ''; };
  function parseRss(xml, source) {
    const out = [];
    for (const m of String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
      const it = m[0], title = tag(it, 'title'), link = tag(it, 'link') || (/<guid[^>]*>(https?:[^<]+)<\/guid>/i.exec(it) || [])[1] || '', t = Date.parse(tag(it, 'pubDate'));
      if (!title || !/^https:\/\//.test(link) || !isFinite(t)) continue;
      out.push({ source, title: title.slice(0, 300), link, t, summary: tag(it, 'description').slice(0, 280) });
    }
    return out;
  }
  async function allNews() {
    if (C.news && Date.now() - C.newsAt < 5 * 60e3) return C.news;
    const lists = await Promise.all(FEEDS.map(async ([name, url]) => {
      try { const r = await fetch(url, { signal: AbortSignal.timeout(15e3), headers: { accept: 'application/rss+xml, application/xml, text/xml' } }); return r.ok ? parseRss(await r.text(), name) : []; } catch (e) { return []; }
    }));
    const all = lists.flat().sort((a, b) => b.t - a.t);
    if (!all.length && C.news) return C.news;
    if (!all.length) throw new Error('The news sites didn\'t answer');
    C.news = all; C.newsAt = Date.now();
    return all;
  }
  // headlines about the coin first (up to 40 in all)
  async function news(coin) {
    const all = await allNews(), k = String(coin || '').toUpperCase(), words = NAMES[k] || (k ? [k.toLowerCase()] : []);
    const about = (x) => words.some((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(x.title + ' ' + x.summary));
    const mine = words.length ? all.filter(about) : [];
    return { coin: k, about: mine.slice(0, 25).map((x) => ({ ...x, about: true })), latest: all.filter((x) => !mine.includes(x)).slice(0, 40 - Math.min(25, mine.length)) };
  }
  async function calendar() {
    if (C.cal && Date.now() - C.calAt < 30 * 60e3) return C.cal;
    const r = await fetch(CAL, { signal: AbortSignal.timeout(15e3) });
    if (!r.ok) { if (C.cal) return C.cal; throw new Error('The economic calendar didn\'t answer (HTTP ' + r.status + ')'); }
    const list = (await r.json()).map((e) => ({ t: Date.parse(e.date), title: String(e.title || ''), country: String(e.country || ''), impact: String(e.impact || ''), forecast: e.forecast || '', previous: e.previous || '' }))
      .filter((e) => isFinite(e.t) && e.title).sort((a, b) => a.t - b.t);
    C.cal = list; C.calAt = Date.now();
    return list;
  }
  root.CandelaNews = { news, calendar, parseRss, NAMES };
})(typeof window !== 'undefined' ? window : globalThis);
