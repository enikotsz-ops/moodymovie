/* Moody Movie beta
 * A static web app: no server, no accounts. The catalogue ships as data/catalogue.json
 * (facts from Wikidata, synopses from Wikipedia, mood tags by Moody Movie).
 * Everything the viewer does is saved in their own browser (localStorage).
 */
(function () {
  'use strict';

  // ---------- config ----------
  // The link people share from the +1 tab. Set this to wherever the app is hosted.
  var INVITE_URL = 'https://enikotsz-ops.github.io/moodymovie/';
  // Beta list signup: emails go into a Google Sheet through the small script in tools/google-sheet/signup.gs.
  // Paste the script's Web app URL (ending in /exec) into action. Empty shows "Signups open soon".
  var SIGNUP = { action: 'https://script.google.com/macros/s/AKfycbzkVllil2lOMh4PBaiTSPivDmWlazRJcxdPbOyRKTRbX9DraE8MUvqB0f7bMjqKzZwVGQ/exec', emailField: 'email' };
  var STORE_KEY = 'moodymovie.v1';

  var FEEL_NOW = ['Burnt out', 'Brain fried', 'Stressed', 'Anxious', 'Restless', 'Uninspired', 'Bored', 'Cranky', 'Happy',
    'Lonely', 'Nostalgic', 'Overwhelmed', 'Heartbroken', 'In my feelings', 'Adventurous', 'Hungover'];
  var WANTS = ['Cosy and warm', 'Laughing', 'Calm', 'Hopeful', 'Curious', 'Smarter', 'Thrilled', 'Sleep with the lights on', 'Moved to tears',
    'Inspired', 'Mind-blown', 'Romantic', 'Uplifted', 'Believe in magic', 'Like a kid again', 'Main character energy'];
  var LENGTHS = ['Under 100 min', 'Up to 2h', 'Any length'];
  var MODES = ['Movies', 'Series', 'Both'];
  var VIBES = ['Cosy', 'Weird', 'Epic', 'Funny', 'Tense', 'Tender', 'Wild', 'Dreamy', 'Feel good', 'Jump scare',
    'Iconic', 'Nostalgic', 'Bittersweet', 'Slow burn', 'Cult classic', 'Hidden gem', 'Date night'];
  var WHY_LABEL = {
    'Cosy and warm': "Why it feels cosy and warm", 'Hopeful': "Why it's hopeful", 'Smarter': "Why you'll come away smarter",
    'Sleep with the lights on': "Why you'll sleep with the lights on", 'Believe in magic': "Why it'll make you believe in magic",
    'Like a kid again': "Why it'll make you feel like a kid again", 'Main character energy': "Why it gives you main character energy",
    'Laughing': "Why it'll make you laugh", 'Calm': "Why it's calming",
    'Curious': "Why it'll spark your curiosity", 'Thrilled': "Why it's thrilling", 'Moved to tears': "Why it's moving",
    'Inspired': "Why it's inspiring", 'Mind-blown': "Why it'll blow your mind", 'Romantic': "Why it's romantic",
    'Uplifted': "Why it's uplifting"
  };
  // Mood Bingo squares. Each one can be matched from the catalogue, so tapping it can always find a title.
  // feel: the square is about how it felt, so it only stamps if you didn't answer "Not really".
  function gHas(t, re) { return re.test((t.genres || []).join(' ').toLowerCase()); }
  var SQUARES = [
    { l: 'A film from the 1980s', fn: function (t) { return t.kind === 'film' && t.year >= 1980 && t.year <= 1989; } },
    { l: 'A 1990s classic', fn: function (t) { return t.year >= 1990 && t.year <= 1999; } },
    { l: 'Made before 1980', fn: function (t) { return t.year && t.year < 1980; } },
    { l: 'Under 100 minutes', fn: function (t) { return t.kind === 'film' && t.runtime && t.runtime < 100; } },
    { l: 'An epic, 2.5 hours plus', fn: function (t) { return t.kind === 'film' && t.runtime >= 150; } },
    { l: 'Start a new series', fn: function (t) { return t.kind === 'series'; } },
    { l: 'A true story', fn: function (t) { return gHas(t, /biograph|historical|docudrama|documentary/); } },
    { l: 'Subtitles on', fn: function (t) { return !!t.subtitled; } },
    { l: 'Leave the US and UK', fn: function (t) { return t.country && t.country !== 'United States' && t.country !== 'United Kingdom'; } },
    { l: 'Out of this world', fn: function (t) { return gHas(t, /science fiction|space|cyberpunk|dystopian/); } },
    { l: 'Sing along', fn: function (t) { return gHas(t, /musical/); } },
    { l: 'Watch with a kid', fn: function (t) { return !!t.family; } },
    { l: 'A hidden gem', fn: function (t) { return has(t.vibes, 'Hidden gem'); } },
    { l: 'A cult classic', fn: function (t) { return has(t.vibes, 'Cult classic'); } },
    { l: 'One everyone quotes', fn: function (t) { return has(t.vibes, 'Iconic'); } },
    { l: 'Something weird', fn: function (t) { return has(t.vibes, 'Weird'); } },
    { l: 'Date night', fn: function (t) { return has(t.vibes, 'Date night') || has(t.wants, 'Romantic'); } },
    { l: 'Learn something', fn: function (t) { return has(t.wants, 'Smarter'); } },
    { l: 'Laugh out loud', feel: true, fn: function (t) { return has(t.wants, 'Laughing'); } },
    { l: 'Bring tissues', feel: true, fn: function (t) { return has(t.wants, 'Moved to tears'); } },
    { l: 'Sleep with the lights on', feel: true, fn: function (t) { return has(t.wants, 'Sleep with the lights on') || gHas(t, /horror/); } },
    { l: 'Believe in magic', feel: true, fn: function (t) { return has(t.wants, 'Believe in magic'); } },
    { l: 'Get your mind blown', feel: true, fn: function (t) { return has(t.wants, 'Mind-blown'); } }
  ];
  var SQ = {};
  SQUARES.forEach(function (q) { SQ[q.l] = q; });
  var BINGO_POOL = SQUARES.map(function (q) { return q.l; });
  var PICK_MAX = 3;
  // My attention span: the same five levels as the original selector. 3 is the starting point.
  var SPAN = ['', 'Background noise while I do other things', 'Half-watching, phone in hand', 'Normal, mostly paying attention', 'Phone away, fully in it', 'Total immersion, I want to think'];
  var SPAN_SHORT = ['', 'Background', 'Half-watching', '', 'Fully in it', 'Total immersion'];
  var DECADES = [
    { l: 'Before 1980', a: 0, b: 1979 }, { l: '80s', a: 1980, b: 1989 }, { l: '90s', a: 1990, b: 1999 },
    { l: '2000s', a: 2000, b: 2009 }, { l: '2010s', a: 2010, b: 2019 }, { l: '2020s', a: 2020, b: 2999 }
  ];
  var AVOID = [
    { l: 'Jump scares', f: 'jump scares' }, { l: 'Gore', f: 'gore' }, { l: 'Violence', f: 'violence' },
    { l: 'Sad endings', f: 'sad ending' }, { l: 'Animal harm', f: 'animal harm' }, { l: 'Subtitles', sub: true }
  ];
  var JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

  var ICON = {
    moon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#faee54" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
    spade: function (size, fill) {
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + (fill || '#ffffff') + '" aria-hidden="true"><path d="M12 2C9 6.2 3 9.6 3 14a4.5 4.5 0 0 0 7.7 3.2c-.3 1.9-1.3 3.4-2.7 4.8h8c-1.4-1.4-2.4-2.9-2.7-4.8A4.5 4.5 0 0 0 21 14c0-4.4-6-7.8-9-12z"/></svg>';
    },
    bookmark: function (filled) {
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (filled ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
    },
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#faee54" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    chev: '<svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#b8c1e6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    match: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5eead4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 auto;margin-top:1px"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>'
  };

  // ---------- state ----------
  var catalogue = [];
  var byId = {};
  var ui = { rate: null, open: null, filter: 'All', spinning: false, angle: 0, wheelKind: 'Either', spun: null, toastTimer: null, bsel: [], bpick: null, bshown: [] };

  function defaults() {
    return {
      mode: 'Both', now: [], want: [], len: 'Any length',
      span: 3, decades: [], avoid: [],   // fine-tune options
      loved: [], disliked: [], lbSeen: [], lbImport: null,      // taste, kept between nights
      ticketNote: '',
      joined: false, joinNudgeHidden: false,
      tickets: [], seen: [],
      queue: [],          // {id, mood, at}
      picks: [],          // {id, at, now, want, source}
      bingo: newCard(),
      bingoHistory: [],   // {labels, marked, by, at, end}
      watched: []         // {id, at, mood, result: 'yes'|'bit'|'no', now, source}
    };
  }
  function newCard() {
    var labels = shuffle(BINGO_POOL.slice()).slice(0, 9);
    return { labels: labels, marked: [false, false, false, false, false, false, false, false, false], by: [null, null, null, null, null, null, null, null, null], at: Date.now() };
  }
  var S = load();

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var d = JSON.parse(raw), base = defaults();
        for (var k in base) if (!(k in d)) d[k] = base[k];
        var ren = function (m) { return m === 'Comforted' || m === 'Cozy and warm' ? 'Cosy and warm' : m; };
        if (d.now) d.now = d.now.map(function (n) { return n === 'Tired' ? 'Burnt out' : n; }).filter(function (n) { return FEEL_NOW.indexOf(n) !== -1; });
        if (d.want) d.want = d.want.map(ren);
        (d.queue || []).forEach(function (q) { q.mood = ren(q.mood); });
        (d.watched || []).forEach(function (w) { w.mood = ren(w.mood); });
        (d.picks || []).forEach(function (p) { if (p.want) p.want = p.want.map(ren); });
        if (d.bingo && d.bingo.labels.some(function (l) { return !SQ[l]; })) {
          // Squares changed to ones that can find a title. Keep the old card in history if it had marks.
          if (d.bingo.marked.some(Boolean)) { d.bingo.end = Date.now(); (d.bingoHistory = d.bingoHistory || []).unshift(d.bingo); }
          d.bingo = newCard();
        }
        if (d.bingo && !d.bingo.by) d.bingo.by = d.bingo.marked.map(function () { return null; });
        if (d.attention) { d.span = { 'Background': 1, 'Some focus': 3, 'Full focus': 5 }[d.attention] || 3; delete d.attention; }
        return d;
      }
    } catch (e) { /* storage may be unavailable, run in memory */ }
    return defaults();
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
  }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function has(arr, v) { return arr.indexOf(v) !== -1; }
  function toggleIn(arr, v) { var i = arr.indexOf(v); if (i === -1) arr.push(v); else arr.splice(i, 1); }
  function lc(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  function listText(arr) {
    if (arr.length <= 1) return arr.join('');
    return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  }
  function hm(min) {
    if (!min) return '';
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + 'h' + (m ? ' ' + m + 'm' : '') : m + ' min';
  }
  function ago(t) {
    var d = Math.floor((Date.now() - t) / 86400000);
    if (d <= 0) return 'today';
    if (d === 1) return 'yesterday';
    if (d < 7) return d + ' days ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function metaLine(t) {
    var bits = [];
    if (t.kind === 'film') {
      if (t.year) bits.push(t.year);
      if (t.runtime) bits.push(hm(t.runtime));
    } else {
      if (t.year) bits.push(t.year + (t.endYear && t.endYear !== t.year ? '–' + t.endYear : (t.endYear ? '' : '–')));
      if (t.seasons) bits.push(t.seasons + (t.seasons === 1 ? ' season' : ' seasons'));
      if (t.episodeLength) bits.push('about ' + t.episodeLength + ' min episodes');
    }
    if (t.subtitled && t.language) bits.push(t.language);
    return bits.join(' · ');
  }
  function linksHtml(t) {
    var l = t.links || {}, out = [];
    if (l.rottenTomatoes) out.push('<a href="' + esc(l.rottenTomatoes) + '" rel="noopener">Rotten Tomatoes ↗</a>');
    out.push('<a href="https://www.google.com/search?q=' + encodeURIComponent('where to watch ' + t.title + ' ' + (t.year || '')) + '" rel="noopener">Where to watch ↗</a>');
    if (l.wikipedia) out.push('<a href="' + esc(l.wikipedia) + '" rel="noopener">Wikipedia ↗</a>');
    return '<div class="links">' + out.join('') + '</div>';
  }
  function inQueue(id) {
    for (var i = 0; i < S.queue.length; i++) if (S.queue[i].id === id) return true;
    return false;
  }
  function queueToggle(id, mood, source) {
    var t = byId[id];
    if (!t) return;
    if (inQueue(id)) {
      S.queue = S.queue.filter(function (q) { return q.id !== id; });
      toast('Removed from your queue');
    } else {
      S.queue.unshift({ id: id, mood: mood || t.wants[0], at: Date.now(), now: S.now.slice(), source: source || 'ticket' });
      toast('Queued under ' + lc(mood || t.wants[0]));
    }
    save();
  }
  function toast(msg) {
    var app = document.querySelector('.app');
    var el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); app.appendChild(el); }
    el.textContent = msg;
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2200);
  }
  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else fallback();
  }
  // Copy first (always allowed from a click), then open the phone's share sheet where there is one.
  // Some embedded browsers refuse Web Share, so the copy is the reliable part.
  function shareOrCopy(title, text, url, copiedMsg) {
    var full = text + (url ? ' ' + url : '');
    copyText(full, function (ok) { toast(ok ? copiedMsg : 'Could not copy, select the text instead'); });
    if (navigator.share && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      try { navigator.share({ title: title, text: text, url: url || undefined }).catch(function () {}); } catch (e) { /* refused */ }
    }
  }
  function inviteUrl() {
    if (INVITE_URL) return INVITE_URL;
    return location.href.split('#')[0];
  }

  // ---------- watched it ----------
  var RESULT_TEXT = { yes: 'Yes, it did', bit: 'A little', no: 'Not really' };
  var ASK = {
    'Cosy and warm': 'Did it leave you feeling cosy and warm?', 'Hopeful': 'Did it leave you feeling hopeful?', 'Smarter': 'Do you feel smarter now?',
    'Sleep with the lights on': 'Are you sleeping with the lights on tonight?', 'Believe in magic': 'Do you believe in magic now?',
    'Like a kid again': 'Did it make you feel like a kid again?', 'Main character energy': 'Do you feel like the main character now?',
    'Laughing': 'Did it make you laugh?',
    'Calm': 'Did it leave you feeling calm?', 'Curious': 'Did it make you curious?', 'Thrilled': 'Did it thrill you?',
    'Moved to tears': 'Did it move you?', 'Inspired': 'Did it leave you feeling inspired?', 'Mind-blown': 'Did it blow your mind?',
    'Romantic': 'Did it leave you feeling romantic?', 'Uplifted': 'Did it leave you feeling uplifted?'
  };
  // Bingo squares that can be ticked from the title's facts or the answer. The rest stay manual.
  // Indices of unstamped squares on the current card that this title fits.
  function fitsOnCard(t, card, result) {
    var out = [];
    card.labels.forEach(function (l, i) {
      var q = SQ[l];
      if (!card.marked[i] && q && q.fn(t) && !(q.feel && result === 'no')) out.push(i);
    });
    return out;
  }
  function markWatched(id, result) {
    var q = S.queue.filter(function (x) { return x.id === id; })[0], t = byId[id];
    if (!q || !t) return;
    var w = { id: id, at: Date.now(), mood: q.mood, result: result, now: q.now || [], source: q.source || 'ticket' };
    S.watched.unshift(w);
    S.watched = S.watched.slice(0, 200);
    S.queue = S.queue.filter(function (x) { return x.id !== id; });
    var ticked = [];
    if (!S.bingo.by) S.bingo.by = S.bingo.marked.map(function () { return null; });
    fitsOnCard(t, S.bingo, result).forEach(function (i) {
      S.bingo.marked[i] = true; S.bingo.by[i] = id; ticked.push(S.bingo.labels[i]);
    });
    if (ticked.length) { ui.bsel = ui.bsel.filter(function (i) { return !S.bingo.marked[i]; }); }
    if (ui.bpick && ui.bpick.id === id) { ui.bpick = null; ui.bshown = []; }
    ui.rate = null; ui.open = null;
    save(); render();
    toast(ticked.length ? 'Bingo: stamped ' + listText(ticked.map(lc)) : (result === 'no' ? 'Noted. We won\'t suggest it again' : 'Glad it helped. Saved to your picks'));
  }
  function watchedDuring(card) {
    return S.watched.filter(function (w) { return w.at >= card.at && (!card.end || w.at <= card.end); });
  }

  // ---------- matching ----------
  function score(t, ctx) {
    var sc = 0, wants = ctx.want, now = ctx.now, f = t.flags || [], att = t.attention || 3;
    var matched = [];
    wants.forEach(function (w) {
      var i = t.wants.indexOf(w);
      if (i !== -1) { sc += 4 + (i === 0 ? 1.5 : 0); matched.push(w); }
    });
    if (wants.length && !matched.length) sc -= 6;
    var wantsTears = has(wants, 'Moved to tears');
    var scary = has(f, 'jump scares') || has(f, 'gore');
    now.forEach(function (n) {
      switch (n) {
        case 'Burnt out':
          sc += att <= 2 ? 2 : (att >= 4 ? -3 : 0);
          if (has(t.wants, 'Cosy and warm') || has(t.wants, 'Calm')) sc += 1;
          break;
        case 'Brain fried':
          sc += att <= 2 ? 3 : (att >= 4 ? -4 : 0);
          if (has(t.wants, 'Laughing')) sc += 1;
          break;
        case 'Stressed':
          if (scary && !has(wants, 'Sleep with the lights on')) sc -= 4;
          if (has(t.vibes, 'Tense')) sc -= 2;
          if (has(t.wants, 'Calm') || has(t.wants, 'Laughing')) sc += 1;
          break;
        case 'Uninspired':
          if (has(t.wants, 'Inspired') || has(t.wants, 'Main character energy') || has(t.wants, 'Curious')) sc += 2.5;
          break;
        case 'Cranky':
          if (has(t.wants, 'Laughing') || has(t.wants, 'Uplifted')) sc += 2.5;
          break;
        case 'In my feelings':
          if (has(t.wants, 'Moved to tears') || has(t.vibes, 'Tender')) sc += 2.5;
          break;
        case 'Adventurous':
          if (has(t.vibes, 'Epic')) sc += 2.5;
          if (has(t.wants, 'Thrilled')) sc += 1.5;
          break;
        case 'Hungover':
          sc += att <= 2 ? 2 : (att >= 4 ? -2 : 0);
          if (t.kind === 'film' && t.runtime) sc += t.runtime <= 100 ? 1 : (t.runtime > 130 ? -2 : 0);
          if (scary || has(f, 'violence')) sc -= 2;
          if (has(t.vibes, 'Wild') || has(t.vibes, 'Tense')) sc -= 1;
          if (has(t.wants, 'Cosy and warm') || has(t.wants, 'Calm')) sc += 1;
          break;
        case 'Overwhelmed':
          sc += att <= 2 ? 2 : (att >= 4 ? -3 : 0);
          if (scary || has(f, 'violence')) sc -= 3;
          break;
        case 'Anxious':
          if (scary && !has(wants, 'Sleep with the lights on')) sc -= 4;
          if (has(t.vibes, 'Tense') || has(t.vibes, 'Jump scare')) sc -= 2;
          if (has(t.wants, 'Calm') || has(t.wants, 'Cosy and warm')) sc += 1;
          break;
        case 'Heartbroken':
          if (has(t.wants, 'Romantic') && !has(wants, 'Romantic')) sc -= 2;
          if (has(f, 'sad ending') && !wantsTears) sc -= 2;
          if (has(t.wants, 'Laughing') || has(t.wants, 'Uplifted') || has(t.wants, 'Hopeful')) sc += 1;
          break;
        case 'Lonely':
          if (has(t.wants, 'Cosy and warm') || has(t.vibes, 'Cosy') || has(t.vibes, 'Feel good')) sc += 1.5;
          break;
        case 'Nostalgic':
          if (has(t.vibes, 'Nostalgic') || has(t.vibes, 'Iconic') || has(t.wants, 'Like a kid again')) sc += 2;
          if (t.year && t.year < 2005) sc += 1;
          break;
        case 'Bored':
          if (has(t.wants, 'Curious') || has(t.wants, 'Mind-blown') || has(t.wants, 'Thrilled')) sc += 1;
          if (has(t.vibes, 'Wild') || has(t.vibes, 'Weird')) sc += 1;
          break;
        case 'Restless':
          if (has(t.wants, 'Thrilled') || has(t.wants, 'Laughing')) sc += 1;
          if (att <= 3) sc += 1;
          if (has(t.vibes, 'Slow burn')) sc -= 2;
          break;
        case 'Happy':
          if (has(t.wants, 'Laughing') || has(t.wants, 'Uplifted')) sc += 0.5;
          break;
      }
    });
    if (has(ctx.avoid, t.id)) sc -= 8;
    if (inQueue(t.id)) sc -= 1;
    if (S.watched.some(function (w) { return w.id === t.id; })) sc -= 5;
    sc += Math.random() * 1.6;
    return { t: t, score: sc, matched: matched };
  }
  function fitsLength(t) {
    if (t.kind !== 'film' || !t.runtime) return true;
    if (S.len === 'Under 100 min') return t.runtime < 100;
    if (S.len === 'Up to 2h') return t.runtime <= 120;
    return true;
  }
  // Low spans rule out demanding titles; 4 and 5 rule nothing out.
  function fitsAttention(t) {
    var a = t.attention || 3;
    return S.span >= 4 || a <= S.span + 1;
  }
  function fitsDecade(t) {
    if (!S.decades.length || !t.year) return true;
    return DECADES.some(function (d) { return has(S.decades, d.l) && t.year >= d.a && t.year <= d.b; });
  }
  // Never relaxed: things you asked to avoid and titles you couldn't stand.
  function allowed(t) {
    if (has(S.disliked, t.id)) return false;
    for (var i = 0; i < AVOID.length; i++) {
      var a = AVOID[i];
      if (!has(S.avoid, a.l)) continue;
      if (a.sub ? t.subtitled : has(t.flags || [], a.f)) return false;
    }
    return true;
  }
  function similarity(a, b) {
    var n = 0;
    a.vibes.forEach(function (v) { if (has(b.vibes, v)) n += 1; });
    a.wants.forEach(function (v) { if (has(b.wants, v)) n += 0.5; });
    (a.genres || []).forEach(function (v) { if (has(b.genres || [], v)) n += 0.5; });
    return n;
  }
  function tasteScore(t) {
    var sc = 0, best = 0, worst = 0;
    var meh = 0;
    S.loved.forEach(function (id) { var x = byId[id]; if (x && x.id !== t.id) best = Math.max(best, similarity(t, x)); });
    S.disliked.forEach(function (id) { var x = byId[id]; if (x) worst = Math.max(worst, similarity(t, x)); });
    // Learn quietly from Watched it answers, so nobody has to fill in the lists by hand.
    S.watched.forEach(function (w) {
      var x = byId[w.id];
      if (!x || x.id === t.id) return;
      if (w.result === 'yes') best = Math.max(best, similarity(t, x));
      else if (w.result === 'no') meh = Math.max(meh, similarity(t, x));
    });
    sc += Math.min(3, best * 0.7) - Math.min(4, worst * 0.9) - Math.min(1.5, meh * 0.4);
    if (has(S.loved, t.id) || has(S.lbSeen, t.id)) sc -= 5; // you've seen it
    return sc;
  }
  // Titles closest to your attention span rank higher.
  function focusScore(t) {
    var a = t.attention || 3;
    return S.span === 3 ? 0 : 1.5 - Math.abs(a - S.span) * 0.6;
  }
  // Soft filters are dropped one at a time (last first) when they leave nothing to pick.
  function candidates(kind, need, relaxed) {
    var soft = [
      { name: 'length', on: kind === 'film' && S.len !== 'Any length', fn: fitsLength },
      { name: 'attention span', on: S.span <= 3, fn: fitsAttention },
      { name: 'decade', on: S.decades.length > 0, fn: fitsDecade }
    ].filter(function (f) { return f.on; });
    var base = catalogue.filter(function (t) { return t.kind === kind && allowed(t); });
    for (var k = soft.length; k >= 0; k--) {
      var use = soft.slice(0, k);
      var list = base.filter(function (t) { return use.every(function (f) { return f.fn(t); }); });
      if (list.length >= need || k === 0) {
        soft.slice(k).forEach(function (f) { if (!has(relaxed, f.name)) relaxed.push(f.name); });
        return list;
      }
    }
    return base;
  }
  function printTickets(fresh) {
    var ctx = { want: S.want, now: S.now, avoid: fresh ? S.seen.slice(-24) : [] };
    var relaxed = [];
    var needF = S.mode === 'Movies' ? 2 : (S.mode === 'Both' ? 1 : 0);
    var needS = S.mode === 'Series' ? 2 : (S.mode === 'Both' ? 1 : 0);
    var rank = function (list) {
      return list.map(function (t) { var r = score(t, ctx); r.score += focusScore(t) + tasteScore(t); return r; })
        .sort(function (a, b) { return b.score - a.score; });
    };
    var films = needF ? rank(candidates('film', needF, relaxed)) : [];
    var series = needS ? rank(candidates('series', needS, relaxed)) : [];
    var picks = films.slice(0, needF).concat(series.slice(0, needS));
    S.tickets = picks.map(function (p) { return { id: p.t.id, matched: p.matched }; });
    S.ticketNote = !picks.length ? 'Nothing in the catalogue fits everything you asked to avoid. Try removing an option.'
      : (relaxed.length ? 'Not enough titles matched, so we loosened your ' + listText(relaxed) + ' setting.' : '');
    picks.forEach(function (p) {
      S.seen.push(p.t.id);
      S.picks.unshift({ id: p.t.id, at: Date.now(), now: S.now.slice(), want: S.want.slice(), source: 'ticket' });
    });
    S.seen = S.seen.slice(-60);
    S.picks = S.picks.slice(0, 40);
    save();
  }
  function optionsCount() {
    return (S.span !== 3 ? 1 : 0) + S.decades.length + S.avoid.length;
  }
  function optionsLine() {
    var bits = [];
    if (SPAN_SHORT[S.span]) bits.push(SPAN_SHORT[S.span]);
    if (S.decades.length) bits.push(S.decades.join(', '));
    if (S.avoid.length) bits.push('No ' + listText(S.avoid.map(lc)));
    return bits.join(' · ');
  }
  function moodLine() {
    var a = S.now.length ? listText(S.now.map(function (x, i) { return i ? lc(x) : x; })) : '';
    var b = S.want.length ? 'want to feel ' + listText(S.want.map(lc)) : '';
    if (a && b) return a + ', ' + b;
    if (a) return a + ', open to anything';
    if (b) return b.charAt(0).toUpperCase() + b.slice(1);
    return 'Open to anything tonight';
  }

  // ---------- screens ----------
  function viewTonight() {
    var seg = MODES.map(function (m) {
      return '<button type="button" data-act="mode" data-v="' + m + '" aria-pressed="' + (S.mode === m) + '">' + m + '</button>';
    }).join('');
    function chips(list, key) {
      return list.map(function (v) {
        return '<button type="button" class="chip" data-act="chip" data-key="' + key + '" data-v="' + esc(v) + '" aria-pressed="' + has(S[key], v) + '">' + esc(v) + '</button>';
      }).join('');
    }
    var len = S.mode === 'Series' ? '' :
      '<div class="group" role="group" aria-labelledby="l-len"><p class="label" id="l-len">How much time?</p><div class="chips grid3">' +
      LENGTHS.map(function (v) { return '<button type="button" class="chip" data-act="len" data-v="' + v + '" aria-pressed="' + (S.len === v) + '">' + v + '</button>'; }).join('') +
      '</div></div>';
    return '<section class="screen">' +
      '<p class="brand">' + ICON.moon + 'MOODY MOVIE</p>' +
      '<h1 class="h-ask">What\'s the mood tonight?</h1>' +
      '<div class="seg" role="group" aria-label="What to watch">' + seg + '</div>' +
      '<div class="group" role="group" aria-labelledby="l-now"><p class="label" id="l-now">Right now I feel</p><div class="chips">' + chips(FEEL_NOW, 'now') + '</div></div>' +
      '<div class="group" role="group" aria-labelledby="l-want"><p class="label" id="l-want">By the end I want to feel</p><div class="chips">' + chips(WANTS, 'want') + '</div></div>' +
      len +
      moreOptions() +
      '<div class="cta">' +
        '<button type="button" class="btn btn-yellow" data-act="print">Print my tickets</button>' +
        '<a class="btn btn-red" href="#roulette">' + ICON.spade(20) + 'All on red</a>' +
      '</div>' +
    '</section>';
  }

  function single(list, key) {
    return list.map(function (v) {
      return '<button type="button" class="chip" data-act="opt1" data-key="' + key + '" data-v="' + esc(v) + '" aria-pressed="' + (S[key] === v) + '">' + esc(v) + '</button>';
    }).join('');
  }
  function multi(list, key) {
    return list.map(function (v) {
      return '<button type="button" class="chip" data-act="chip" data-key="' + key + '" data-v="' + esc(v) + '" aria-pressed="' + has(S[key], v) + '">' + esc(v) + '</button>';
    }).join('');
  }
  function tasteBox(key, label) {
    var chips = S[key].filter(function (id) { return byId[id]; }).map(function (id) {
      return '<button type="button" class="chip on-x" data-act="untaste" data-list="' + key + '" data-id="' + esc(id) + '" aria-label="Remove ' + esc(byId[id].title) + '">' + esc(byId[id].title) + ' <span aria-hidden="true">×</span></button>';
    }).join('');
    return '<div class="group"><label class="label" for="t-' + key + '">' + label + '</label>' +
      (chips ? '<div class="chips">' + chips + '</div>' : '') +
      '<input class="search" id="t-' + key + '" type="search" autocomplete="off" placeholder="Search our ' + catalogue.length + ' titles" data-taste="' + key + '">' +
      '<div class="sugg" id="s-' + key + '" role="listbox" aria-label="Matching titles"></div></div>';
  }
  // Optional fine-tuning, always visible: the Tonight screen scrolls and the buttons stay pinned.
  function moreOptions() {
    var tasteSet = S.loved.length + S.disliked.length;
    return '<div class="more"><div class="more-head"><p class="h2" style="font-size:19px">Fine-tune <span class="sub">(optional)</span></p>' +
        (optionsCount() ? '<button type="button" class="linkbtn" data-act="clearopts">Clear</button>' : '') + '</div>' +
      '<div class="more-body">' +
      '<div class="group"><label class="label" for="span">My attention span</label>' +
        '<input type="range" id="span" class="slider" min="1" max="5" step="1" value="' + S.span + '" aria-describedby="span-out" aria-valuetext="' + esc(SPAN[S.span]) + '">' +
        '<div class="slider-ends" aria-hidden="true"><span>Background</span><span>Total immersion</span></div>' +
        '<output id="span-out" for="span" class="span-out">' + esc(SPAN[S.span]) + '</output></div>' +
      '<div class="group" role="group" aria-labelledby="l-de"><p class="label" id="l-de">Which decade?</p><div class="chips">' + multi(DECADES.map(function (d) { return d.l; }), 'decades') + '</div></div>' +
      '<div class="group" role="group" aria-labelledby="l-av"><p class="label" id="l-av">Please avoid</p><div class="chips">' + multi(AVOID.map(function (a) { return a.l; }), 'avoid') + '</div></div>' +
      '<a class="linkbtn" style="align-self:flex-start" href="#you">' + (tasteSet ? 'Your taste: ' + S.loved.length + ' loved, ' + S.disliked.length + ' not for you · Edit in You' : 'Tell us films you love in You (optional)') + '</a>' +
    '</div></div>';
  }

  function ticketHtml(tk, n) {
    var t = byId[tk.id];
    if (!t) return '';
    var q = inQueue(t.id);
    var mood = (tk.matched && tk.matched[0]) || t.wants[0];
    var matchText = tk.matched && tk.matched.length
      ? '<b>Mood match:</b> ' + esc(listText(tk.matched.map(lc))) + '.'
      : '<b>Also good for:</b> ' + esc(listText(t.wants.slice(0, 2).map(lc))) + '.';
    var heads = t.flags && t.flags.length ? '<div class="heads-up">Heads up: ' + esc(listText(t.flags)) + '.</div>' : '';
    return '<article class="ticket">' +
      '<div class="body">' +
        '<div class="tagrow"><span class="tag ' + (t.kind === 'series' ? 'series' : '') + '">' + (t.kind === 'series' ? 'SERIES' : 'FILM') + '</span>' +
          '<span class="meta">' + esc(t.vibes.join(' · ')) + '</span></div>' +
        '<h2>' + esc(t.title) + '</h2>' +
        '<div class="meta">' + esc(metaLine(t)) + '</div>' +
        '<p class="why">' + esc(t.why) + '</p>' +
        '<div class="match">' + ICON.match + '<span>' + matchText + '</span></div>' +
        heads +
        linksHtml(t) +
        '<button type="button" class="qbtn" data-act="queue" data-src="ticket" data-id="' + esc(t.id) + '" data-mood="' + esc(mood) + '" aria-pressed="' + q + '">' + ICON.bookmark(q) + (q ? 'Queued' : 'Queue it') + '</button>' +
      '</div>' +
      '<div class="stub" aria-hidden="true"><span>Ticket</span><b>' + (n < 10 ? '0' + n : n) + '</b><span>Admit one</span></div>' +
    '</article>';
  }

  function viewTickets() {
    if (!S.tickets.length) printTickets(false);
    return '<section class="screen">' +
      '<div class="head"><a class="back" href="#tonight" aria-label="Back to mood check-in">' + ICON.back + '</a>' +
        '<div style="flex:1"><h1 class="h1">Tonight\'s tickets</h1><div class="sub">' + esc(moodLine()) + '</div>' +
          (optionsLine() ? '<div class="sub">' + esc(optionsLine()) + '</div>' : '') + '</div></div>' +
      (S.ticketNote ? '<p class="banner" style="margin:0">' + esc(S.ticketNote) + '</p>' : '') +
      S.tickets.map(function (tk, i) { return ticketHtml(tk, i + 1); }).join('') +
      '<a class="wild" href="#roulette"><div class="spade-dot">' + ICON.spade(26) + '</div>' +
        '<div style="flex:1"><div class="h2">Wildcard roulette</div><div class="sub">Not feeling these? Spin for a surprise film or series.</div></div>' + ICON.next + '</a>' +
      '<div class="two">' +
        '<button type="button" class="btn" data-act="more">New picks</button>' +
        '<button type="button" class="btn" data-act="party">Send to watch party</button>' +
      '</div>' +
      (!S.joined && !S.joinNudgeHidden ? '<div class="banner"><span>Enjoying Moody Movie? <b>Join the beta list</b> for new features first.</span>' +
        '<span style="display:flex;gap:6px;align-items:center"><a class="btn btn-yellow" style="min-height:40px" href="#join">Join</a>' +
        '<button type="button" class="linkbtn" data-act="hidenudge" aria-label="Hide this message">Not now</button></span></div>' : '') +
      '<p class="note">Queue it, then tap Watched it in your Queue afterwards. We stop suggesting what you have seen, and your bingo squares tick themselves.</p>' +
    '</section>';
  }

  function viewRoulette() {
    var n = VIBES.length, seg = 360 / n;
    var stops = VIBES.map(function (v, i) {
      var c = i === n - 1 ? '#1e5a6e' : (i % 2 ? '#3f2c7a' : '#25306e');
      return c + ' ' + (i * seg).toFixed(3) + 'deg ' + ((i + 1) * seg).toFixed(3) + 'deg';
    }).join(',');
    var labels = VIBES.map(function (v, i) {
      var deg = i * seg + seg / 2;
      // labels on the left half turn the other way so they never read upside down
      var flip = deg > 180 ? 90 : -90;
      return '<span class="lbl" style="transform: rotate(' + deg.toFixed(2) + 'deg) translateY(-104px) rotate(' + flip + 'deg)">' + esc(v) + '</span>';
    }).join('');
    var kinds = ['Films', 'Series', 'Either'].map(function (k) {
      return '<button type="button" data-act="wkind" data-v="' + k + '" aria-pressed="' + (ui.wheelKind === k) + '">' + k + '</button>';
    }).join('');
    var res = '';
    if (ui.spun && !ui.spinning) {
      var t = byId[ui.spun.id];
      var q = inQueue(t.id);
      res = '<article class="card result" aria-live="polite">' +
        '<div class="tagrow"><span class="tag ' + (t.kind === 'series' ? 'series' : '') + '">' + (t.kind === 'series' ? 'SERIES' : 'FILM') + '</span>' +
          '<span class="meta">Landed on ' + esc(ui.spun.vibe) + '</span></div>' +
        '<h2 class="h2" style="font-size:26px">' + esc(t.title) + '</h2>' +
        '<div class="meta">' + esc(metaLine(t)) + '</div>' +
        '<p class="why">' + esc(t.why) + '</p>' +
        (t.flags && t.flags.length ? '<div class="heads-up">Heads up: ' + esc(listText(t.flags)) + '.</div>' : '') +
        linksHtml(t) +
        '<div class="two">' +
          '<button type="button" class="qbtn solid" style="min-height:46px;justify-content:center;align-self:stretch" data-act="queue" data-src="roulette" data-id="' + esc(t.id) + '" data-mood="' + esc(t.wants[0]) + '" aria-pressed="' + q + '">' + ICON.bookmark(q) + (q ? 'Queued' : 'Queue it') + '</button>' +
          '<button type="button" class="btn" data-act="spin">Spin again</button>' +
        '</div>' +
      '</article>';
    } else if (!ui.spinning) {
      res = '<p class="sub" style="text-align:center">Tap the spade to spin. Wherever it stops is tonight\'s wildcard.</p>';
    } else {
      res = '<p class="sub" style="text-align:center">Spinning…</p>';
    }
    return '<section class="screen">' +
      '<div class="head"><a class="back" href="#tonight" aria-label="Back to Tonight">' + ICON.back + '</a>' +
        '<h1 class="h1" style="flex:1">Wildcard roulette</h1></div>' +
      '<div class="seg" role="group" aria-label="Spin for">' + kinds + '</div>' +
      '<div class="wheel-wrap"><div class="pointer" aria-hidden="true"></div>' +
        '<div class="wheel"><div class="disc" id="disc" style="background: conic-gradient(' + stops + '); transform: rotate(' + ui.angle + 'deg)">' + labels + '</div>' +
        '<button type="button" class="hub" data-act="spin" aria-label="Spin the wheel"' + (ui.spinning ? ' disabled' : '') + '>' + ICON.spade(40) + '</button></div>' +
      '</div>' +
      res +
    '</section>';
  }

  function viewQueue() {
    var items = S.queue.filter(function (q) { return byId[q.id]; });
    var moods = WANTS.filter(function (w) { return items.some(function (q) { return q.mood === w; }); });
    if (ui.filter !== 'All' && !has(moods, ui.filter)) ui.filter = 'All';
    var chips = ['All'].concat(moods).map(function (m) {
      return '<button type="button" class="chip" data-act="qfilter" data-v="' + esc(m) + '" aria-pressed="' + (ui.filter === m) + '">' + esc(m) + '</button>';
    }).join('');
    var body;
    if (!items.length) {
      body = '<div class="empty">Nothing queued yet.<br>Print some tickets or spin the roulette, then tap <b>Queue it</b> to save a title for later.<br><br><a class="btn btn-yellow" href="#tonight">Go to Tonight</a></div>';
    } else {
      body = moods.filter(function (m) { return ui.filter === 'All' || ui.filter === m; }).map(function (m) {
        var list = items.filter(function (q) { return q.mood === m; });
        return '<section class="qgroup"><h2>' + esc(m) + ' <span>' + list.length + '</span></h2>' +
          list.map(function (q) {
            var t = byId[q.id], open = ui.open === q.id, pid = 'q-' + t.id;
            return '<div class="qitem">' +
              '<button type="button" class="qrow" data-act="qopen" data-id="' + esc(t.id) + '" aria-expanded="' + open + '" aria-controls="' + esc(pid) + '">' +
                '<span class="tag ' + (t.kind === 'series' ? 'series' : '') + '">' + (t.kind === 'series' ? 'SERIES' : 'FILM') + '</span>' +
                '<span style="flex:1;min-width:0"><div class="t">' + esc(t.title) + '</div><div class="m">' + esc(metaLine(t)) + '</div></span>' +
                ICON.chev +
              '</button>' +
              (open ? '<div class="qmore" id="' + esc(pid) + '">' +
                '<p>' + esc(t.synopsis) + '</p>' +
                '<div class="src">Synopsis adapted from <a href="' + esc(t.links.wikipedia) + '" rel="noopener">Wikipedia</a> (CC BY-SA 4.0)</div>' +
                '<div class="whybox"><b>' + esc(WHY_LABEL[m] || 'Why it fits') + '</b>' + esc(t.why) + '</div>' +
                (t.flags && t.flags.length ? '<div class="heads-up">Heads up: ' + esc(listText(t.flags)) + '.</div>' : '') +
                linksHtml(t) +
                (ui.rate === t.id
                  ? '<div class="rate" role="group" aria-label="Did it work?"><p class="label" style="font-size:16px">' + esc(ASK[m] || 'Did it help your mood?') + '</p><div class="chips">' +
                      ['yes', 'bit', 'no'].map(function (r) { return '<button type="button" class="chip" data-act="rate" data-id="' + esc(t.id) + '" data-v="' + r + '">' + RESULT_TEXT[r] + '</button>'; }).join('') +
                    '</div><button type="button" class="linkbtn" style="align-self:flex-start" data-act="watched" data-id="' + esc(t.id) + '">Not yet, cancel</button></div>'
                  : '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' +
                      '<button type="button" class="qbtn" data-act="watched" data-id="' + esc(t.id) + '">Watched it</button>' +
                      '<button type="button" class="linkbtn" data-act="unqueue" data-id="' + esc(t.id) + '">Remove from queue</button>' +
                    '</div>') +
              '</div>' : '') +
            '</div>';
          }).join('') + '</section>';
      }).join('');
    }
    return '<section class="screen">' +
      '<h1 class="h1">Queue</h1>' +
      (items.length ? '<div class="chips row" role="group" aria-label="Filter by mood">' + chips + '</div>' : '') +
      body +
    '</section>';
  }

  // Mood Bingo: the title that fits the most chosen squares, then your Tonight mood and taste.
  function findBingoPick() {
    var card = S.bingo, sel = ui.bsel.slice();
    var seen = S.watched.map(function (w) { return w.id; });
    var ctx = { want: S.want, now: S.now, avoid: [] };
    var pool = catalogue.filter(function (t) { return allowed(t) && !has(seen, t.id); });
    var fresh = pool.filter(function (t) { return !has(ui.bshown, t.id); });
    var ranked = (fresh.length ? fresh : pool).map(function (t) {
      var fits = sel.filter(function (i) { return SQ[card.labels[i]] && SQ[card.labels[i]].fn(t); });
      var r = score(t, ctx);
      return { t: t, fits: fits, matched: r.matched, sc: fits.length * 100 + r.score + tasteScore(t) };
    }).sort(function (a, b) { return b.sc - a.sc; });
    var best = ranked[0];
    if (!best || !best.fits.length) { ui.bpick = { none: true, sel: sel }; return; }
    var t = best.t;
    ui.bshown.push(t.id);
    ui.bpick = { id: t.id, sel: sel, fits: best.fits, matched: best.matched,
      also: fitsOnCard(t, card, 'yes').filter(function (i) { return !has(sel, i); }) };
    S.picks.unshift({ id: t.id, at: Date.now(), now: S.now.slice(), want: S.want.slice(), source: 'bingo' });
    S.picks = S.picks.slice(0, 40);
    save();
  }
  // Squares that something already in your queue would stamp.
  function pendingSquares(card) {
    var out = {};
    S.queue.forEach(function (q) { var t = byId[q.id]; if (t) fitsOnCard(t, card, 'yes').forEach(function (i) { out[i] = true; }); });
    return out;
  }
  function bingoPickHtml() {
    var p = ui.bpick, card = S.bingo;
    if (!p) return '';
    var name = function (i) { return lc(card.labels[i]); };
    if (p.none) return '<div class="empty bpick">Nothing in the catalogue fits ' + (p.sel.length > 1 ? 'any of those squares' : 'that square') + ' with your avoid list. Try another square.</div>';
    var t = byId[p.id];
    if (!t) return '';
    var q = inQueue(t.id), n = p.fits.length + p.also.length;
    var fitText = p.fits.length === p.sel.length
      ? (p.sel.length === 1 ? 'Fits your square: ' + name(p.fits[0]) + '.' : 'Fits all ' + p.sel.length + ' of your squares: ' + listText(p.fits.map(name)) + '.')
      : 'Closest match: fits ' + p.fits.length + ' of your ' + p.sel.length + ' squares, ' + listText(p.fits.map(name)) + '.';
    var mood = (p.matched && p.matched[0]) || t.wants[0];
    return '<article class="ticket bpick" aria-live="polite">' +
      '<div class="body">' +
        '<div class="tagrow"><span class="tag ' + (t.kind === 'series' ? 'series' : '') + '">' + (t.kind === 'series' ? 'SERIES' : 'FILM') + '</span>' +
          '<span class="meta">' + esc(t.vibes.join(' · ')) + '</span></div>' +
        '<h2>' + esc(t.title) + '</h2>' +
        '<div class="meta">' + esc(metaLine(t)) + '</div>' +
        '<div class="match">' + ICON.match + '<span><b>' + esc(fitText) + '</b>' +
          (p.also.length ? ' Bonus: it also stamps ' + esc(listText(p.also.map(name))) + '.' : '') + '</span></div>' +
        (p.matched && p.matched.length ? '<div class="meta">Mood match: ' + esc(listText(p.matched.map(lc))) + '.</div>' : '') +
        '<p class="why">' + esc(t.why) + '</p>' +
        (t.flags && t.flags.length ? '<div class="heads-up">Heads up: ' + esc(listText(t.flags)) + '.</div>' : '') +
        linksHtml(t) +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
          '<button type="button" class="qbtn solid" data-act="bqueue" data-id="' + esc(t.id) + '" data-mood="' + esc(mood) + '" aria-pressed="' + q + '">' + ICON.bookmark(q) + (q ? 'Queued' : 'Queue it') + '</button>' +
          '<button type="button" class="qbtn" data-act="banother">Another one</button>' +
        '</div>' +
      '</div>' +
      '<div class="stub" aria-hidden="true"><span>Stamps</span><b>' + n + '</b><span>' + (n === 1 ? 'square' : 'squares') + '</span></div>' +
    '</article>';
  }

  function bingoLines(marked) {
    return LINES.filter(function (l) { return marked[l[0]] && marked[l[1]] && marked[l[2]]; });
  }
  function cardGrid(card, interactive) {
    var wins = {}, pend = interactive ? pendingSquares(card) : {};
    bingoLines(card.marked).forEach(function (l) { l.forEach(function (i) { wins[i] = true; }); });
    return '<div class="bingo" role="group" aria-label="Mood Bingo card">' + card.labels.map(function (lab, i) {
      var st = card.marked[i], sel = interactive && has(ui.bsel, i), pd = !st && pend[i];
      var cls = 'sq' + (st ? ' stamped' : '') + (pd ? ' pending' : '') + (wins[i] ? ' win' : '') + (interactive ? '' : ' static');
      var state = st ? ', stamped' : (pd ? ', waiting in your queue' : '');
      if (interactive) return '<button type="button" class="' + cls + '" data-act="sq" data-i="' + i + '"' +
        (st ? ' aria-label="' + esc(lab) + state + '"' : ' aria-pressed="' + sel + '"' + (pd ? ' aria-label="' + esc(lab) + state + '"' : '')) + '>' + esc(lab) + '</button>';
      return '<div class="' + cls + '" role="img" aria-label="' + esc(lab) + state + '">' + esc(lab) + '</div>';
    }).join('') + '</div>';
  }

  function viewQuests() {
    var c = S.bingo, count = c.marked.filter(Boolean).length, lines = bingoLines(c.marked).length;
    var last = S.bingoHistory[0];
    var picks = S.picks.filter(function (p) { return byId[p.id]; }).slice(0, 6);
    var banner = lines ? '<div class="banner"><span><b>Bingo' + (lines > 1 ? ' x' + lines : '') + '!</b> You filled a line.</span><a class="btn btn-yellow" style="min-height:40px" href="#bingo">See the card</a></div>' : '';
    return '<section class="screen">' +
      '<h1 class="h1">Quests</h1>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
        '<h2 class="h2">Mood Bingo</h2>' +
        '<button type="button" class="btn" style="min-height:40px" data-act="reshuffle">Reshuffle</button>' +
      '</div>' +
      '<p class="sub" style="margin:0">Choose up to ' + PICK_MAX + ' squares and we\'ll find one film or series that fits as many as possible. Watch it, tap <b>Watched it</b> in your Queue, and every square it fits gets stamped.</p>' +
      banner +
      cardGrid(c, true) +
      '<p class="note">' + count + ' of 9 stamped · ' + (Object.keys(pendingSquares(c)).length ? 'outlined squares are waiting in your queue · ' : '') + 'fill a line for a bingo</p>' +
      '<button type="button" class="btn btn-yellow" data-act="bfind"' + (ui.bsel.length ? '' : ' disabled') + '>' +
        (ui.bsel.length ? 'Find my film for ' + ui.bsel.length + (ui.bsel.length === 1 ? ' square' : ' squares') : 'Choose a square to start') + '</button>' +
      ((S.now.length || S.want.length) ? '<p class="note">Your Tonight mood shapes the pick: ' + esc(lc(moodLine())) + '. <a href="#tonight">Change</a></p>'
        : '<p class="note">Tip: set your mood on <a href="#tonight">Tonight</a> and Bingo will use it too.</p>') +
      bingoPickHtml() +
      (last ? '<a class="linkbtn" style="align-self:flex-start" href="#bingo-last">Last card: ' + (bingoLines(last.marked).length ? 'Bingo x' + bingoLines(last.marked).length : last.marked.filter(Boolean).length + ' of 9') + ' · See the card</a>' : '') +
      '<h2 class="h2" style="margin-top:6px">Your past picks</h2>' +
      (picks.length ? picks.map(function (p) {
        var t = byId[p.id];
        var how = (p.now && p.now.length ? p.now[0] : '') + (p.want && p.want.length ? (p.now && p.now.length ? ' to ' : 'For ') + lc(p.want[0]) : '');
        var w = S.watched.filter(function (x) { return x.id === p.id; })[0];
        var pill = w ? (w.result === 'no' ? 'Watched' : 'Mood lifted') : (inQueue(p.id) ? 'Queued' : (p.source === 'roulette' ? 'Wildcard' : (p.source === 'bingo' ? 'Bingo' : 'Ticket')));
        return '<div class="pick"><div style="min-width:0"><div class="t">' + esc(t.title) + '</div><div class="m">' +
          esc((t.kind === 'series' ? 'Series' : 'Film') + ' · ' + ago(p.at) + (how ? ' · ' + how : '')) + '</div></div><span class="pill">' + pill + '</span></div>';
      }).join('') : '<div class="empty">Your tickets and wildcards will show up here.</div>') +
    '</section>';
  }

  function viewBingo(useLast) {
    var card = useLast ? S.bingoHistory[0] : S.bingo;
    if (!card) { location.hash = '#quests'; return ''; }
    var lines = bingoLines(card.marked).length, filled = card.marked.filter(Boolean).length;
    var nights = watchedDuring(card), lifted = nights.filter(function (w) { return w.result !== 'no'; });
    var best = nights.filter(function (w) { return w.result === 'yes'; })[0];
    var extra = nights.length
      ? '<div class="tiles"><div class="tile"><b>' + lifted.length + '/' + nights.length + '</b><span>' + (nights.length === 1 ? 'night' : 'nights') + ' mood lifted</span></div>' +
          '<div class="tile"><span>Best mood lift</span><b style="font-size:18px;margin-top:4px">' + esc(best && byId[best.id] ? byId[best.id].title : 'Not yet') + '</b></div></div>'
      : '<p class="note">Tap Watched it in your Queue after a film or episode, and this card will show how many nights lifted your mood.</p>';
    return '<section class="screen">' +
      '<div class="head"><a class="back" href="#quests" aria-label="Back to Quests">' + ICON.back + '</a>' +
        '<div style="flex:1"><h1 class="h1">' + (useLast ? 'Last card' : 'Your card') + '</h1><div class="sub">Started ' + esc(ago(card.at)) + '</div></div></div>' +
      '<p class="big">' + (lines ? 'BINGO' + (lines > 1 ? ' x' + lines : '') : 'No bingo yet') + '</p>' +
      cardGrid(card, false) +
      '<div class="tiles"><div class="tile"><b>' + filled + '/9</b><span>squares filled</span></div>' +
        '<div class="tile"><b>' + lines + '</b><span>' + (lines === 1 ? 'line' : 'lines') + ' completed</span></div></div>' +
      extra +
      '<div class="two">' +
        '<button type="button" class="btn" data-act="sharecard" data-last="' + (useLast ? 1 : 0) + '">Share card</button>' +
        (useLast ? '<a class="btn" href="#quests">Back</a>' : '<button type="button" class="btn btn-yellow" data-act="newcard">Start new card</button>') +
      '</div>' +
    '</section>';
  }

  function viewJoin() {
    if (S.joined) {
      return '<section class="screen">' +
        '<div class="head"><a class="back" href="#you" aria-label="Back to You">' + ICON.back + '</a><h1 class="h1" style="flex:1">You\'re in</h1></div>' +
        '<div class="card"><p class="big" style="font-size:32px">See you soon</p><p class="sub" style="margin:0">You\'re on the Moody Movie beta list. We\'ll email you when there\'s something new, and every email will have an unsubscribe link.</p>' +
        '<a class="btn btn-yellow" href="#tonight">Back to Tonight</a></div></section>';
    }
    var open = !!SIGNUP.action;
    return '<section class="screen">' +
      '<div class="head"><a class="back" href="#you" aria-label="Back to You">' + ICON.back + '</a><h1 class="h1" style="flex:1">Join the beta list</h1></div>' +
      '<form class="card" id="join-form" novalidate>' +
        '<p class="sub" style="margin:0">Moody Movie is brand new. Leave your email and you\'ll be first to hear about new moods, features and the app.</p>' +
        '<label class="label" for="join-email">Email</label>' +
        '<input class="search" id="join-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@example.com">' +
        '<label class="consent"><input type="checkbox" id="join-ok" required> <span>Email me about Moody Movie. I can unsubscribe at any time.</span></label>' +
        // honeypot: hidden from people, bots tend to fill it in
        '<input type="text" name="website" id="join-hp" tabindex="-1" autocomplete="off" class="sr-only" aria-hidden="true">' +
        '<button type="submit" class="btn btn-yellow" id="join-go"' + (open ? '' : ' disabled') + '>' + (open ? 'Join the list' : 'Signups open soon') + '</button>' +
        '<p class="note" id="join-msg" role="status">' + (open ? '' : 'The signup list is being set up. Check back in a few days.') + '</p>' +
        '<p class="note">We only use your email to send Moody Movie updates. <a href="#privacy">Privacy</a></p>' +
      '</form>' +
    '</section>';
  }
  function viewPrivacy() {
    return '<section class="screen">' +
      '<div class="head"><a class="back" href="#join" aria-label="Back">' + ICON.back + '</a><h1 class="h1" style="flex:1">Privacy</h1></div>' +
      '<div class="card">' +
        '<p class="sub" style="margin:0"><b>What stays on your device.</b> Your moods, picks, queue, taste and bingo card are saved in this browser only. We never see them.</p>' +
        '<p class="sub" style="margin:0"><b>Your email, if you join the beta list.</b> We keep it in a private Google Sheet (Google stores it for us) and use it only to send Moody Movie updates. We never sell it or share it for advertising.</p>' +
        '<p class="sub" style="margin:0"><b>Leaving.</b> Every email has an unsubscribe link. You can also ask us to delete your email at any time by writing to <a href="mailto:hello@enikotarkany.com">hello@enikotarkany.com</a>.</p>' +
        '<p class="sub" style="margin:0"><b>Who runs this.</b> Moody Movie is made by Eniko. Questions about your data go to the same address.</p>' +
        '<p class="sub" style="margin:0"><b>Links.</b> Rotten Tomatoes, Wikipedia and search links take you to other sites, which have their own privacy policies.</p>' +
      '</div>' +
    '</section>';
  }

  function viewYou() {
    var lb = S.lbImport;
    return '<section class="screen">' +
      '<h1 class="h1">You</h1>' +
      (S.joined
        ? '<div class="card"><h2 class="h2" style="font-size:19px">You\'re on the beta list</h2><p class="sub" style="margin:0">Thanks for joining. We\'ll email you when there\'s something new.</p></div>'
        : '<a class="wild" href="#join"><div class="spade-dot">' + ICON.spade(26) + '</div><div style="flex:1"><div class="h2">Join the beta list</div><div class="sub">Be first to hear about new features. Just your email.</div></div>' + ICON.next + '</a>') +
      '<div class="card">' +
        '<h2 class="h2">Your taste</h2>' +
        '<p class="sub" style="margin:0">Optional, and remembered on this device, so you only do it once. Moody Movie also learns from your Watched it answers in the Queue.</p>' +
        tasteBox('loved', 'Films and series I loved') +
        tasteBox('disliked', 'Films and series I couldn\'t stand') +
        '<div class="group"><p class="label">Import from Letterboxd</p>' +
          '<p class="note">Already rate films on Letterboxd? Export your data from your Letterboxd account settings, then choose the ZIP file here (or the ratings.csv inside it) to fill in both lists in one go. It is read on this device only and never uploaded.</p>' +
          '<label class="btn" for="lb-file" style="align-self:flex-start">Choose Letterboxd export</label>' +
          '<input id="lb-file" class="sr-only" type="file" accept=".zip,.csv,text/csv,application/zip">' +
          (lb ? '<p class="note" style="color:#dfe5ff">' + esc(lb.text) + ' <button type="button" class="linkbtn" data-act="lbclear">Undo import</button></p>' : '') +
        '</div>' +
      '</div>' +
      '<div class="card invite">' +
        '<h2 class="h2">Bring a +1</h2>' +
        '<p class="sub" style="margin:0">Invite another moody movie buff. Movie nights are better with someone who gets your mood.</p>' +
        '<label class="sr-only" for="invite">Your invite link</label>' +
        '<input id="invite" type="text" readonly value="' + esc(inviteUrl()) + '">' +
        '<div class="two">' +
          '<button type="button" class="btn btn-yellow" data-act="copyinvite">Copy link</button>' +
          '<button type="button" class="btn" data-act="shareinvite">Share link</button>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<h2 class="h2" style="font-size:18px">About this beta</h2>' +
        '<p class="sub" style="margin:0">Moody Movie matches ' + catalogue.length + ' hand-tagged films and series to your mood. Your picks, queue, taste and bingo card stay in this browser only. There are no accounts yet.</p>' +
        '<p class="foot">Film and series facts from <a href="https://www.wikidata.org" rel="noopener">Wikidata</a> (CC0). Synopses from <a href="https://en.wikipedia.org" rel="noopener">Wikipedia</a> (CC BY-SA 4.0), linked per title. Mood tags and notes by Moody Movie. Rotten Tomatoes and other sites are linked for reference only and are not affiliated.</p>' +
        '<button type="button" class="linkbtn" style="align-self:flex-start" data-act="reset">Clear my data on this device</button>' +
      '</div>' +
    '</section>';
  }

  // ---------- router ----------
  var ROUTES = {
    tonight: { tab: 'tonight', view: viewTonight },
    tickets: { tab: 'tonight', view: viewTickets },
    roulette: { tab: 'tonight', view: viewRoulette },
    queue: { tab: 'queue', view: viewQueue },
    quests: { tab: 'quests', view: viewQuests },
    bingo: { tab: 'quests', view: function () { return viewBingo(false); } },
    'bingo-last': { tab: 'quests', view: function () { return viewBingo(true); } },
    you: { tab: 'you', view: viewYou },
    join: { tab: 'you', view: viewJoin },
    privacy: { tab: 'you', view: viewPrivacy },
    plus: { tab: 'you', view: viewYou }   // old links to the +1 tab still work
  };
  var TITLES = { tonight: 'Tonight', tickets: "Tonight's tickets", roulette: 'Wildcard roulette', queue: 'Queue', quests: 'Quests', bingo: 'Mood Bingo card', 'bingo-last': 'Last bingo card', you: 'You', plus: 'You', join: 'Join the beta list', privacy: 'Privacy' };
  var current = null;

  function route() {
    var name = (location.hash || '#tonight').slice(1);
    if (!ROUTES[name]) name = 'tonight';
    var changed = name !== current;
    current = name;
    render();
    document.title = 'Moody Movie · ' + TITLES[name];
    Array.prototype.forEach.call(document.querySelectorAll('nav.tabs a'), function (a) {
      if (a.getAttribute('data-tab') === ROUTES[name].tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (changed) {
      var main = document.getElementById('main');
      main.scrollTop = 0;
      main.focus({ preventScroll: true });
    }
  }
  function render() {
    var main = document.getElementById('main');
    var keep = main.scrollTop;
    main.innerHTML = ROUTES[current].view();
    main.scrollTop = keep;
  }
  function go(name) {
    if (location.hash === '#' + name) route();
    else location.hash = '#' + name;
  }

  // ---------- roulette ----------
  function spin() {
    if (ui.spinning) return;
    var kind = ui.wheelKind === 'Films' ? 'film' : (ui.wheelKind === 'Series' ? 'series' : null);
    // only land on vibes that have something to show
    var options = [];
    VIBES.forEach(function (v, k) {
      var pool = catalogue.filter(function (t) { return has(t.vibes, v) && (!kind || t.kind === kind) && allowed(t); });
      if (pool.length) options.push({ k: k, vibe: v, pool: pool });
    });
    if (!options.length) return;
    var o = options[Math.floor(Math.random() * options.length)];
    var recent = S.seen.slice(-20);
    var fresh = o.pool.filter(function (t) { return !has(recent, t.id); });
    var list = fresh.length ? fresh : o.pool;
    var t = list[Math.floor(Math.random() * list.length)];
    var seg = 360 / VIBES.length, centre = o.k * seg + seg / 2, a = ui.angle;
    ui.angle = a - (((a % 360) + 360) % 360) + 1800 + (360 - centre);
    ui.spinning = true;
    ui.spun = { id: t.id, vibe: o.vibe };
    render();
    var disc = document.getElementById('disc');
    if (disc) {
      disc.style.transform = 'rotate(' + (a) + 'deg)';
      void disc.offsetWidth; // let the browser register the start angle before animating
      disc.style.transform = 'rotate(' + ui.angle + 'deg)';
    }
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () {
      ui.spinning = false;
      S.seen.push(t.id); S.seen = S.seen.slice(-60);
      S.picks.unshift({ id: t.id, at: Date.now(), now: S.now.slice(), want: [], source: 'roulette' });
      S.picks = S.picks.slice(0, 40);
      save();
      if (current === 'roulette') render();
    }, reduce ? 50 : 3300);
  }

  // ---------- events ----------
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    switch (act) {
      case 'mode': S.mode = v; save(); render(); break;
      case 'chip': toggleIn(S[el.getAttribute('data-key')], v); save(); render(); break;
      case 'len': S.len = v; save(); render(); break;
      case 'opt1': { var k1 = el.getAttribute('data-key'); S[k1] = S[k1] === v ? null : v; save(); render(); break; }
      case 'clearopts': S.span = 3; S.decades = []; S.avoid = []; save(); render(); break;
      case 'taste': {
        var lst = el.getAttribute('data-list'), other = lst === 'loved' ? 'disliked' : 'loved', tid = el.getAttribute('data-id');
        S[other] = S[other].filter(function (x) { return x !== tid; });
        if (!has(S[lst], tid)) S[lst].push(tid);
        save(); render();
        var again = document.getElementById('t-' + lst); if (again) again.focus();
        break;
      }
      case 'untaste': { var ul = el.getAttribute('data-list'), uid = el.getAttribute('data-id'); S[ul] = S[ul].filter(function (x) { return x !== uid; }); save(); render(); break; }
      case 'lbclear': {
        var imp = S.lbImport || {};
        S.loved = S.loved.filter(function (x) { return !has(imp.loved || [], x); });
        S.disliked = S.disliked.filter(function (x) { return !has(imp.disliked || [], x); });
        S.lbSeen = []; S.lbImport = null; save(); render(); toast('Letterboxd import removed'); break;
      }
      case 'print': printTickets(true); go('tickets'); break;
      case 'more': printTickets(true); render(); document.getElementById('main').scrollTop = 0; break;
      case 'queue': queueToggle(el.getAttribute('data-id'), el.getAttribute('data-mood'), el.getAttribute('data-src')); render(); break;
      case 'watched': { var wid = el.getAttribute('data-id'); ui.rate = ui.rate === wid ? null : wid; render(); break; }
      case 'rate': markWatched(el.getAttribute('data-id'), el.getAttribute('data-v')); break;
      case 'unqueue': queueToggle(el.getAttribute('data-id')); ui.open = null; render(); break;
      case 'party': {
        var names = S.tickets.map(function (tk) { var t = byId[tk.id]; return t ? t.title + (t.year ? ' (' + t.year + ')' : '') : ''; }).filter(Boolean);
        shareOrCopy('Watch party', 'Tonight\'s Moody Movie tickets: ' + listText(names) + '. Which one?', inviteUrl(), 'Copied, paste it into your group chat');
        break;
      }
      case 'wkind': ui.wheelKind = v; ui.spun = null; render(); break;
      case 'spin': spin(); break;
      case 'qfilter': ui.filter = v; render(); break;
      case 'qopen': { var id = el.getAttribute('data-id'); ui.open = ui.open === id ? null : id; render(); break; }
      case 'sq': {
        var i = +el.getAttribute('data-i');
        if (S.bingo.marked[i]) {
          var by = S.bingo.by && byId[S.bingo.by[i]];
          toast(by ? 'Stamped by ' + by.title : 'Already stamped');
          break;
        }
        if (has(ui.bsel, i)) ui.bsel = ui.bsel.filter(function (x) { return x !== i; });
        else if (ui.bsel.length >= PICK_MAX) { toast('Up to ' + PICK_MAX + ' squares at a time'); break; }
        else ui.bsel.push(i);
        ui.bpick = null; ui.bshown = [];
        render(); break;
      }
      case 'bfind': case 'banother':
        if (!ui.bsel.length) break;
        findBingoPick(); render();
        var pk = document.querySelector('.bpick');
        if (pk && pk.scrollIntoView) pk.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        break;
      case 'bqueue': {
        var bid = el.getAttribute('data-id'), was = inQueue(bid);
        queueToggle(bid, el.getAttribute('data-mood'), 'bingo');
        if (!was && ui.bpick) {
          var k = ui.bpick.fits.length + ui.bpick.also.length;
          ui.bsel = [];
          toast('Queued. Tap Watched it in your Queue afterwards to stamp ' + k + (k === 1 ? ' square' : ' squares'));
        }
        render(); break;
      }
      case 'reshuffle': {
        var keep = S.bingo.labels.filter(function (l, i) { return S.bingo.marked[i]; });
        var fresh = shuffle(BINGO_POOL.filter(function (l) { return !has(S.bingo.labels, l); }));
        if (fresh.length < 9 - keep.length) fresh = fresh.concat(shuffle(BINGO_POOL.filter(function (l) { return !has(keep, l) && !has(fresh, l); })));
        S.bingo.labels = S.bingo.labels.map(function (l, i) { return S.bingo.marked[i] ? l : fresh.shift(); });
        ui.bsel = []; ui.bpick = null; ui.bshown = [];
        save(); render(); break;
      }
      case 'newcard':
        S.bingo.end = Date.now();
        S.bingoHistory.unshift(S.bingo); S.bingoHistory = S.bingoHistory.slice(0, 12);
        S.bingo = newCard(); ui.bsel = []; ui.bpick = null; ui.bshown = []; save(); go('quests'); toast('New card, good luck'); break;
      case 'sharecard': {
        var card = el.getAttribute('data-last') === '1' ? S.bingoHistory[0] : S.bingo;
        var n = bingoLines(card.marked).length, rows = [0, 3, 6].map(function (r) {
          return [0, 1, 2].map(function (c) { return card.marked[r + c] ? '🟨' : '⬛'; }).join('');
        }).join('\n');
        shareOrCopy('Mood Bingo', 'My Moody Movie bingo card' + (n ? ': BINGO' + (n > 1 ? ' x' + n : '') : '') + '\n' + rows + '\n', inviteUrl(), 'Card copied');
        break;
      }
      case 'copyinvite': {
        var input = document.getElementById('invite');
        copyText(inviteUrl(), function (ok) {
          if (ok) { el.textContent = 'Copied'; toast('Link copied'); setTimeout(function () { el.textContent = 'Copy link'; }, 2000); }
          else { input.focus(); input.select(); toast('Press and hold to copy'); }
        });
        break;
      }
      case 'shareinvite':
        shareOrCopy('Moody Movie', 'Pick a film or series by how you feel tonight. Come be my +1 on Moody Movie:', inviteUrl(), 'Invite copied');
        break;
      case 'hidenudge': S.joinNudgeHidden = true; save(); render(); break;
      case 'reset':
        // two taps instead of a confirm() dialog, which some embedded browsers block
        if (el.getAttribute('data-armed') !== '1') {
          el.setAttribute('data-armed', '1');
          el.textContent = 'Tap again to clear your queue, picks and bingo cards';
          break;
        }
        S = defaults(); save(); render(); toast('Cleared');
        break;
    }
  });
  function norm(x) {
    return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  }
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'span') {
      S.span = +e.target.value; save();
      var out = document.getElementById('span-out');
      if (out) out.textContent = SPAN[S.span];
      e.target.setAttribute('aria-valuetext', SPAN[S.span]);
      return;
    }
    var inp = e.target.closest && e.target.closest('[data-taste]');
    if (!inp) return;
    var key = inp.getAttribute('data-taste'), q = norm(inp.value), box = document.getElementById('s-' + key);
    if (!box) return;
    if (q.length < 2) { box.innerHTML = ''; return; }
    var hits = catalogue.filter(function (t) { return norm(t.title).indexOf(q) !== -1 && !has(S[key], t.id); }).slice(0, 6);
    box.innerHTML = hits.length ? hits.map(function (t) {
      return '<button type="button" role="option" class="sugg-item" data-act="taste" data-list="' + key + '" data-id="' + esc(t.id) + '">' +
        esc(t.title) + ' <span>' + esc((t.kind === 'series' ? 'Series' : 'Film') + (t.year ? ' · ' + t.year : '')) + '</span></button>';
    }).join('') : '<p class="note" style="padding:6px 2px">Not in our catalogue yet.</p>';
  });

  // --- Letterboxd import (runs in the browser; the file never leaves the device)
  function parseCsv(text) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    return rows.slice(1).filter(function (r) { return r.length > 1; }).map(function (r) {
      var o = {}; head.forEach(function (h, j) { o[h] = (r[j] || '').trim(); }); return o;
    });
  }
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      if (window.JSZip) return ok();
      var sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = function () { fail(new Error('zip reader')); };
      document.head.appendChild(sc);
    });
  }
  function readExport(file) {
    if (/\.csv$/i.test(file.name)) return file.text().then(function (t) { return [{ name: file.name, text: t }]; });
    return loadScript(JSZIP_URL).then(function () { return window.JSZip.loadAsync(file); }).then(function (zip) {
      var wanted = Object.keys(zip.files).filter(function (n) { return /(^|\/)(ratings|watched|diary)\.csv$/i.test(n); });
      return Promise.all(wanted.map(function (n) { return zip.files[n].async('string').then(function (t) { return { name: n, text: t }; }); }));
    });
  }
  function importLetterboxd(file) {
    readExport(file).then(function (files) {
      var index = {};
      catalogue.forEach(function (t) { var k = norm(t.title); (index[k] = index[k] || []).push(t); });
      function find(name, year) {
        var list = index[norm(name)] || [], y = parseInt(year, 10);
        return list.filter(function (t) { return !y || !t.year || Math.abs(t.year - y) <= 1; })[0];
      }
      var seen = {}, loved = [], disliked = [], total = 0;
      files.forEach(function (f) {
        parseCsv(f.text).forEach(function (r) {
          var name = r.name || r.title, t = name && find(name, r.year);
          total++;
          if (!t) return;
          seen[t.id] = true;
          var rating = parseFloat(r.rating);
          if (rating >= 4 && !has(loved, t.id)) loved.push(t.id);
          if (rating && rating <= 2 && !has(disliked, t.id)) disliked.push(t.id);
        });
      });
      if (!total) { toast('No films found in that file. Try ratings.csv from the export.'); return; }
      var ids = Object.keys(seen);
      var addL = loved.filter(function (x) { return !has(S.loved, x) && !has(S.disliked, x); });
      var addD = disliked.filter(function (x) { return !has(S.loved, x) && !has(S.disliked, x); });
      S.loved = S.loved.concat(addL); S.disliked = S.disliked.concat(addD); S.lbSeen = ids;
      S.lbImport = { at: Date.now(), loved: addL, disliked: addD,
        text: ids.length + ' of your Letterboxd films are in our catalogue: ' + addL.length + ' loved, ' + addD.length + ' couldn\'t stand. We won\'t suggest ones you have seen.' };
      save(); render(); toast('Letterboxd imported');
    }).catch(function (err) {
      toast(err && err.message === 'zip reader' ? 'Could not open the ZIP here. Unzip it and choose ratings.csv.' : 'Could not read that file');
    });
  }
  document.addEventListener('submit', function (e) {
    if (!e.target || e.target.id !== 'join-form') return;
    e.preventDefault();
    var email = document.getElementById('join-email'), ok = document.getElementById('join-ok');
    var msg = document.getElementById('join-msg'), go = document.getElementById('join-go');
    var value = (email.value || '').trim();
    if (!SIGNUP.action) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) { msg.textContent = 'Please check your email address.'; email.focus(); return; }
    if (!ok.checked) { msg.textContent = 'Please tick the box so we can email you.'; ok.focus(); return; }
    go.disabled = true; go.textContent = 'Joining…'; msg.textContent = '';
    if (document.getElementById('join-hp').value) { S.joined = true; save(); render(); return; } // a bot filled the hidden field
    var body = new URLSearchParams();
    body.append(SIGNUP.emailField, value);
    // Google does not let other sites read the script's reply, so this is sent as a simple form post.
    fetch(SIGNUP.action, { method: 'POST', mode: 'no-cors', body: body }).then(function () {
      S.joined = true; save(); render(); toast('You\'re on the list');
    }).catch(function () {
      go.disabled = false; go.textContent = 'Join the list';
      msg.textContent = 'That did not work. Please try again in a moment.';
    });
  });
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'lb-file' && e.target.files && e.target.files[0]) importLetterboxd(e.target.files[0]);
  });
  window.addEventListener('hashchange', route);

  // ---------- boot ----------
  fetch('data/catalogue.json')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      catalogue = Array.isArray(d) ? d : (d.titles || []);
      catalogue.forEach(function (t) { byId[t.id] = t; });
      S.queue = S.queue.filter(function (q) { return byId[q.id]; });
      route();
    })
    .catch(function (err) {
      document.getElementById('main').innerHTML = '<div class="empty">Could not load the catalogue (' + esc(err.message) + ').<br>If you opened this file directly, serve the folder over http instead, for example with <code>python3 -m http.server</code>.</div>';
    });
})();
