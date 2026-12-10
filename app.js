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
  // Accounts: a free Supabase project keeps each person's space so it follows them between devices.
  // Paste the Project URL and the publishable (anon) key from the Supabase dashboard. Both are meant to be
  // public; the row level security in tools/supabase/setup.sql is what keeps each person's space private.
  // Leave url empty to show "Sign in is coming soon".
  // code: true once the sign-in email template includes {{ .Token }} (Supabase only allows editing
  // templates after custom SMTP is set up). Until then the email has a link only.
  var CLOUD = { url: 'https://tbycafuwodecpdzzuosv.supabase.co', key: 'sb_publishable_B03CvMHJGtpRHRu2lOQQTQ_1T9Q7y-Z', code: true };
  var SUPABASE_JS = 'vendor/supabase-js-2.120.0.js';

  // Good moods first, so the list doesn't open on a downer
  var FEEL_NOW = ['Adventurous', 'Happy', 'Blissful', 'Relaxed', 'Playful', 'Energised',
    'Burnt out', 'Brain fried', 'Stressed', 'Anxious', 'Restless', 'Uninspired', 'Bored', 'Cranky',
    'Lonely', 'Nostalgic', 'Overwhelmed', 'Heartbroken', 'In my feelings', 'Hungover'];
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
  // Pick 'n' Mix squares (stored as S.bingo for older saves). Each one can be matched from the catalogue, so choosing it can always find a title.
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
    { l: 'Laugh out loud', fn: function (t) { return has(t.wants, 'Laughing'); } },
    { l: 'Bring tissues', fn: function (t) { return has(t.wants, 'Moved to tears'); } },
    { l: 'Sleep with the lights on', fn: function (t) { return has(t.wants, 'Sleep with the lights on') || gHas(t, /horror/); } },
    { l: 'Believe in magic', fn: function (t) { return has(t.wants, 'Believe in magic'); } },
    { l: 'Get your mind blown', fn: function (t) { return has(t.wants, 'Mind-blown'); } }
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
    { l: 'Sad endings', f: 'sad ending' }, { l: 'Death', f: 'death' }, { l: 'Sex', f: 'sex' },
    { l: 'Animal harm', f: 'animal harm' }, { l: 'Subtitles', sub: true }
  ];
  var JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

  var ICON = {
    moon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#e6e0ae" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
    spade: function (size, fill) {
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + (fill || 'currentColor') + '" aria-hidden="true"><path d="M12 2C9 6.2 3 9.6 3 14a4.5 4.5 0 0 0 7.7 3.2c-.3 1.9-1.3 3.4-2.7 4.8h8c-1.4-1.4-2.4-2.9-2.7-4.8A4.5 4.5 0 0 0 21 14c0-4.4-6-7.8-9-12z"/></svg>';
    },
    bookmark: function (filled) {
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (filled ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
    },
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#85ced1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    chev: '<svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#b9d5e3" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    match: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#85ced1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 auto;margin-top:1px"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>'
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
      bingo: newCard(),   // {labels, at}
      watched: [],        // {id, at, mood, result: 'yes'|'bit'|'no', now, source}
      cloudUser: null,    // id of the account this device's space belongs to, when signed in
      dirty: false,       // changed since the last save to the account
      changedAt: 0
    };
  }
  function newCard() {
    var labels = shuffle(BINGO_POOL.slice()).slice(0, 9);
    return { labels: labels, at: Date.now() };
  }
  var S = load();
  var cloud = { client: null, user: null, status: 'off', sent: null, error: '', savedAt: 0, saving: false };

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return upgrade(JSON.parse(raw));
    } catch (e) { /* storage may be unavailable, run in memory */ }
    return defaults();
  }
  // Fill in anything missing and carry older saves forward. Used for this device and for spaces from the account.
  function upgrade(d) {
    {
      {
        var base = defaults();
        for (var k in base) if (!(k in d)) d[k] = base[k];
        var ren = function (m) { return m === 'Comforted' || m === 'Cozy and warm' ? 'Cosy and warm' : m; };
        if (d.now) d.now = d.now.map(function (n) { return n === 'Tired' ? 'Burnt out' : n; }).filter(function (n) { return FEEL_NOW.indexOf(n) !== -1; });
        if (d.want) d.want = d.want.map(ren);
        (d.queue || []).forEach(function (q) { q.mood = ren(q.mood); });
        (d.watched || []).forEach(function (w) { w.mood = ren(w.mood); });
        (d.picks || []).forEach(function (p) { if (p.want) p.want = p.want.map(ren); });
        // Older versions stamped squares and kept past cards. Now a card is just squares to choose from.
        if (!d.bingo || !d.bingo.labels || d.bingo.labels.some(function (l) { return !SQ[l]; })) d.bingo = newCard();
        delete d.bingo.marked; delete d.bingo.by; delete d.bingo.end; delete d.bingoHistory;
        if (d.attention) { d.span = { 'Background': 1, 'Some focus': 3, 'Full focus': 5 }[d.attention] || 3; delete d.attention; }
        return d;
      }
    }
  }
  function saveLocal() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
  }
  function save() {
    S.changedAt = Date.now();
    if (cloud.user) { S.dirty = true; schedulePush(); }
    saveLocal();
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
  function markWatched(id, result) {
    var q = S.queue.filter(function (x) { return x.id === id; })[0], t = byId[id];
    if (!q || !t) return;
    var w = { id: id, at: Date.now(), mood: q.mood, result: result, now: q.now || [], source: q.source || 'ticket' };
    S.watched.unshift(w);
    S.watched = S.watched.slice(0, 200);
    S.queue = S.queue.filter(function (x) { return x.id !== id; });
    if (ui.bpick && ui.bpick.id === id) { ui.bpick = null; ui.bshown = []; }
    ui.rate = null; ui.open = null;
    save(); render();
    toast(result === 'no' ? 'Noted. We won\'t suggest it again' : 'Glad it helped. Saved to your picks');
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
        case 'Blissful':
          if (has(t.wants, 'Uplifted') || has(t.wants, 'Romantic') || has(t.wants, 'Believe in magic') || has(t.vibes, 'Dreamy') || has(t.vibes, 'Feel good')) sc += 2;
          if (scary) sc -= 2;
          break;
        case 'Relaxed':
          if (has(t.wants, 'Calm') || has(t.wants, 'Cosy and warm') || has(t.vibes, 'Cosy')) sc += 2;
          if (att >= 4) sc -= 1;
          if (scary) sc -= 1;
          break;
        case 'Playful':
          if (has(t.wants, 'Laughing') || has(t.vibes, 'Funny')) sc += 2;
          if (has(t.vibes, 'Weird') || has(t.vibes, 'Wild')) sc += 1;
          break;
        case 'Energised':
          if (has(t.vibes, 'Epic') || has(t.vibes, 'Wild') || has(t.wants, 'Thrilled') || has(t.wants, 'Main character energy')) sc += 2;
          if (has(t.vibes, 'Slow burn')) sc -= 1.5;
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
        '<button type="button" class="btn btn-yellow" data-act="print">See tonight\'s choice</button>' +
        '<a class="btn btn-red" href="#roulette">' + ICON.spade(20) + 'Play the roulette</a>' +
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
    return '<div class="more"><div class="more-head"><p class="h2" style="font-size:19px">Fine-tune <span class="sub">(optional)</span></p>' +
        (optionsCount() ? '<button type="button" class="linkbtn" data-act="clearopts">Clear</button>' : '') + '</div>' +
      '<div class="more-body">' +
      '<div class="group"><label class="label" for="span">My attention span</label>' +
        '<input type="range" id="span" class="slider" min="1" max="5" step="1" value="' + S.span + '" aria-describedby="span-out" aria-valuetext="' + esc(SPAN[S.span]) + '">' +
        '<div class="slider-ends" aria-hidden="true"><span>Background</span><span>Total immersion</span></div>' +
        '<output id="span-out" for="span" class="span-out">' + esc(SPAN[S.span]) + '</output></div>' +
      '<div class="group" role="group" aria-labelledby="l-de"><p class="label" id="l-de">Which decade?</p><div class="chips">' + multi(DECADES.map(function (d) { return d.l; }), 'decades') + '</div></div>' +
      '<div class="group" role="group" aria-labelledby="l-av"><p class="label" id="l-av">Please avoid</p><div class="chips">' + multi(AVOID.map(function (a) { return a.l; }), 'avoid') + '</div></div>' +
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
      '<p class="note">Queue it, then tap Watched it in your Queue afterwards. We stop suggesting what you have seen.</p>' +
    '</section>';
  }

  function viewRoulette() {
    var n = VIBES.length, seg = 360 / n;
    var stops = VIBES.map(function (v, i) {
      var c = i === n - 1 ? '#2a6b78' : (i % 2 ? '#1d4466' : '#143150');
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
      body = '<div class="empty">Nothing queued yet.<br>See tonight\'s choice or play the roulette, then tap <b>Queue it</b> to save a title for later.<br><br><a class="btn btn-yellow" href="#tonight">Go to Tonight</a></div>';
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

  // Pick 'n' Mix: the title that fits the most chosen squares, then your Tonight mood and taste.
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
    ui.bpick = { id: t.id, sel: sel, fits: best.fits, matched: best.matched };
    S.picks.unshift({ id: t.id, at: Date.now(), now: S.now.slice(), want: S.want.slice(), source: 'bingo' });
    S.picks = S.picks.slice(0, 40);
    save();
  }
  function bingoPickHtml() {
    var p = ui.bpick, card = S.bingo;
    if (!p) return '';
    var name = function (i) { return lc(card.labels[i]); };
    if (p.none) return '<div class="empty bpick">Nothing in the catalogue fits ' + (p.sel.length > 1 ? 'any of those squares' : 'that square') + ' with your avoid list. Try another square.</div>';
    var t = byId[p.id];
    if (!t) return '';
    var q = inQueue(t.id);
    var fitText = (p.fits.length === p.sel.length ? 'Fits ' : 'Fits ' + p.fits.length + ' of ' + p.sel.length + ': ') + listText(p.fits.map(name)) + '.';
    var mood = (p.matched && p.matched[0]) || t.wants[0];
    return '<article class="ticket bpick" aria-live="polite">' +
      '<div class="body">' +
        '<div class="tagrow"><span class="tag ' + (t.kind === 'series' ? 'series' : '') + '">' + (t.kind === 'series' ? 'SERIES' : 'FILM') + '</span>' +
          '<span class="meta">' + esc(t.vibes.join(' · ')) + '</span></div>' +
        '<h2>' + esc(t.title) + '</h2>' +
        '<div class="meta">' + esc(metaLine(t)) + '</div>' +
        '<div class="match">' + ICON.match + '<span>' + esc(fitText) + '</span></div>' +
        '<p class="why">' + esc(t.why) + '</p>' +
        (t.flags && t.flags.length ? '<div class="heads-up">Heads up: ' + esc(listText(t.flags)) + '.</div>' : '') +
        linksHtml(t) +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
          '<button type="button" class="qbtn solid" data-act="bqueue" data-id="' + esc(t.id) + '" data-mood="' + esc(mood) + '" aria-pressed="' + q + '">' + ICON.bookmark(q) + (q ? 'Queued' : 'Queue it') + '</button>' +
          '<button type="button" class="qbtn" data-act="banother">Another one</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function cardGrid(card) {
    return '<div class="bingo" role="group" aria-label="Pick \'n\' Mix squares">' + card.labels.map(function (lab, i) {
      return '<button type="button" class="sq" data-act="sq" data-i="' + i + '" aria-pressed="' + has(ui.bsel, i) + '">' + esc(lab) + '</button>';
    }).join('') + '</div>';
  }

  function viewQuests() {
    var c = S.bingo;
    var picks = S.picks.filter(function (p) { return byId[p.id]; }).slice(0, 6);
    return '<section class="screen">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
        '<h1 class="h1">Pick \'n\' Mix</h1>' +
        '<button type="button" class="btn" style="min-height:40px" data-act="reshuffle">Reshuffle</button>' +
      '</div>' +
      '<p class="sub" style="margin:0">Pick up to three and see your film or TV series recommendation.</p>' +
      cardGrid(c) +
      '<button type="button" class="btn btn-yellow" data-act="bfind"' + (ui.bsel.length ? '' : ' disabled') + '>' +
        'Pick my film</button>' +
      ((S.now.length || S.want.length) ? '<p class="note">Your Tonight mood shapes the pick: ' + esc(lc(moodLine())) + '. <a href="#tonight">Change</a></p>'
        : '<p class="note">Tip: set your mood on <a href="#tonight">Tonight</a> and Pick \'n\' Mix will use it too.</p>') +
      bingoPickHtml() +
      '<h2 class="h2" style="margin-top:6px">Your past picks</h2>' +
      (picks.length ? picks.map(function (p) {
        var t = byId[p.id];
        var how = (p.now && p.now.length ? p.now[0] : '') + (p.want && p.want.length ? (p.now && p.now.length ? ' to ' : 'For ') + lc(p.want[0]) : '');
        var w = S.watched.filter(function (x) { return x.id === p.id; })[0];
        var pill = w ? (w.result === 'no' ? 'Watched' : 'Mood lifted') : (inQueue(p.id) ? 'Queued' : (p.source === 'roulette' ? 'Wildcard' : (p.source === 'bingo' ? 'Pick \'n\' Mix' : 'Ticket')));
        return '<div class="pick"><div style="min-width:0"><div class="t">' + esc(t.title) + '</div><div class="m">' +
          esc((t.kind === 'series' ? 'Series' : 'Film') + ' · ' + ago(p.at) + (how ? ' · ' + how : '')) + '</div></div><span class="pill">' + pill + '</span></div>';
      }).join('') : '<div class="empty">Your tickets and wildcards will show up here.</div>') +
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
        '<p class="sub" style="margin:0"><b>What stays on your device.</b> If you don\'t sign in, your moods, picks, queue and taste are saved in this browser only. We never see them.</p>' +
        '<p class="sub" style="margin:0"><b>If you sign in.</b> We keep your email and your Moody Movie space (moods, picks, queue and taste) with Supabase, the service that runs our accounts, so it follows you between devices. Only you can read it. Signing out removes it from that device. To delete your account and space, write to <a href="mailto:hello@enikotarkany.com">hello@enikotarkany.com</a>.</p>' +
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
      spaceCard() +
      (S.joined
        ? '<div class="card"><h2 class="h2" style="font-size:19px">You\'re on the beta list</h2><p class="sub" style="margin:0">Thanks for joining. We\'ll email you when there\'s something new.</p></div>'
        : '<a class="wild" href="#join"><div class="spade-dot">' + ICON.spade(26) + '</div><div style="flex:1"><div class="h2">Join the beta list</div><div class="sub">Be first to hear about new features. Just your email.</div></div>' + ICON.next + '</a>') +
      '<div class="card">' +
        '<h2 class="h2">Your taste</h2>' +
        '<p class="sub" style="margin:0">Optional, and remembered, so you only do it once. Moody Movie also learns from your Watched it answers in the Queue.</p>' +
        tasteBox('loved', 'Films and series I loved') +
        tasteBox('disliked', 'Films and series I couldn\'t stand') +
        '<div class="group"><p class="label">Import from Letterboxd</p>' +
          '<p class="note">Already rate films on Letterboxd? Export your data from your Letterboxd account settings, then choose the ZIP file here (or the ratings.csv inside it) to fill in both lists in one go. It is read on this device only and never uploaded.</p>' +
          '<label class="btn" for="lb-file" style="align-self:flex-start">Choose Letterboxd export</label>' +
          '<input id="lb-file" class="sr-only" type="file" accept=".zip,.csv,text/csv,application/zip">' +
          (lb ? '<p class="note" style="color:#dcecf3">' + esc(lb.text) + ' <button type="button" class="linkbtn" data-act="lbclear">Undo import</button></p>' : '') +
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
        '<p class="sub" style="margin:0">Moody Movie matches ' + catalogue.length + ' hand-tagged films and series to your mood. Your picks, queue and taste are saved in this browser, and in your account if you sign in.</p>' +
        '<p class="foot">Film and series facts from <a href="https://www.wikidata.org" rel="noopener">Wikidata</a> (CC0). Synopses from <a href="https://en.wikipedia.org" rel="noopener">Wikipedia</a> (CC BY-SA 4.0), linked per title. Mood tags and notes by Moody Movie. Rotten Tomatoes and other sites are linked for reference only and are not affiliated.</p>' +
        (cloud.user ? '' : '<button type="button" class="linkbtn" style="align-self:flex-start" data-act="reset">Clear my data on this device</button>') +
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
    bingo: { tab: 'quests', view: function () { return viewQuests(); } },
    'bingo-last': { tab: 'quests', view: function () { return viewQuests(); } },
    you: { tab: 'you', view: viewYou },
    join: { tab: 'you', view: viewJoin },
    privacy: { tab: 'you', view: viewPrivacy },
    plus: { tab: 'you', view: viewYou }   // old links to the +1 tab still work
  };
  var TITLES = { tonight: 'Tonight', tickets: "Tonight's tickets", roulette: 'Wildcard roulette', queue: 'Queue', quests: "Pick 'n' Mix", bingo: "Pick 'n' Mix", 'bingo-last': "Pick 'n' Mix", you: 'You', plus: 'You', join: 'Join the beta list', privacy: 'Privacy' };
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
    if (!current) return;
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
        queueToggle(el.getAttribute('data-id'), el.getAttribute('data-mood'), 'bingo');
        render(); break;
      }
      case 'reshuffle':
        S.bingo = newCard(); ui.bsel = []; ui.bpick = null; ui.bshown = [];
        save(); render(); break;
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
      case 'signout': signOut(); break;
      case 'spaceback': cloud.sent = null; render(); break;
      case 'hidenudge': S.joinNudgeHidden = true; save(); render(); break;
      case 'reset':
        // two taps instead of a confirm() dialog, which some embedded browsers block
        if (el.getAttribute('data-armed') !== '1') {
          el.setAttribute('data-armed', '1');
          el.textContent = 'Tap again to clear your queue and picks';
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
  function loadScript(src, ready, name) {
    return new Promise(function (ok, fail) {
      if (ready()) return ok();
      var sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = function () { fail(new Error(name)); };
      document.head.appendChild(sc);
    });
  }
  function readExport(file) {
    if (/\.csv$/i.test(file.name)) return file.text().then(function (t) { return [{ name: file.name, text: t }]; });
    return loadScript(JSZIP_URL, function () { return !!window.JSZip; }, 'zip reader').then(function () { return window.JSZip.loadAsync(file); }).then(function (zip) {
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
    if (e.target && e.target.id === 'space-form') {
      e.preventDefault();
      var em = (document.getElementById('space-email').value || '').trim(), jn = document.getElementById('space-join');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { document.getElementById('space-msg').textContent = 'Please check your email address.'; return; }
      sendLink(em, !!(jn && jn.checked));
      return;
    }
    if (e.target && e.target.id === 'code-form') {
      e.preventDefault();
      var code = (document.getElementById('code').value || '').replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(code)) { document.getElementById('code-msg').textContent = 'The code is the number in the email.'; return; }
      verifyCode(code);
      return;
    }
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

  // ---------- accounts (Supabase) ----------
  // Signed out, everything stays in this browser as before. Signed in, the whole space is also kept in the
  // account (one row per person in the spaces table) and copied to any device that signs in.
  function hasStoredSession() {
    try {
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) return true; }
    } catch (e) { /* ignore */ }
    return false;
  }
  function cloudClient() {
    if (cloud.client) return Promise.resolve(cloud.client);
    return loadScript(SUPABASE_JS, function () { return !!window.supabase; }, 'account library').then(function () {
      cloud.client = window.supabase.createClient(CLOUD.url, CLOUD.key, {
        // The app uses the address hash for its screens, so sign-in links are read by hand in cloudStart().
        auth: { flowType: 'implicit', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true }
      });
      cloud.client.auth.onAuthStateChange(function (event, session) {
        // Supabase asks for this callback to stay quick, so the real work runs a moment later.
        setTimeout(function () { onSession(session); }, 0);
      });
      return cloud.client;
    });
  }
  // Runs once at start. Only loads the account library when someone is (or is becoming) signed in.
  function cloudStart() {
    if (!CLOUD.url) return;
    var h = location.hash, params = null;
    if (/(^|[#&])(access_token|error_description)=/.test(h)) {
      params = new URLSearchParams(h.replace(/^#/, ''));
      history.replaceState(null, '', location.pathname + location.search + '#you');
    }
    if (!params && !hasStoredSession()) { cloud.status = 'out'; return; }
    cloud.status = 'loading';
    cloudClient().then(function (c) {
      if (params && params.get('error_description')) {
        cloud.status = 'out'; cloud.error = /expired|invalid/i.test(params.get('error_description'))
          ? 'That sign-in link has expired or was already used. Send a new one below.' : params.get('error_description');
        if (current === 'you') render();
        return;
      }
      if (params && params.get('access_token')) {
        return c.auth.setSession({ access_token: params.get('access_token'), refresh_token: params.get('refresh_token') }).then(function (r) {
          if (r.error) throw r.error;
        });
      }
      return c.auth.getSession().then(function (r) { onSession(r.data && r.data.session); });
    }).catch(function (err) {
      cloud.status = 'out'; cloud.error = 'Could not sign you in (' + (err && err.message || 'unknown error') + ').';
      if (current === 'you') render();
    });
  }
  function onSession(session) {
    var user = session && session.user;
    if (!user) {
      if (cloud.user) { cloud.user = null; cloud.status = 'out'; render(); }
      else if (cloud.status === 'loading') { cloud.status = 'out'; if (current === 'you') render(); }
      return;
    }
    if (cloud.user && cloud.user.id === user.id) return;
    cloud.user = user; cloud.status = 'syncing'; cloud.sent = null; cloud.error = '';
    if (current === 'you') render();
    pull();
  }
  function pull() {
    var uid = cloud.user.id;
    cloud.client.from('spaces').select('data, updated_at').eq('user_id', uid).maybeSingle().then(function (r) {
      if (r.error) throw r.error;
      var remote = r.data && r.data.data, push = false;
      if (S.cloudUser && S.cloudUser !== uid) {
        // This device held someone else's space: never mix two accounts.
        S = remote ? upgrade(copyOf(remote)) : defaults();
        push = !remote;
      } else if (!S.cloudUser) {
        // First sign-in on this device: what was done here as a guest joins the account.
        S = remote ? merge(upgrade(copyOf(remote)), S) : S;
        push = true;
      } else if (S.dirty || !remote) {
        push = true;          // changes made here since the last save win
      } else {
        S = upgrade(copyOf(remote));
      }
      S.cloudUser = uid; S.dirty = push;
      saveLocal();
      cloud.status = 'in'; cloud.savedAt = push ? 0 : Date.now();
      if (push) pushNow(); else render();
      if (current !== 'you') toast('Signed in');
    }).catch(function (err) {
      cloud.status = 'in'; cloud.error = 'Signed in, but your space could not be loaded (' + (err.message || 'error') + '). Changes are kept on this device.';
      S.cloudUser = uid; saveLocal(); render();
    });
  }
  function copyOf(x) { return JSON.parse(JSON.stringify(x)); }
  // Combine the account's space with this device's guest space: lists are joined, settings come from the newer one.
  function merge(remote, local) {
    var out = local.changedAt > (remote.changedAt || 0) ? copyOf(local) : copyOf(remote);
    var join = function (a, b, key, cap) {
      var seen = {}, list = [];
      a.concat(b).sort(function (x, y) { return (y.at || 0) - (x.at || 0); }).forEach(function (x) {
        var k = key(x); if (!seen[k]) { seen[k] = true; list.push(x); }
      });
      return cap ? list.slice(0, cap) : list;
    };
    out.queue = join(remote.queue, local.queue, function (x) { return x.id; });
    out.watched = join(remote.watched, local.watched, function (x) { return x.id + '@' + x.at; }, 200);
    out.picks = join(remote.picks, local.picks, function (x) { return x.id + '@' + x.at; }, 40);
    ['loved', 'disliked', 'lbSeen'].forEach(function (k) {
      out[k] = remote[k].concat(local[k].filter(function (id) { return !has(remote[k], id); }));
    });
    out.joined = remote.joined || local.joined;
    out.joinNudgeHidden = remote.joinNudgeHidden || local.joinNudgeHidden;
    return out;
  }
  var pushTimer = null;
  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, 1500);
  }
  function pushNow() {
    clearTimeout(pushTimer);
    if (!cloud.user || !cloud.client) return Promise.resolve();
    var data = copyOf(S); data.dirty = false;
    cloud.saving = true;
    return cloud.client.from('spaces').upsert({ user_id: cloud.user.id, data: data, updated_at: new Date().toISOString() }).then(function (r) {
      cloud.saving = false;
      if (r.error) throw r.error;
      S.dirty = false; saveLocal();
      cloud.savedAt = Date.now(); cloud.error = '';
      if (current === 'you') render();
    }).catch(function (err) {
      cloud.saving = false;
      cloud.error = 'Not saved to your account yet (' + (err.message || 'offline') + '). We will try again.';
      if (current === 'you') render();
      schedulePushLater();
    });
  }
  function schedulePushLater() { clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 30000); }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && cloud.user && S.dirty) pushNow();
  });
  function sendLink(email, alsoJoin) {
    var msg = document.getElementById('space-msg'), btn = document.getElementById('space-go');
    btn.disabled = true; btn.textContent = 'Sending…'; msg.textContent = '';
    cloudClient().then(function (c) {
      return c.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    }).then(function (r) {
      if (r.error) throw r.error;
      if (alsoJoin && SIGNUP.action && !S.joined) {
        var body = new URLSearchParams(); body.append(SIGNUP.emailField, email);
        fetch(SIGNUP.action, { method: 'POST', mode: 'no-cors', body: body }).then(function () { S.joined = true; save(); }).catch(function () { /* the sign-in still worked */ });
      }
      cloud.sent = email; cloud.error = '';
      render();
    }).catch(function (err) {
      btn.disabled = false; btn.textContent = 'Email me a sign-in link';
      msg.textContent = /rate|security purposes|too many/i.test(err && err.message || '')
        ? 'Too many sign-in emails just now. Please wait a few minutes and try again.'
        : 'That did not work (' + (err && err.message || 'error') + '). Please try again.';
    });
  }
  function verifyCode(code) {
    var msg = document.getElementById('code-msg'), btn = document.getElementById('code-go');
    btn.disabled = true; btn.textContent = 'Checking…'; msg.textContent = '';
    cloudClient().then(function (c) {
      return c.auth.verifyOtp({ email: cloud.sent, token: code, type: 'email' });
    }).then(function (r) {
      if (r.error) throw r.error;
      onSession(r.data && r.data.session);
    }).catch(function () {
      btn.disabled = false; btn.textContent = 'Sign in';
      msg.textContent = 'That code did not work. Check it, or send a new link.';
    });
  }
  function signOut() {
    var done = function () {
      return cloud.client.auth.signOut().catch(function () { /* already signed out */ }).then(function () {
        cloud.user = null; cloud.status = 'out'; cloud.savedAt = 0; cloud.error = '';
        // Shared phones and laptops: the space leaves this device but stays safe in the account.
        S = defaults(); saveLocal(); render(); toast('Signed out. Your space is saved to your account.');
      });
    };
    if (S.dirty) {
      pushNow().then(function () {
        if (S.dirty) { cloud.error = 'Your latest changes are not saved to your account yet. Connect to the internet, then sign out again.'; render(); return; }
        return done();
      });
    } else done();
  }
  function savedText() {
    if (cloud.saving || cloud.status === 'syncing') return 'Saving…';
    if (!cloud.savedAt) return S.dirty ? 'Waiting to save' : '';
    var s = Math.round((Date.now() - cloud.savedAt) / 1000);
    return 'Saved ' + (s < 60 ? 'just now' : ago(cloud.savedAt));
  }
  function spaceCard() {
    var head = '<h2 class="h2">Make it your space</h2>';
    if (!CLOUD.url) {
      return '<div class="card">' + head + '<p class="sub" style="margin:0">Sign in is coming soon, so your queue, picks and taste can follow you between devices. For now they are saved in this browser.</p></div>';
    }
    if (cloud.user) {
      return '<div class="card"><h2 class="h2">Your space</h2>' +
        '<p class="sub" style="margin:0">Signed in as <b>' + esc(cloud.user.email || 'you') + '</b>. Your queue, picks and taste are saved to your account, so they are here on any device you sign in on.</p>' +
        (cloud.error ? '<p class="note" role="status" style="color:#ffb3b0">' + esc(cloud.error) + '</p>' : '<p class="note" role="status">' + esc(savedText()) + '</p>') +
        '<button type="button" class="btn" style="align-self:flex-start" data-act="signout">Sign out</button></div>';
    }
    if (cloud.status === 'loading' || cloud.status === 'syncing') {
      return '<div class="card">' + head + '<p class="sub" style="margin:0" role="status">Signing you in…</p></div>';
    }
    if (cloud.sent) {
      if (!CLOUD.code) {
        return '<div class="card">' +
          '<h2 class="h2">Check your inbox</h2>' +
          '<p class="sub" style="margin:0">We sent a sign-in link to <b>' + esc(cloud.sent) + '</b>. Tap <b>Sign in</b> in that email. It can take a minute to arrive, so check your spam folder too.</p>' +
          '<p class="note">Best opened on this device. If your email app opens it in another browser, you\'ll be signed in there instead.</p>' +
          '<button type="button" class="linkbtn" style="align-self:flex-start" data-act="spaceback">Use a different email</button>' +
        '</div>';
      }
      return '<form class="card" id="code-form" novalidate>' +
        '<h2 class="h2">Check your inbox</h2>' +
        '<p class="sub" style="margin:0">We sent a sign-in link to <b>' + esc(cloud.sent) + '</b>. Open it on this device. If your email app opens it somewhere else, type the code from the email here instead.</p>' +
        '<label class="label" for="code">Code from the email</label>' +
        '<input class="search" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456">' +
        '<button type="submit" class="btn btn-yellow" id="code-go">Sign in</button>' +
        '<p class="note" id="code-msg" role="status"></p>' +
        '<button type="button" class="linkbtn" style="align-self:flex-start" data-act="spaceback">Use a different email</button>' +
      '</form>';
    }
    return '<form class="card" id="space-form" novalidate>' + head +
      '<p class="sub" style="margin:0">Sign in to keep your queue, picks and taste on every device. No password: we email you a sign-in link.</p>' +
      (cloud.error ? '<p class="note" style="color:#ffb3b0">' + esc(cloud.error) + '</p>' : '') +
      '<label class="label" for="space-email">Email</label>' +
      '<input class="search" id="space-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@example.com">' +
      (S.joined ? '' : '<label class="consent"><input type="checkbox" id="space-join"> <span>Also email me about Moody Movie. I can unsubscribe at any time.</span></label>') +
      '<button type="submit" class="btn btn-yellow" id="space-go">Email me a sign-in link</button>' +
      '<p class="note" id="space-msg" role="status"></p>' +
      '<p class="note">Your email is used to sign you in. <a href="#privacy">Privacy</a></p>' +
    '</form>';
  }

  // ---------- boot ----------
  fetch('data/catalogue.json')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      catalogue = Array.isArray(d) ? d : (d.titles || []);
      catalogue.forEach(function (t) { byId[t.id] = t; });
      S.queue = S.queue.filter(function (q) { return byId[q.id]; });
      cloudStart();
      route();
    })
    .catch(function (err) {
      document.getElementById('main').innerHTML = '<div class="empty">Could not load the catalogue (' + esc(err.message) + ').<br>If you opened this file directly, serve the folder over http instead, for example with <code>python3 -m http.server</code>.</div>';
    });
})();
