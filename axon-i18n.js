(function () {
  'use strict';
  if (window.AXON_I18N && window.AXON_I18N.version === 2) return;

  var LANGS = [
    {code:'fr', name:'Français', dir:'ltr'},
    {code:'en', name:'English', dir:'ltr'},
    {code:'ar', name:'العربية', dir:'rtl'},
    {code:'es', name:'Español', dir:'ltr'},
    {code:'pt', name:'Português', dir:'ltr'},
    {code:'sw', name:'Kiswahili', dir:'ltr'},
    {code:'zh', name:'中文', dir:'ltr'},
    {code:'hi', name:'हिन्दी — Hindi', dir:'ltr'},
    {code:'bn', name:'বাংলা — Bengali', dir:'ltr'},
    {code:'id', name:'Bahasa Indonesia', dir:'ltr'},
    {code:'ur', name:'اردو — Ourdou', dir:'rtl'},
    {code:'ru', name:'Русский — Russe', dir:'ltr'},
    {code:'de', name:'Deutsch — Allemand', dir:'ltr'},
    {code:'ja', name:'日本語 — Japonais', dir:'ltr'},
    {code:'pcm', name:'Nigerian Pidgin — Naijá', dir:'ltr'},
    {code:'arz', name:'العربية المصرية — Arabe égyptien', dir:'rtl'},
    {code:'mr', name:'मराठी — Marathi', dir:'ltr'},
    {code:'vi', name:'Tiếng Việt', dir:'ltr'},
    {code:'te', name:'తెలుగు — Télougou', dir:'ltr'},
    {code:'ha', name:'Hausa — Haoussa', dir:'ltr'},
    {code:'tr', name:'Türkçe — Turc', dir:'ltr'},
    {code:'pnb', name:'پنجابی — Pendjabi occidental', dir:'rtl'},
    {code:'fil', name:'Filipino / Tagalog', dir:'ltr'},
    {code:'ta', name:'தமிழ் — Tamoul', dir:'ltr'},
    {code:'yue', name:'粵語 — Cantonais (Yue)', dir:'ltr'},
    {code:'wuu', name:'吴语 — Wu (shanghaïen)', dir:'ltr'},
    {code:'ln', name:'Lingala', dir:'ltr'},
    {code:'bm', name:'Bamanankan — Bambara', dir:'ltr'},
    {code:'wo', name:'Wolof', dir:'ltr'}
  ];
  var LANG_MAP = {};
  LANGS.forEach(function (l) { LANG_MAP[l.code] = l; });
  var STATIC = window.AXON_I18N_STATIC || {};
  var API_LANG = { wuu: 'zh-CN' };

  var CACHE_PREFIX = 'axon_i18n_v2_';
  var LANG_KEY = 'axon_lang';
  var IGNORE_SELECTOR = 'script,style,noscript,textarea,code,pre,.lb,.lang-bar,.no-translate,[translate="no"],#axon-i18n-status';
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var MAX_CHARS = 1200;
  var MAX_ITEMS = 40;
  var HAS_LETTER;
  try { HAS_LETTER = new RegExp('\\p{L}', 'u'); }
  catch (e) { HAS_LETTER = /[A-Za-zÀ-ÖØ-öø-ÿ]/; }

  var caches = {};
  var missing = {};
  var busy = false;
  var pendingLang = null;
  var currentLang = 'fr';
  var origTitle = '';
  var metaDesc = null;
  var origMetaDesc = '';
  var storageOk = true;
  try { localStorage.getItem('axon_probe'); } catch (e) { storageOk = false; }

  function trimParts(s) {
    var m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return { pre: m[1], text: m[2], post: m[3] };
  }

  function isTranslatable(raw) {
    var t = String(raw || '').replace(/\s+/g, ' ').trim();
    if (t.length < 2) return false;
    if (!HAS_LETTER.test(t)) return false;
    if (/^(https?:\/\/|mailto:|www\.|[\w.+-]+@[\w.-]+)/i.test(t)) return false;
    if (/^[\d\s€$£¥₹₽₦₵₺₴₱₫฿₩₪.,:;%+\-/–—()]+$/.test(t)) return false;
    return true;
  }

  function cacheFor(lang) {
    if (caches[lang]) return caches[lang];
    var obj = {};
    if (storageOk) {
      try { obj = JSON.parse(localStorage.getItem(CACHE_PREFIX + lang) || '{}') || {}; }
      catch (e) { obj = {}; }
    }
    caches[lang] = obj;
    return obj;
  }

  function saveCache(lang) {
    if (!storageOk) return;
    try { localStorage.setItem(CACHE_PREFIX + lang, JSON.stringify(cacheFor(lang))); }
    catch (e) {}
  }

  function getTranslated(text, lang) {
    var c = cacheFor(lang);
    if (Object.prototype.hasOwnProperty.call(c, text)) return c[text];
    var st = STATIC[lang];
    if (st && Object.prototype.hasOwnProperty.call(st, text)) return st[text];
    return null;
  }

  function collectTextNodes(root) {
    var out = [];
    if (!root) return out;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var p = node.parentElement;
        if (!p || p.closest(IGNORE_SELECTOR)) return NodeFilter.FILTER_REJECT;
        if (!isTranslatable(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) out.push(walker.currentNode);
    return out;
  }

  function applyTextNode(node, lang, allowRefresh, keys) {
    if (node.__axonSrc === undefined) {
      node.__axonSrc = node.nodeValue;
      node.__axonRendered = node.nodeValue;
    } else if (allowRefresh && node.nodeValue !== node.__axonRendered) {
      node.__axonSrc = node.nodeValue;
      node.__axonRendered = node.nodeValue;
    }
    var src = node.__axonSrc;
    var val = src;
    if (lang !== 'fr') {
      var parts = trimParts(src);
      var tr = getTranslated(parts.text, lang);
      if (tr === null) keys.add(parts.text);
      else val = parts.pre + tr + parts.post;
    }
    if (node.nodeValue !== val) node.nodeValue = val;
    node.__axonRendered = val;
  }

  function applyAttrs(root, lang, allowRefresh, keys) {
    if (!root || !root.querySelectorAll) return;
    var els = root.querySelectorAll('[placeholder],[title],[aria-label],[alt]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest(IGNORE_SELECTOR)) continue;
      if (!el.__axonAttrSrc) el.__axonAttrSrc = {};
      for (var j = 0; j < ATTRS.length; j++) {
        var attr = ATTRS[j];
        if (!el.hasAttribute(attr)) continue;
        var val0 = el.getAttribute(attr);
        if (!isTranslatable(val0)) continue;
        if (el.__axonAttrSrc[attr] === undefined) el.__axonAttrSrc[attr] = val0;
        else if (allowRefresh && val0 !== el.__axonAttrRendered?.[attr]) el.__axonAttrSrc[attr] = val0;
        var src = el.__axonAttrSrc[attr];
        var val = src;
        if (lang !== 'fr') {
          var tr = getTranslated(src, lang);
          if (tr === null) keys.add(src);
          else val = tr;
        }
        if (val0 !== val) el.setAttribute(attr, val);
        if (!el.__axonAttrRendered) el.__axonAttrRendered = {};
        el.__axonAttrRendered[attr] = val;
      }
    }
  }

  function translateString(src, lang, keys) {
    if (!isTranslatable(src)) return src;
    if (lang === 'fr') return src;
    var parts = trimParts(src);
    var tr = getTranslated(parts.text, lang);
    if (tr === null) { keys.add(parts.text); return src; }
    return parts.pre + tr + parts.post;
  }

  function applyAll(lang, allowRefresh) {
    var keys = new Set();
    var nodes = collectTextNodes(document.body);
    for (var i = 0; i < nodes.length; i++) applyTextNode(nodes[i], lang, allowRefresh, keys);
    applyAttrs(document.body, lang, allowRefresh, keys);
    if (origTitle) document.title = translateString(origTitle, lang, keys);
    if (metaDesc) metaDesc.setAttribute('content', translateString(origMetaDesc, lang, keys));
    if (lang !== 'fr' && keys.size) {
      if (!missing[lang]) missing[lang] = new Set();
      keys.forEach(function (k) { missing[lang].add(k); });
      schedule(lang);
    }
  }

  function makeChunks(list) {
    var chunks = [], cur = [], len = 0;
    for (var i = 0; i < list.length; i++) {
      var k = list[i];
      var cost = k.length + 14;
      if (cur.length && (cur.length >= MAX_ITEMS || len + cost > MAX_CHARS)) {
        chunks.push(cur); cur = []; len = 0;
      }
      cur.push(k); len += cost;
    }
    if (cur.length) chunks.push(cur);
    return chunks;
  }

  function storeParsed(full, items, lang) {
    full = full.replace(/[［【]/g, '[').replace(/[］】]/g, ']').replace(/[０-９]/g, function (d) { return String(d.charCodeAt(0) - 65296); });
    full = full.replace(/\[\s*\[?\s*(\d+)\s*\]?\s*\]/g, '[[$1]]');
    var matches = Array.from(full.matchAll(/\[\[(\d+)\]\]/g));
    var found = 0;
    var c = cacheFor(lang);
    for (var i = 0; i < matches.length; i++) {
      var idx = parseInt(matches[i][1], 10);
      if (idx < 0 || idx >= items.length) continue;
      var start = matches[i].index + matches[i][0].length;
      var end = i + 1 < matches.length ? matches[i + 1].index : full.length;
      var tr = full.slice(start, end).replace(/^\s+|\s+$/g, '');
      if (tr) { c[items[idx]] = tr; found++; }
    }
    if (found) saveCache(lang);
    return found === items.length;
  }

  function myMemoryLang(lang) {
    var map = {zh:'zh-CN', ar:'ar-SA', ur:'ur-PK', arz:'ar-EG', pnb:'pa-PK', fil:'tl-PH'};
    return map[lang] || lang;
  }

  async function translateChunk(items, lang) {
    try {
      var payload = items.map(function (s, i) { return '[[' + i + ']]\n' + s; }).join('\n');
      var url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=fr&tl=' +
        encodeURIComponent(API_LANG[lang] || lang) + '&dt=t&q=' + encodeURIComponent(payload);
      var res = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      var full = (data[0] || []).map(function (x) { return x[0] || ''; }).join('');
      return storeParsed(full, items, lang);
    } catch (e) {
      console.warn('AXON I18N: traduction par lot indisponible', lang, e);
      var ok = 0;
      for (var i = 0; i < items.length; i++) {
        if (items[i].length > 450) continue;
        try {
          var u = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(items[i]) +
            '&langpair=fr|' + encodeURIComponent(myMemoryLang(lang));
          var r = await fetch(u, { cache: 'no-store' });
          var d = await r.json();
          var tr = d && d.responseData && d.responseData.translatedText;
          if (tr && !/^MYMEMORY WARNING/i.test(tr)) { cacheFor(lang)[items[i]] = tr; ok++; }
        } catch (e2) { break; }
      }
      if (ok) saveCache(lang);
      return ok === items.length;
    }
  }

  async function translateMissing(lang) {
    var m = missing[lang];
    if (!m || !m.size) return;
    var list = Array.from(m).filter(function (k) { return getTranslated(k, lang) === null; });
    m.clear();
    if (!list.length) return;
    var chunks = makeChunks(list);
    var next = 0;
    async function worker() {
      while (next < chunks.length) {
        var chunk = chunks[next++];
        var ok = await translateChunk(chunk, lang);
        if (!ok) chunk.forEach(function (k) { m.add(k); });
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  function schedule(lang) {
    pendingLang = lang;
    if (busy) return;
    busy = true;
    (async function pump() {
      try {
        while (pendingLang) {
          var l = pendingLang; pendingLang = null;
          await translateMissing(l);
          if (currentLang === l) applyAll(l, true);
        }
      } catch (e) { console.warn('AXON I18N', e); }
      finally { busy = false; if (pendingLang) schedule(pendingLang); }
    })();
  }

  function setActiveButton(lang, btn) {
    document.querySelectorAll('.lb').forEach(function (b) { b.classList.remove('on'); });
    var target = btn || document.querySelector('.lb[data-lang="' + lang + '"]');
    if (target) target.classList.add('on');
  }

  function applyLanguage(lang, opts) {
    if (!LANG_MAP[lang]) lang = 'fr';
    opts = opts || {};
    currentLang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = LANG_MAP[lang].dir === 'rtl' ? 'rtl' : 'ltr';
    if (storageOk) { try { localStorage.setItem(LANG_KEY, lang); } catch (e) {} }
    setActiveButton(lang, opts.btn);
    applyAll(lang, opts.allowRefresh !== false);
  }

  function addButtons() {
    var bar = document.querySelector('.lang-bar');
    if (!bar) return;
    document.querySelectorAll('.lb').forEach(function (b) {
      var m = (b.getAttribute('onclick') || '').match(/'([^']+)'/);
      if (m && !b.dataset.lang) b.dataset.lang = m[1];
    });
    LANGS.slice(7).forEach(function (l) {
      if (bar.querySelector('.lb[data-lang="' + l.code + '"]')) return;
      var b = document.createElement('button');
      b.className = 'lb'; b.type = 'button';
      b.dataset.lang = l.code;
      b.textContent = l.code.toUpperCase();
      b.title = l.name;
      b.setAttribute('aria-label', l.name);
      b.addEventListener('click', function () { window.setLang(l.code, b); });
      bar.appendChild(b);
    });
  }

  function init() {
    addButtons();
    origTitle = document.title;
    metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) origMetaDesc = metaDesc.getAttribute('content') || '';
    currentLang = 'fr';
    applyAll('fr', true);

    if (typeof window.setLang === 'function') {
      var origSetLang = window.setLang;
      window.setLang = function (lang, btn) {
        try { origSetLang(lang, btn); } catch (e) { console.warn('AXON I18N orig setLang', e); }
        try { if (typeof cLang !== 'undefined' && lang !== 'fr') cLang = 'fr'; } catch (e) {}
        applyLanguage(lang, {btn: btn, allowRefresh: false});
      };
    }

    var saved = 'fr';
    if (storageOk) { try { saved = localStorage.getItem(LANG_KEY) || 'fr'; } catch (e) {} }
    if (!LANG_MAP[saved]) saved = 'fr';
    var btn = document.querySelector('.lb[data-lang="' + saved + '"]');
    if (saved !== 'fr' && typeof window.setLang === 'function') window.setLang(saved, btn);
    else applyLanguage('fr', {btn: btn, allowRefresh: false});

    document.addEventListener('click', function () {
      setTimeout(function () { if (currentLang !== 'fr') applyAll(currentLang, true); }, 80);
    }, true);
    setInterval(function () { if (currentLang !== 'fr') applyAll(currentLang, true); }, 1200);
  }

  window.AXON_I18N = {
    version: 2,
    languages: LANGS,
    setLanguage: function (lang, btn) {
      if (typeof window.setLang === 'function') window.setLang(lang, btn);
      else applyLanguage(lang, {btn: btn});
    },
    refresh: function () { if (currentLang !== 'fr') applyAll(currentLang, true); },
    current: function () { return currentLang; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
