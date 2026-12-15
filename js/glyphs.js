/* Baizak Charts — emojis, stickers and icons to put on a chart (the smiley button in the drawing toolbar).
 * Emojis are the system's own (Unicode); the icons and stickers are Baizak Charts' own simple designs. */
(function (root) {
  'use strict';
  // ---- emojis by group
  const EMOJIS = [
    ['Smileys & people', '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😛 😜 🤪 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 🤖 🎃 👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🙏 💪 🧠 👀 🗣️ 🐋'],
    ['Animals & nature', '🐂 🐃 🐄 🐻 🐼 🐨 🦁 🐯 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🦂 🐢 🐍 🦎 🦖 🐙 🦑 🦐 🦀 🐡 🐠 🐟 🐬 🐳 🦈 🐊 🐅 🦍 🦧 🐘 🦏 🐪 🦒 🐕 🐈 🐇 🐿️ 🦔 🌵 🌲 🌳 🌴 🌱 🌿 🍀 🍁 🍂 🍄 🌷 🌹 🌻 🌼 🌸 🌍 🌙 🌕 🌑 ⭐ 🌟 ✨ ⚡ 🔥 🌈 ☀️ ⛅ ☁️ 🌧️ ⛈️ ❄️ 🌊 💧'],
    ['Food & drink', '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🌶️ 🌽 🥕 🥔 🥐 🍞 🧀 🥚 🍳 🥓 🍔 🍟 🍕 🌭 🌮 🍣 🍜 🍩 🍪 🎂 🍰 🍫 🍬 🍭 🍯 🍼 ☕ 🍵 🧃 🥤 🍺 🍻 🥂 🍷 🥃 🍸 🍾 🧊'],
    ['Activities', '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🥊 🥋 ⛳ 🎣 🏹 🛹 ⛸️ 🎿 🏂 🏋️ 🤸 🏆 🥇 🥈 🥉 🏅 🎖️ 🎗️ 🎫 🎪 🎭 🎨 🎬 🎤 🎧 🎹 🥁 🎸 🎻 🎲 ♟️ 🎯 🎳 🎮 🕹️ 🧩'],
    ['Travel & places', '🚀 🛸 ✈️ 🛫 🛬 🚁 🚂 🚄 🚗 🏎️ 🚓 🚑 🚒 🚜 🏍️ 🚲 ⛵ 🚤 🛳️ ⚓ 🚧 ⛽ 🚦 🗺️ 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🌋 🏔️ ⛰️ 🏕️ 🏖️ 🏝️ 🏜️ 🏠 🏢 🏦 🏛️ 🌃 🌆 🌉 🌌'],
    ['Objects', '⌚ 📱 💻 ⌨️ 🖥️ 🖨️ 💾 💿 📷 🎥 📞 ☎️ 📺 📻 ⏰ ⏳ ⌛ 📡 🔋 🔌 💡 🔦 🕯️ 💸 💵 💴 💶 💷 💰 💳 💎 ⚖️ 🔧 🔨 ⚒️ 🛠️ ⛏️ 🔩 ⚙️ 🧱 ⛓️ 🧲 🔫 💣 🧨 🔪 🛡️ 🔮 📿 💊 🧬 🔬 🔭 🧹 🔑 🗝️ 🚪 🛏️ 🧸 🎁 🎈 🎉 🎊 ✉️ 📦 📈 📉 📊 📋 📌 📍 📎 ✂️ 🖊️ ✏️ 🔍 🔎 🔒 🔓 🔔 🔕 📣 📢'],
    ['Symbols', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❣️ 💯 ✅ ☑️ ✔️ ❌ ❎ ➕ ➖ ✖️ ➗ ♾️ ‼️ ⁉️ ❓ ❔ ❗ ❕ ⚠️ 🚫 ⛔ 🛑 ⭕ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🔺 🔻 🔸 🔹 🔶 🔷 ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↕️ ↔️ 🔄 🔃 ⏩ ⏪ ⏫ ⏬ ▶️ ⏸️ ⏹️ 🔀 🔁 🆕 🆗 🆙 🆒 🆓 🆘 💤 ♻️ 💲 💱 ™️ ©️ ®️'],
    ['Flags', '🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🇺🇸 🇪🇺 🇬🇧 🇯🇵 🇨🇳 🇰🇷 🇮🇳 🇩🇪 🇫🇷 🇮🇹 🇪🇸 🇵🇹 🇧🇷 🇨🇦 🇦🇺 🇨🇭 🇷🇺 🇺🇦 🇹🇷 🇵🇱 🇳🇱 🇸🇪 🇳🇴 🇸🇬 🇭🇰 🇦🇪 🇸🇦 🇲🇽 🇦🇷 🇿🇦 🇮🇩 🇻🇳 🇹🇭 🇵🇭 🇰🇿 🇬🇪 🇦🇲 🇦🇿'],
  ].map(([name, s]) => [name, s.split(' ').filter(Boolean)]);

  // ---- icons: 24×24 path data, stroked (s) or filled (f)
  const C = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const ICONS = [
    ['Symbols', {
      check: ['s', 'M5 12l5 5L20 7'], cross: ['s', 'M6 6l12 12M18 6L6 18'], plus: ['s', 'M12 5v14M5 12h14'], minus: ['s', 'M5 12h14'],
      star: ['f', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'], heart: ['f', 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
      info: ['s', C(12, 12, 9) + 'M12 11v5M12 8h.01'], question: ['s', C(12, 12, 9) + 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17h.01'],
      warning: ['s', 'M12 3l10 18H2zM12 10v4M12 17h.01'], alert: ['s', C(12, 12, 9) + 'M12 7v6M12 16h.01'], ban: ['s', C(12, 12, 9) + 'M5.6 5.6l12.8 12.8'],
      target: ['s', C(12, 12, 9) + C(12, 12, 5) + C(12, 12, 1)], dot: ['f', C(12, 12, 6)], ring: ['s', C(12, 12, 7)],
      pin: ['s', 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z' + C(12, 10, 2.5)], flag: ['s', 'M5 21V4h12l-2 4 2 4H5'], checkflag: ['s', 'M5 21V4h14v9H5M9 4v9M13 4v9M5 8.5h14'],
      bell: ['s', 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0'], eye: ['s', 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z' + C(12, 12, 3)],
      lock: ['s', 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3'], fire: ['f', 'M12 22c-4 0-7-3-7-7 0-4 4-6 4-11 3 2 5 4 5 8 1-1 1.5-2 1.5-3 2 2 3.5 4 3.5 6 0 4-3 7-7 7z'],
      bolt: ['f', 'M13 2L4 14h7l-1 8 9-12h-7z'], rocket: ['s', 'M5 19c0-3 1-5 3-6l3 3c-1 2-3 3-6 3zM9 13c2-6 6-10 12-10 0 6-4 10-10 12zM16 8h.01'],
      crown: ['s', 'M3 19h18M4 16L3 7l5 4 4-7 4 7 5-4-1 9z'], diamond: ['s', 'M6 3h12l4 6-10 12L2 9zM2 9h20M9 3l3 18 3-18'],
      trophy: ['s', 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6'], bulb: ['s', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z'],
      chat: ['s', 'M4 5h16v11H9l-5 4z'], thumbup: ['s', 'M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2 3l-1 3h6a2 2 0 0 1 2 2.4l-1.4 6A2 2 0 0 1 16.6 20H7'],
      thumbdown: ['s', 'M7 13V4H4v9zM7 13l4 7c1.5 0 2.5-1 2-3l-1-3h6a2 2 0 0 0 2-2.4l-1.4-6A2 2 0 0 0 16.6 4H7'],
    }],
    ['Market', {
      chartup: ['s', 'M3 17l6-6 4 4 8-8M15 7h6v6'], chartdown: ['s', 'M3 7l6 6 4-4 8 8M15 17h6v-6'], bars: ['s', 'M4 20V10M10 20V4M16 20v-8M22 20H2'],
      candles: ['s', 'M7 3v18M5 7h4v9H5zM17 3v18M15 9h4v6h-4z'], coin: ['s', C(12, 12, 9) + 'M12 6v12M15 9c-1-1-2-1.5-3-1.5-2 0-3 1-3 2.2C9 13 15 11.5 15 14.5c0 1.3-1.3 2.2-3 2.2-1.2 0-2.3-.5-3.2-1.4'],
      bank: ['s', 'M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18'], scale: ['s', 'M12 4v16M5 20h14M4 8h16M7 8l-3 6a3 3 0 0 0 6 0zM17 8l-3 6a3 3 0 0 0 6 0z'],
      clock: ['s', C(12, 12, 9) + 'M12 7v5l3 3'], calendar: ['s', 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4'], hourglass: ['s', 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9'],
      megaphone: ['s', 'M3 10v4h4l7 4V6L7 10zM18 9a4 4 0 0 1 0 6'], key: ['s', C(8, 15, 4) + 'M11 12l9-9M16 7l3 3'], search: ['s', C(11, 11, 6) + 'M16 16l5 5'],
      home: ['s', 'M3 11l9-7 9 7v9H5v-9M10 20v-5h4v5'], camera: ['s', 'M3 7h4l2-3h6l2 3h4v13H3z' + C(12, 13, 4)], gear: ['s', C(12, 12, 3) + C(12, 12, 7.5) + 'M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8'],
      moon: ['s', 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z'], sun: ['s', C(12, 12, 4) + 'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'],
      anchor: ['s', C(12, 5, 2) + 'M12 7v14M5 13a7 7 0 0 0 14 0M8 11h8'], gift: ['s', 'M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-1-3-5-4-5-1.5S10 9 12 9zM12 9c1-3 5-4 5-1.5S14 9 12 9z'],
    }],
    ['Arrows', {
      up: ['s', 'M12 20V4M5 11l7-7 7 7'], down: ['s', 'M12 4v16M5 13l7 7 7-7'], left: ['s', 'M20 12H4M11 5l-7 7 7 7'], right: ['s', 'M4 12h16M13 5l7 7-7 7'],
      upright: ['s', 'M6 18L18 6M9 6h9v9'], downright: ['s', 'M6 6l12 12M18 9v9H9'], upleft: ['s', 'M18 18L6 6M15 6H6v9'], downleft: ['s', 'M18 6L6 18M6 9v9h9'],
      dblup: ['s', 'M6 12l6-6 6 6M6 19l6-6 6 6'], dbldown: ['s', 'M6 5l6 6 6-6M6 12l6 6 6-6'], chevup: ['s', 'M6 15l6-6 6 6'], chevdown: ['s', 'M6 9l6 6 6-6'],
      triup: ['f', 'M12 5l8 13H4z'], tridown: ['f', 'M12 19L4 6h16z'], updown: ['s', 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5'], leftright: ['s', 'M3 12h18M8 7l-5 5 5 5M16 7l5 5-5 5'],
      back: ['s', 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'], forward: ['s', 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'], cycle: ['s', 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5'],
      expand: ['s', 'M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6'], collapse: ['s', 'M10 4v6H4M14 20v-6h6M10 10L4 4M14 14l6 6'],
    }],
    ['Currency', Object.fromEntries(['$', '€', '£', '¥', '₹', '₩', '₽', '₺', '₿', 'Ξ', '%'].map((t, i) => ['cur' + i, ['t', t]]))],
  ];
  const ICON = {};
  for (const [, set] of ICONS) Object.assign(ICON, set);

  // ---- stickers: badges with a word and an emoji
  const STICKERS = [
    ['buy', 'BUY', '🟢', '#089981'], ['sell', 'SELL', '🔴', '#F23645'], ['long', 'LONG', '📈', '#089981'], ['short', 'SHORT', '📉', '#F23645'],
    ['moon', 'TO THE MOON', '🚀', '#7B61FF'], ['hodl', 'HODL', '💎', '#2962FF'], ['bull', 'BULLISH', '🐂', '#0E9F6E'], ['bear', 'BEARISH', '🐻', '#C2410C'],
    ['tp', 'TP HIT', '✅', '#16A34A'], ['sl', 'SL HIT', '❌', '#DC2626'], ['breakout', 'BREAKOUT', '💥', '#F59E0B'], ['fakeout', 'FAKEOUT', '🙃', '#A855F7'],
    ['support', 'SUPPORT', '🛡️', '#0EA5E9'], ['resist', 'RESISTANCE', '🧱', '#EF4444'], ['dca', 'DCA', '🪙', '#EAB308'], ['wait', 'WAIT', '⏳', '#64748B'],
    ['fomo', 'FOMO', '😱', '#EC4899'], ['rekt', 'REKT', '💀', '#475569'], ['wagmi', 'WAGMI', '🤝', '#22C55E'], ['gm', 'GM', '☀️', '#F97316'],
    ['whale', 'WHALE ALERT', '🐋', '#0284C7'], ['pump', 'PUMP', '⛽', '#65A30D'], ['dump', 'DUMP', '🪂', '#B91C1C'], ['alpha', 'ALPHA', '🧠', '#9333EA'],
  ];
  const STICKER = Object.fromEntries(STICKERS.map(([id, text, emoji, color]) => [id, { id, text, emoji, color }]));

  const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
  const paths = new Map();
  const path2d = (d) => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };

  // draw one glyph centered at (x, y), `size` pixels tall; returns its box { x1, y1, x2, y2 }
  function draw(ctx, kind, value, x, y, size, color, font) {
    if (kind === 'emoji') {
      ctx.font = `${size}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(value, x, y + size * 0.06);
      return { x1: x - size * 0.6, y1: y - size * 0.6, x2: x + size * 0.6, y2: y + size * 0.6 };
    }
    if (kind === 'icon') {
      const ic = ICON[value];
      if (!ic) return { x1: x, y1: y, x2: x, y2: y };
      if (ic[0] === 't') {
        ctx.font = `700 ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(ic[1], x, y + 1);
      } else {
        const k = size / 24;
        ctx.save();
        ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k);
        ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (ic[0] === 'f') { ctx.fillStyle = color; ctx.fill(path2d(ic[1])); } else { ctx.strokeStyle = color; ctx.stroke(path2d(ic[1])); }
        ctx.restore();
      }
      return { x1: x - size / 2, y1: y - size / 2, x2: x + size / 2, y2: y + size / 2 };
    }
    // a sticker: a tilted badge with a white edge
    const st = STICKER[value] || STICKERS[0] && STICKER[STICKERS[0][0]];
    const fs = Math.round(size * 0.42);
    ctx.font = `800 ${fs}px ${font}`;
    const tw = ctx.measureText(st.text).width, w = tw + fs * 2.6, h = size;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.07);
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, h / 3); else ctx.rect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = st.color;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, h / 3.4); else ctx.rect(-w / 2, -h / 2, w, h); ctx.fill();
    ctx.font = `${Math.round(fs * 1.05)}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(st.emoji, -w / 2 + fs * 1.05, 1);
    ctx.font = `800 ${fs}px ${font}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    ctx.fillText(st.text, -w / 2 + fs * 1.9, 1);
    ctx.restore();
    return { x1: x - w / 2 - 4, y1: y - h / 2 - 6, x2: x + w / 2 + 4, y2: y + h / 2 + 6 };
  }

  root.CandelaGlyphs = { EMOJIS, ICONS, ICON, STICKERS, STICKER, draw, EMOJI_FONT };
})(typeof window !== 'undefined' ? window : globalThis);
