(function () {
  'use strict';
  if (window.AXON_I18N && window.AXON_I18N.version === 3) return;
  var LANGS = [
    {code:'fr',name:'Français',dir:'ltr'},{code:'en',name:'English',dir:'ltr'},{code:'ar',name:'العربية',dir:'rtl'},
    {code:'es',name:'Español',dir:'ltr'},{code:'pt',name:'Português',dir:'ltr'},{code:'sw',name:'Kiswahili',dir:'ltr'},
    {code:'zh',name:'中文',dir:'ltr'},{code:'hi',name:'हिन्दी — Hindi',dir:'ltr'},{code:'bn',name:'বাংলা — Bengali',dir:'ltr'},
    {code:'id',name:'Bahasa Indonesia',dir:'ltr'},{code:'ur',name:'اردو — Ourdou',dir:'rtl'},{code:'ru',name:'Русский — Russe',dir:'ltr'},
    {code:'de',name:'Deutsch — Allemand',dir:'ltr'},{code:'ja',name:'日本語 — Japonais',dir:'ltr'},{code:'pcm',name:'Nigerian Pidgin — Naijá',dir:'ltr'},
    {code:'arz',name:'العربية المصرية — Arabe égyptien',dir:'rtl'},{code:'mr',name:'मराठी — Marathi',dir:'ltr'},{code:'vi',name:'Tiếng Việt',dir:'ltr'},
    {code:'te',name:'తెలుగు — Télougou',dir:'ltr'},{code:'ha',name:'Hausa — Haoussa',dir:'ltr'},{code:'tr',name:'Türkçe — Turc',dir:'ltr'},
    {code:'pnb',name:'پنجابی — Pendjabi occidental',dir:'rtl'},{code:'fil',name:'Filipino / Tagalog',dir:'ltr'},{code:'ta',name:'தமிழ் — Tamoul',dir:'ltr'},
    {code:'yue',name:'粵語 — Cantonais (Yue)',dir:'ltr'},{code:'wuu',name:'吴语 — Wu (shanghaïen)',dir:'ltr'},{code:'ln',name:'Lingala',dir:'ltr'},
    {code:'bm',name:'Bamanankan — Bambara',dir:'ltr'},{code:'wo',name:'Wolof',dir:'ltr'}
  ];
  var LANG_MAP = {}; LANGS.forEach(function(l){ LANG_MAP[l.code]=l; });
  var STATIC = window.AXON_I18N_STATIC || {};
  var API_LANG = {wuu:'zh-CN'};
  var CACHE_PREFIX = 'axon_i18n_v3_';
  var LANG_KEY = 'axon_lang';
  var IGNORE_TEXT = 'script,style,noscript,textarea,.lb,.lang-bar,.no-translate,[data-no-i18n],#axon-i18n-status,.twin-user';
  var IGNORE_ATTR = 'script,style,noscript,.lb,.lang-bar,.no-translate,[data-no-i18n],.twin-user';
  var ATTRS = ['placeholder','title','aria-label','alt'];
  var MAX_CHARS = 2200, MAX_ITEMS = 48;
  var GLOSSARY = {"Accès rapide":{"ar":"الوصول السريع","arz":"الوصول السريع","bm":"Sɔrɔli nɔgɔman","bn":"দ্রুত প্রবেশ","de":"Schnellzugriff","en":"Quick access","es":"Acceso rápido","fil":"Mabilisang access","fr":"Accès rapide","hi":"त्वरित पहुँच","id":"Akses cepat","ja":"クイックアクセス","ln":"Kokɔta ya noki","mr":"जलद प्रवेश","pcm":"Quick access","pnb":"فوری رسائی","pt":"Acesso rápido","ru":"Быстрый доступ","sw":"Ufikiaji wa haraka","ta":"விரைவு அணுகல்","te":"త్వరిత ప్రాప్యత","tr":"Hızlı erişim","ur":"فوری رسائی","vi":"Truy cập nhanh","wo":"Jot ci gaaw","wuu":"快速访问","yue":"快速存取","zh":"快速访问"},"Vos réseaux sociaux":{"ar":"شبكاتك الاجتماعية","arz":"حساباتك على السوشيال ميديا","bm":"I ka réseaux sociaux","bn":"আপনার সোশ্যাল মিডিয়া","de":"Ihre sozialen Netzwerke","en":"Your social media","es":"Tus redes sociales","fil":"Iyong social media","fr":"Vos réseaux sociaux","ha":"Shafukanku na sada zumunta","hi":"आपके सोशल मीडिया","id":"Media sosial Anda","ja":"あなたのSNS","ln":"Ba réseaux sociaux na yo","mr":"तुमची सोशल मीडिया खाती","pcm":"Your social media","pnb":"تہاڈے سوشل میڈیا","pt":"Suas redes sociais","ru":"Ваши соцсети","sw":"Mitandao yako ya kijamii","ta":"உங்கள் சமூக ஊடகங்கள்","te":"మీ సోషల్ మీడియా","tr":"Sosyal medya hesaplarınız","ur":"آپ کے سوشل میڈیا","vi":"Mạng xã hội của bạn","wo":"Say réseaux sociaux","wuu":"侬个社交媒体","yue":"你嘅社交媒體","zh":"您的社交媒体"},"Voir les réseaux sociaux":{"ar":"عرض شبكات التواصل الاجتماعي","arz":"شوف السوشيال ميديا","bm":"Sosial media lajɛ","bn":"সামাজিক নেটওয়ার্ক দেখুন","de":"Soziale Netzwerke ansehen","en":"View social networks","es":"Ver redes sociales","fil":"Tingnan ang mga social network","fr":"Voir les réseaux sociaux","ha":"Duba hanyoyin sadarwar zamantakewa","hi":"सोशल नेटवर्क देखें","id":"Lihat jejaring sosial","ja":"SNSを見る","ln":"Talá ba réseaux sociaux","mr":"सोशल नेटवर्क्स पहा","pcm":"See social media","pnb":"سوشل نیٹ ورکس دیکھیں","pt":"Ver redes sociais","ru":"Посмотреть соцсети","sw":"Tazama mitandao ya kijamii","ta":"சமூக வலைப்பின்னல்களைப் பார்க்கவும்","te":"సోషల్ నెట్‌వర్క్‌లను చూడండి","tr":"Sosyal ağları görüntüle","ur":"سوشل نیٹ ورکس دیکھیں","vi":"Xem mạng xã hội","wo":"Xoolal réseaux sociaux yi","wuu":"看社交媒体","yue":"睇社交媒體","zh":"查看社交媒体"},"Quels sont les tarifs ?":{"es":"¿Cuáles son los precios?"}};
  var PROTECT_WORDS = ['ThermoScanAI','ThermoscanAI','Thermoscan','Twin','Stripe','LinkedIn','Facebook','Instagram','YouTube','TikTok','Telegram','Snapchat','Spotify','WhatsApp','Google Maps','OpenStreetMap','Copernicus','Géoportail','Geoportail','Cadastre','BDNB','ADEME','ANAH','CEREMA','RE2020','BACS','IFC','BIM','API','PDF','SaaS','MaPrimeRénov','Eco-PTZ'];
  var HAS_LETTER; try { HAS_LETTER = new RegExp('\\p{L}','u'); } catch(e) { HAS_LETTER = /[A-Za-zÀ-ÖØ-öø-ÿ]/; }
  var caches = {}, missing = {}, busy = false, pendingLang = null, currentLang = 'fr', origTitle = '', metaDesc = null, origMetaDesc = '';
  var storageOk = true, observerTimer = null;
  try { localStorage.getItem('axon_probe'); } catch(e) { storageOk = false; }
  function statusEl(){ return document.getElementById('axon-i18n-status'); }
  function setStatus(txt, show){ var e=statusEl(); if(!e) return; e.textContent=txt||''; e.style.display=show?'inline-block':'none'; }
  function showErrorOnce(lang){ var e=statusEl(); if(e){ e.textContent='⚠ FR'; e.title='Traduction momentanément indisponible'; e.style.display='inline-block'; } }
  function trimParts(s){ var m=s.match(/^(\s*)([\s\S]*?)(\s*)$/); return {pre:m[1],text:m[2],post:m[3]}; }
  function isTranslatable(raw){
    var t=String(raw||'').replace(/\s+/g,' ').trim();
    if(t.length<2 || !HAS_LETTER.test(t)) return false;
    if(/^(https?:\/\/|mailto:|www\.|[\w.+-]+@[\w.-]+)/i.test(t)) return false;
    if(/^[\d\s€$£¥₹₽₦₵₺₴₱₫฿₩₪.,:;%+\-\/–—()]+$/.test(t)) return false;
    return true;
  }
  function cacheFor(lang){ if(caches[lang])return caches[lang]; var o={}; if(storageOk){try{o=JSON.parse(localStorage.getItem(CACHE_PREFIX+lang)||'{}')||{};}catch(e){o={};}} caches[lang]=o; return o; }
  function saveCache(lang){ if(!storageOk)return; try{localStorage.setItem(CACHE_PREFIX+lang,JSON.stringify(cacheFor(lang)));}catch(e){} }
  function sameOk(src,tr){var n1=String(src).replace(/\s+/g,' ').trim().toLowerCase(),n2=String(tr).replace(/\s+/g,' ').trim().toLowerCase();if(n1!==n2)return true;if(src.indexOf(' ')>0&&src.length>15)return false;for(var i=0;i<PROTECT_WORDS.length;i++){if(n1===PROTECT_WORDS[i].toLowerCase())return true;}return src.length<=15;}
  function getTranslated(text,lang){ var gl=GLOSSARY[text]; if(gl&&gl[lang])return gl[lang]; var c=cacheFor(lang); if(Object.prototype.hasOwnProperty.call(c,text)){var v=c[text];return sameOk(text,v)?v:null;} var st=STATIC[lang]; if(st&&Object.prototype.hasOwnProperty.call(st,text)){var sv=st[text];return sameOk(text,sv)?sv:null;} return null; }
  function collectTextNodes(root){
    var out=[]; if(!root)return out;
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){var p=n.parentElement;if(!p||p.closest(IGNORE_TEXT))return NodeFilter.FILTER_REJECT;if(!isTranslatable(n.nodeValue))return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT;}});
    while(w.nextNode())out.push(w.currentNode); return out;
  }
  function applyTextNode(node,lang,allowRefresh,keys){
    if(node.__axonSrc===undefined){node.__axonSrc=node.nodeValue;node.__axonRendered=node.nodeValue;}
    else if(allowRefresh && node.nodeValue!==node.__axonRendered){node.__axonSrc=node.nodeValue;node.__axonRendered=node.nodeValue;}
    var src=node.__axonSrc,val=src;
    if(lang!=='fr'){var p=trimParts(src),tr=getTranslated(p.text,lang);if(tr===null)keys.add(p.text);else val=p.pre+tr+p.post;}
    if(node.nodeValue!==val)node.nodeValue=val;
    node.__axonRendered=val;
  }
  function applyAttrs(root,lang,allowRefresh,keys){
    if(!root||!root.querySelectorAll)return; var els=root.querySelectorAll('[placeholder],[title],[aria-label],[alt]');
    for(var i=0;i<els.length;i++){
      var el=els[i]; if(el.closest(IGNORE_ATTR))continue;
      if(!el.__axonAttrSrc)el.__axonAttrSrc={};
      for(var j=0;j<ATTRS.length;j++){
        var a=ATTRS[j]; if(!el.hasAttribute(a))continue;
        var v0=el.getAttribute(a); if(!isTranslatable(v0))continue;
        if(el.__axonAttrSrc[a]===undefined)el.__axonAttrSrc[a]=v0;
        else if(allowRefresh && v0!==(el.__axonAttrRendered&&el.__axonAttrRendered[a]))el.__axonAttrSrc[a]=v0;
        var src=el.__axonAttrSrc[a],val=src;
        if(lang!=='fr'){var tr=getTranslated(src,lang);if(tr===null)keys.add(src);else val=tr;}
        if(v0!==val)el.setAttribute(a,val);
        if(!el.__axonAttrRendered)el.__axonAttrRendered={}; el.__axonAttrRendered[a]=val;
      }
    }
  }
  function translateString(src,lang,keys){
    if(!isTranslatable(src))return src; if(lang==='fr')return src;
    var p=trimParts(src),tr=getTranslated(p.text,lang); if(tr===null){if(keys)keys.add(p.text);return src;} return p.pre+tr+p.post;
  }
  function applyAll(lang,allowRefresh){
    var keys=new Set(),nodes=collectTextNodes(document.body);
    for(var i=0;i<nodes.length;i++)applyTextNode(nodes[i],lang,allowRefresh,keys);
    applyAttrs(document.body,lang,allowRefresh,keys);
    if(origTitle)document.title=translateString(origTitle,lang,keys);
    if(metaDesc)metaDesc.setAttribute('content',translateString(origMetaDesc,lang,keys));
    if(lang!=='fr'&&keys.size){if(!missing[lang])missing[lang]=new Set();keys.forEach(function(k){missing[lang].add(k);});schedule(lang);}
  }
  function makeChunks(list){
    var chunks=[],cur=[],len=0;
    for(var i=0;i<list.length;i++){var k=list[i],cost=k.length+14;if(cur.length&&(cur.length>=MAX_ITEMS||len+cost>MAX_CHARS)){chunks.push(cur);cur=[];len=0;}cur.push(k);len+=cost;}
    if(cur.length)chunks.push(cur);return chunks;
  }
  function storeParsed(full,items,lang,tokens){
    full=full.replace(/[［【]/g,'[').replace(/[］】]/g,']').replace(/[０-９]/g,function(d){return String(d.charCodeAt(0)-65296);});
    full=full.replace(/\[\s*\[?\s*(\d+)\s*\]?\s*\]/g,'[[$1]]');
    var matches=Array.from(full.matchAll(/\[\[(\d+)\]\]/g)),found=0,c=cacheFor(lang);
    for(var i=0;i<matches.length;i++){var idx=parseInt(matches[i][1],10);if(idx<0||idx>=items.length)continue;var start=matches[i].index+matches[i][0].length,end=i+1<matches.length?matches[i+1].index:full.length;var tr=full.slice(start,end).replace(/^\s+|\s+$/g,'');if(tr){var restored=restoreText(tr,tokens||[]);if(sameOk(items[idx],restored)){c[items[idx]]=restored;found++;}}}
    if(found)saveCache(lang); return found===items.length;
  }
  function escRe(x){var chars=['.','*','+','?','^','$','(',')','[',']','{','}','|'];for(var k=0;k<chars.length;k++){x=x.split(chars[k]).join(String.fromCharCode(92)+chars[k]);}return x;}
  function protectText(s,tokens){ for(var i=0;i<PROTECT_WORDS.length;i++){var w=PROTECT_WORDS[i];var rx=new RegExp(escRe(w),'gi');s=s.replace(rx,function(m){var idx=tokens.indexOf(m);if(idx<0){idx=tokens.length;tokens.push(m);}return 'AXONBRD'+idx+'Z';});} return s; }
  function restoreText(s,tokens){ return s.replace(/AXONBRD(\d+)Z/g,function(m,i){return tokens[+i]!==undefined?tokens[+i]:m;}); }
  function myMemoryLang(lang){var m={zh:'zh-CN',ar:'ar-SA',ur:'ur-PK',arz:'ar-EG',pnb:'pa-PK',fil:'tl-PH'};return m[lang]||lang;}
  async function tryMyMemory(items,masked,tokens,lang){
    var ok=0;
    for(var i=0;i<items.length;i++){if(getTranslated(items[i],lang)!==null){ok++;continue;}if(masked[i].length>450)continue;try{var u='https://api.mymemory.translated.net/get?q='+encodeURIComponent(masked[i])+'&langpair=fr|'+encodeURIComponent(myMemoryLang(lang));var r=await fetch(u,{cache:'no-store'});var d=await r.json();var tr=d&&d.responseData&&d.responseData.translatedText;if(tr&&!/^MYMEMORY WARNING/i.test(tr)){var restored=restoreText(tr,tokens);if(sameOk(items[i],restored)){cacheFor(lang)[items[i]]=restored;ok++;}}}catch(e2){break;}}
    if(ok)saveCache(lang); return ok===items.length;
  }
  async function translateChunk(items,lang){
    var tokens=[],masked=items.map(function(s){return protectText(s,tokens);});
    try{
      var payload=masked.map(function(s,i){return '[['+i+']]\n'+s;}).join('\n');
      var url='https://translate.googleapis.com/translate_a/single?client=gtx&sl=fr&tl='+encodeURIComponent(API_LANG[lang]||lang)+'&dt=t&q='+encodeURIComponent(payload);
      var res=await fetch(url,{method:'GET',cache:'no-store'}); if(!res.ok)throw new Error('HTTP '+res.status);
      var data=await res.json(),full=(data[0]||[]).map(function(x){return x[0]||'';}).join('');
      if(storeParsed(full,items,lang,tokens))return true;
      return await tryMyMemory(items,masked,tokens,lang);
    }catch(e){
      console.warn('AXON I18N v3: lot principal indisponible',lang,e);
      return await tryMyMemory(items,masked,tokens,lang);
    }
  }
  async function translateMissing(lang){
    var m=missing[lang]; if(!m||!m.size)return;
    var list=Array.from(m).filter(function(k){return getTranslated(k,lang)===null;}); m.clear(); if(!list.length)return;
    var chunks=makeChunks(list),next=0,done=0,total=list.length;
    if(currentLang===lang)setStatus('🌐 0%',true);
    async function worker(){
      while(next<chunks.length){var chunk=chunks[next++],ok=await translateChunk(chunk,lang);if(ok){done+=chunk.length;if(currentLang===lang)setStatus('🌐 '+Math.min(99,Math.round(done/total*100))+'%',true);}else chunk.forEach(function(k){m.add(k);});}
    }
    await Promise.all([worker(),worker(),worker(),worker(),worker(),worker()]);
    if(currentLang===lang){setStatus('',false);if(m.size)showErrorOnce(lang);}
  }
  function schedule(lang){
    pendingLang=lang; if(busy)return; busy=true;
    (async function pump(){var l=lang;try{while(pendingLang){l=pendingLang;pendingLang=null;await translateMissing(l);if(currentLang===l)applyAll(l,true);}}catch(e){console.warn('AXON I18N v3',e);if(currentLang===l)showErrorOnce(l);}finally{busy=false;if(pendingLang)schedule(pendingLang);}})();
  }
  function setActiveButton(lang,btn){
    document.querySelectorAll('.lb').forEach(function(b){b.classList.remove('on');b.setAttribute('aria-pressed','false');});
    var target=btn||document.querySelector('.lb[data-lang="'+lang+'"]'); if(target){target.classList.add('on');target.setAttribute('aria-pressed','true');}
  }
  function applyLanguage(lang,opts){
    if(!LANG_MAP[lang])lang='fr'; opts=opts||{}; currentLang=lang;
    document.documentElement.lang=lang; document.documentElement.dir=LANG_MAP[lang].dir==='rtl'?'rtl':'ltr';
    try{if(typeof window.cLang!=='undefined')window.cLang=lang;}catch(e){}
    if(storageOk){try{localStorage.setItem(LANG_KEY,lang);}catch(e){}}
    setActiveButton(lang,opts.btn); applyAll(lang,opts.allowRefresh===true);
  }
  function addButtons(){
    var bar=document.querySelector('.lang-bar'); if(!bar)return;
    document.querySelectorAll('.lb').forEach(function(b){var m=(b.getAttribute('onclick')||'').match(/'([^']+)'/);if(m&&!b.dataset.lang)b.dataset.lang=m[1];b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false');});
    LANGS.slice(7).forEach(function(l){if(bar.querySelector('.lb[data-lang="'+l.code+'"]'))return;var b=document.createElement('button');b.className='lb';b.type='button';b.dataset.lang=l.code;b.textContent=l.code.toUpperCase();b.title=l.name;b.setAttribute('aria-label',l.name);b.addEventListener('click',function(){window.setLang(l.code,b);});bar.appendChild(b);});
    if(!document.getElementById('axon-i18n-status')){var st=document.createElement('span');st.id='axon-i18n-status';st.className='no-translate';st.style.cssText='display:none;font:9px var(--mono,monospace);color:var(--gold,#c8913a);margin-left:4px;letter-spacing:.5px';st.setAttribute('aria-live','polite');bar.appendChild(st);}
  }
  function installSetLang(){
    window.setLang=function(lang,btn){
      if(!LANG_MAP[lang])lang='fr'; applyLanguage(lang,{btn:btn,allowRefresh:false});
      try{if(typeof window.tsClock==='function')window.tsClock();}catch(e){}
      try{if(typeof window.toast==='function')window.toast('🌐 '+LANG_MAP[lang].name);}catch(e){}
    };
  }
  function observeChanges(){
    if(!window.MutationObserver)return;
    new MutationObserver(function(){if(currentLang==='fr'||observerTimer)return;observerTimer=setTimeout(function(){observerTimer=null;if(currentLang!=='fr')applyAll(currentLang,true);},140);}).observe(document.body,{childList:true,subtree:true,characterData:true});
  }
  function init(){
    addButtons(); origTitle=document.title; metaDesc=document.querySelector('meta[name="description"]'); if(metaDesc)origMetaDesc=metaDesc.getAttribute('content')||'';
    currentLang='fr'; applyAll('fr',true); installSetLang();
    var saved='fr'; if(storageOk){try{saved=localStorage.getItem(LANG_KEY)||'fr';}catch(e){}}
    if(!LANG_MAP[saved])saved='fr'; var btn=document.querySelector('.lb[data-lang="'+saved+'"]'); window.setLang(saved,btn);
    observeChanges(); setInterval(function(){if(currentLang!=='fr')applyAll(currentLang,true);},5000);
  }
  window.AXON_I18N={
    version:3,languages:LANGS,
    setLanguage:function(lang,btn){window.setLang(lang,btn);},
    refresh:function(){if(currentLang!=='fr')applyAll(currentLang,true);},
    current:function(){return currentLang;},
    translateText:async function(text,lang){if(!lang||lang==='fr'||!LANG_MAP[lang])return text;var found=getTranslated(text,lang);if(found!==null)return found;await translateChunk([text],lang);return getTranslated(text,lang)||text;},
    clearCache:function(){try{Object.keys(localStorage).forEach(function(k){if(k.indexOf('axon_i18n_')===0)localStorage.removeItem(k);});}catch(e){}}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();