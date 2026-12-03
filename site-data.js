/* FOM Studios - live site details, controlled from the dashboard "Website" page.
   Reads Firestore siteContent/site (public read) and updates contact details, socials,
   location/hours and the announcement banner on every page that loads this file.
   The numbers already written in the HTML stay as the fallback, so the site never breaks.
   Load this in the <head> (not deferred) so WhatsApp links are right from the first paint. */
(function(){
  var DEF = {
    phone: '068 690 1120', email: 'info@fomstudios.co.za', instagram: 'fom_studios_',
    channel: 'https://chat.whatsapp.com/EwI9Zg2tjfhGX8gISj1TpA',   // WhatsApp Group invite (the Website page link wins once published)
    area: 'Johannesburg, South Africa', wa: '27686901120'   // old number, in case you switch back: 073 755 3136 / 27737553136
  };
  var KEY = 'fom.site.v1';
  /* Photo sales and prints master switch (dashboard, Photo Sales, Live on my website).
     Off: the Event photos and Prints links stay hidden. Remembered so returning visitors see no flicker. */
  (function(){
    var on = false; try{ on = localStorage.getItem('fom.sales.live') === '1'; }catch(e){}
    var st = document.createElement('style');
    st.textContent = 'html:not(.sales-on) li:has(> a[href^="photos.html"]),html:not(.sales-on) li:has(> a[href^="prints.html"]),html:not(.sales-on) a[href^="photos.html"],html:not(.sales-on) a[href^="prints.html"],html:not(.sales-on) [data-sales]{display:none!important}';
    document.head.appendChild(st);
    if(on) document.documentElement.classList.add('sales-on');
    fetch('https://fom-gallery.cold-moon-d65c.workers.dev/sales/live').then(function(r){ return r.json(); }).then(function(j){
      document.documentElement.classList.toggle('sales-on', !!j.live); try{ localStorage.setItem('fom.sales.live', j.live ? '1' : '0'); }catch(e){}
      window.FOM_SALES_LIVE = !!j.live; document.dispatchEvent(new Event('fom-sales-live'));
    }).catch(function(){});
  })();
  var URL_ = 'https://firestore.googleapis.com/v1/projects/fom-studios/databases/(default)/documents/siteContent/site?key=AIzaSyCbRXQmIxzVWuFS0CRmDY33qYuzpcVL80A';

  function load(){ try{ return JSON.parse(localStorage.getItem(KEY)) || {}; }catch(e){ return {}; } }
  function save(d){ try{ localStorage.setItem(KEY, JSON.stringify(d)); }catch(e){} }
  function digits(s){ return String(s||'').replace(/\D/g,''); }
  function intl(s){ var d = digits(s); if(!d) return ''; if(d.indexOf('27')===0 && d.length>=11) return d; if(d.charAt(0)==='0') return '27'+d.slice(1); return d; }
  function esc(t){ return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'); }
  function igHandle(v){ v = String(v||'').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/^@/,'').replace(/\/.*$/,''); return v; }

  /* Nov 2026 number change: a saved old number (073 755 3136) shows as the new WhatsApp Business number.
     To switch back to the old number, delete this function's two lines and publish it on the Website page. */
  function fixOld(d){ ['phone','whatsapp'].forEach(function(k){ if(d && digits(d[k]).replace(/^27/,'0') === '0737553136') d[k] = DEF.phone; }); return d; }
  var S = fixOld(load());
  // Make the WhatsApp number available before page scripts read it
  window.FOM_SITE = { wa: intl(S.whatsapp || S.phone) || '', bookingForm: S.bookingForm || null, blocked: S.blockedDates || [], studios: S.studios || null, prices: S.prices || null };

  function fromValue(v){
    if(!v) return null;
    if('stringValue' in v) return v.stringValue;
    if('booleanValue' in v) return v.booleanValue;
    if('integerValue' in v) return +v.integerValue;
    if('arrayValue' in v){ return (v.arrayValue.values||[]).map(fromValue); }
    if('mapValue' in v){ var o={}, f=v.mapValue.fields||{}; for(var k in f) o[k]=fromValue(f[k]); return o; }
    return null;
  }

  var origText = new WeakMap();
  function mapText(node, fn){
    var o = origText.has(node) ? origText.get(node) : node.nodeValue;
    origText.set(node, o);
    var t = o.trim(), r = fn(t);
    node.nodeValue = (r == null || r === t) ? o : o.replace(t, r);
  }
  function mapHref(a, fn){
    if(!a.hasAttribute('data-fom-h')) a.setAttribute('data-fom-h', a.getAttribute('href') || '');
    var o = a.getAttribute('data-fom-h'), r = fn(o);
    a.setAttribute('href', r == null ? o : r);
  }

  function isoOf(dt){ return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2); }
  function niceDay(v){ try{ return new Date(v + 'T00:00:00').toLocaleDateString('en-ZA', { day:'numeric', month:'long', year:'numeric' }); }catch(e){ return v; } }
  function blockedFor(v){
    var a = (S && S.blockedDates) || [];
    for(var i = 0; i < a.length; i++){ var x = a[i]; if(x && x.from && v >= x.from && v <= (x.to || x.from)) return x; }
    return null;
  }
  /* booking form: add a preferred-date field that refuses the dates you blocked on the dashboard */
  /* iPhone: date boxes ignore width:100% and run off the edge, and any box under 16px makes Safari zoom in on tap */
  function dateStyle(){
    if(document.getElementById('fomDateCss')) return;
    var st = document.createElement('style'); st.id = 'fomDateCss';
    st.textContent = '.booking-field input,.booking-field textarea,.booking-field select{font-size:16px}' +
      '#fomDate{-webkit-appearance:none;appearance:none;display:block;box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:48px;line-height:1.3;text-align:left}' +
      '#fomDate::-webkit-date-and-time-value{text-align:left;margin:0}';
    document.head.appendChild(st);
  }
  function injectDate(){
    var ta = document.getElementById('bookingMessage'); if(!ta) return;
    dateStyle();
    var today = isoOf(new Date());
    var inp = document.getElementById('fomDate'), msg, hint;
    if(!inp){
      var holder = ta.closest ? ta.closest('.booking-field') : null; if(!holder || !holder.parentNode) return;
      var wrap = document.createElement('div'); wrap.className = 'booking-field'; wrap.id = 'fomDateField';
      wrap.innerHTML = '<label for="fomDate">Preferred shoot date (optional)</label><input type="date" id="fomDate">' +
        '<p id="fomDateMsg" style="font-size:12.5px;margin:6px 0 0;color:#c0392b;min-height:16px;"></p><p id="fomDateHint" style="font-size:12px;margin:2px 0 0;color:#6f6f6d;"></p>';
      holder.parentNode.insertBefore(wrap, holder);
      inp = document.getElementById('fomDate'); inp.min = today;
      var setLine = function(v){
        var rest = ta.value.split('\n').filter(function(l){ return !/^Preferred date:/i.test(l); }).join('\n');
        ta.value = v ? ('Preferred date: ' + niceDay(v) + (rest ? '\n' + rest : '')) : rest;
      };
      inp.addEventListener('change', function(){
        var v = inp.value, b = v && blockedFor(v), m = document.getElementById('fomDateMsg');
        if(b){ m.textContent = 'Sorry, we are not available on that date' + (b.label ? ' (' + b.label + ')' : '') + '. Please pick another date.'; inp.value = ''; setLine(''); }
        else if(v){ m.textContent = ''; setLine(v); }
        else setLine('');
      });
    }
    hint = document.getElementById('fomDateHint');
    var up = ((S && S.blockedDates) || []).filter(function(x){ return x && x.from && (x.to || x.from) >= today; }).slice(0, 3);
    hint.textContent = up.length ? 'Not available: ' + up.map(function(x){ var r = niceDay(x.from) + ((x.to && x.to !== x.from) ? ' to ' + niceDay(x.to) : ''); return r + (x.label ? ' (' + x.label + ')' : ''); }).join('; ') : '';
    if(inp.value && blockedFor(inp.value)){ inp.value = ''; inp.dispatchEvent(new Event('change')); }
  }

  function apply(){
    var d = S || {};
    var phone = (d.phone || '').trim(), email = (d.email || '').trim();
    var ig = igHandle(d.instagram), wa = intl(d.whatsapp || d.phone);
    var area = (d.area || '').trim();

    // ----- links -----
    [].forEach.call(document.querySelectorAll('a[href]'), function(a){
      var h = a.getAttribute('data-fom-h') || a.getAttribute('href') || '';
      if(phone && /^tel:/i.test(h)) mapHref(a, function(){ return 'tel:+' + intl(phone); });
      else if(email && /^mailto:/i.test(h)) mapHref(a, function(o){ return 'mailto:' + email + (o.indexOf('?')>-1 ? o.slice(o.indexOf('?')) : ''); });
      else if(ig && /instagram\.com\//i.test(h)) mapHref(a, function(){ return 'https://instagram.com/' + ig; });
      else if(wa && /wa\.me\/\d+/i.test(h)) mapHref(a, function(o){ return o.replace(/wa\.me\/\d+/i, 'wa.me/' + wa); });
      else if(d.whatsappCommunity && /chat\.whatsapp\.com\//i.test(h)) mapHref(a, function(){ return d.whatsappCommunity; });
    });

    // ----- WhatsApp group: hidden until a link is set on the dashboard Website page -----
    // Nov 2026: the old Channel link (still saved on the Website page) now points to the group.
    var ch = String(d.whatsappChannel || DEF.channel || '').trim();
    if(/0029Vb8y9mxAYlURQF4cUD3h/.test(ch)) ch = DEF.channel;
    if(!/^https:\/\/(www\.)?(whatsapp\.com\/channel\/|chat\.whatsapp\.com\/)/i.test(ch)) ch = '';
    [].forEach.call(document.querySelectorAll('[data-wa-ch]'), function(el){ el.style.display = ch ? '' : 'none'; });
    [].forEach.call(document.querySelectorAll('a[data-wa-ch-link]'), function(a){ a.setAttribute('href', ch || '#'); });

    // ----- visible text that matches the original defaults -----
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, nodes = [];
    while((n = w.nextNode())){
      var p = n.parentNode && n.parentNode.nodeName;
      if(p === 'SCRIPT' || p === 'STYLE' || p === 'NOSCRIPT') continue;
      nodes.push(n);
    }
    nodes.forEach(function(n){
      var base = origText.has(n) ? origText.get(n).trim() : n.nodeValue.trim();
      if(phone && base === DEF.phone) mapText(n, function(){ return phone; });
      else if(email && base === DEF.email) mapText(n, function(){ return email; });
      else if(ig && base === '@' + DEF.instagram) mapText(n, function(){ return '@' + ig; });
      else if(area && base === DEF.area) mapText(n, function(){ return area; });
    });

    // ----- footer extras: hours, service area, extra socials -----
    [].forEach.call(document.querySelectorAll('.site-footer .footer-col'), function(col){
      var h4 = col.querySelector('h4'), ul = col.querySelector('ul'); if(!h4 || !ul) return;
      [].forEach.call(ul.querySelectorAll('[data-fom-x]'), function(x){ x.remove(); });
      var title = h4.textContent.trim().toLowerCase();
      function add(html){ var li = document.createElement('li'); li.setAttribute('data-fom-x','1'); li.innerHTML = html; ul.appendChild(li); }
      if(title === 'location'){
        if(d.serviceArea) add('<span>We cover: ' + esc(d.serviceArea) + '</span>');
        if(d.hours) add('<span>Hours: ' + esc(d.hours) + '</span>');
      } else if(ul.querySelector('a[href*="instagram.com"]')){
        [['facebook','Facebook'],['tiktok','TikTok'],['youtube','YouTube']].forEach(function(s){
          var u = (d[s[0]] || '').trim();
          if(/^https?:\/\//i.test(u)) add('<a href="' + esc(u) + '" target="_blank" rel="noopener">' + s[1] + '</a>');
        });
      }
    });

    injectDate();

    // ----- announcement banner -----
    var old = document.getElementById('fomBanner'); if(old) old.remove();
    document.documentElement.classList.remove('fom-has-banner');
    var b = d.banner;
    if(b && b.on && b.text){
      var bar = document.createElement('div'); bar.id = 'fomBanner';
      var inner = esc(b.text);
      if(b.link && /^(https?:\/\/|\/|[a-z0-9_-]+\.html)/i.test(b.link)){
        inner = '<a href="' + esc(b.link) + '">' + inner + (b.linkLabel ? ' <b>' + esc(b.linkLabel) + ' &rarr;</b>' : '') + '</a>';
      }
      bar.innerHTML = '<div class="fb-in">' + inner + '</div>';
      document.body.insertBefore(bar, document.body.firstChild);
      document.documentElement.classList.add('fom-has-banner');
      var fit = function(){ var el = document.getElementById('fomBanner'); if(el) document.documentElement.style.setProperty('--fom-bh', el.offsetHeight + 'px'); };
      fit(); if(!window.__fomBannerFit){ window.__fomBannerFit = 1; addEventListener('resize', fit); }
    }
  }

  // styles for the banner (kept here so every page gets them)
  var css = document.createElement('style');
  css.textContent =
    '#fomBanner{position:fixed;top:0;left:0;right:0;z-index:1500;background:#02367B;color:#fff;font:600 13.5px/1.35 -apple-system,"Helvetica Neue",Arial,sans-serif;text-align:center;padding:9px 44px;}' +
    '#fomBanner a{color:#fff;text-decoration:none;display:block;}#fomBanner b{text-decoration:underline;text-underline-offset:3px;}' +
    '.fom-has-banner body{padding-top:var(--fom-bh,38px);}.fom-has-banner .nav-shell{top:var(--fom-bh,38px);}';
  (document.head || document.documentElement).appendChild(css);

  function run(){ try{ apply(); }catch(e){ if(window.console) console.warn('site-data', e); } }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();

  // fetch the latest, update cache, re-apply if it changed (again whenever the visitor comes back to the page, see the end of this file)
  function refresh(){ try{
    fetch(URL_, { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
      if(!j || !j.fields) return;
      var fresh = {}; for(var k in j.fields) fresh[k] = fromValue(j.fields[k]);
      var changed = JSON.stringify(fresh) !== JSON.stringify(S);
      S = fixOld(fresh); save(S);
      window.FOM_SITE = { wa: intl(S.whatsapp || S.phone) || '', bookingForm: S.bookingForm || null, blocked: S.blockedDates || [], studios: S.studios || null, prices: S.prices || null };
      try{ document.dispatchEvent(new Event('fom-site')); }catch(e){}
      if(changed){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run(); }
    }).catch(function(){});
  }catch(e){} }
  refresh();
  document.addEventListener('fom-refresh', refresh);
})();

/* ---- Portfolio photos, controlled from the dashboard "Photos" page ----
   Reads Firestore siteContent/portfolio and rebuilds the homepage strip and the gallery page.
   The photos already written in the HTML stay as the fallback, so the site never breaks. */
(function(){
  var KEY = 'fom.pf.v1';
  var URL_ = 'https://firestore.googleapis.com/v1/projects/fom-studios/databases/(default)/documents/siteContent/portfolio?key=AIzaSyCbRXQmIxzVWuFS0CRmDY33qYuzpcVL80A';
  var WORKER = 'https://fom-gallery.cold-moon-d65c.workers.dev';
  var CATS = { sports:1, automotive:1, other:1 }, SIZES = { square:1, wide:1, tall:1, big:1 };
  var last = '';
  function esc(t){ return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'); }
  function srcOf(s){
    s = String(s||'');
    if(s.indexOf('r2:') === 0 && /^[a-z0-9._-]+$/.test(s.slice(3))) return WORKER + '/file?g=portfolio%2F&n=' + encodeURIComponent(s.slice(3));
    return /^assets\/[A-Za-z0-9._-]+$/.test(s) ? s : '';
  }
  function clean(a){
    if(!Array.isArray(a)) return [];
    return a.map(function(p){
      if(!p || p.hide) return null; var u = srcOf(p.src); if(!u) return null;
      var cap = String(p.cap||'').slice(0,80);
      return { u:u, cap:cap, cat:CATS[p.cat] ? p.cat : 'other', size:SIZES[p.size] ? p.size : 'square', home:!!p.home,
               alt:String(p.alt || ((cap || 'Photography') + ' photography by FOM Studios, Johannesburg')).slice(0,160) };
    }).filter(Boolean).slice(0,400);
  }
  function open(u){ var lb = document.getElementById('lightbox'), li = document.getElementById('lightbox-img'); if(lb && li){ li.src = u; lb.classList.add('show'); } }
  function render(raw){
    var list = clean(raw); if(!list.length) return;
    var sig = JSON.stringify(list); if(sig === last) return; last = sig;
    var sc = document.getElementById('galleryScroller'), grid = document.getElementById('bentoGrid');
    var hide = 'onerror="var c=this.closest(\'.g-card,.b-card\');if(c)c.style.display=\'none\'"';
    if(sc){
      var h = list.filter(function(p){ return p.home; }); if(!h.length) h = list.slice(0,10);
      sc.innerHTML = h.map(function(p){ return '<div class="g-card" data-full="'+esc(p.u)+'"><div class="g-media"><img src="'+esc(p.u)+'" alt="'+esc(p.alt)+'" loading="lazy" '+hide+'></div><div class="g-caption">'+esc(p.cap)+'</div></div>'; }).join('');
      [].forEach.call(sc.querySelectorAll('.g-card'), function(c){ c.addEventListener('click', function(){ open(c.getAttribute('data-full')); }); });
    }
    if(grid){
      grid.innerHTML = list.map(function(p){ return '<div class="b-card b-'+p.size+'" data-cat="'+p.cat+'" data-full="'+esc(p.u)+'"><img src="'+esc(p.u)+'" alt="'+esc(p.alt)+'" loading="lazy" '+hide+'><div class="b-caption">'+esc(p.cap)+'</div></div>'; }).join('');
      [].forEach.call(grid.querySelectorAll('.b-card'), function(c){ c.addEventListener('click', function(){ open(c.getAttribute('data-full')); }); });
      var on = document.querySelector('#galleryFilterRow .filter-chip.on'), cat = on ? on.getAttribute('data-cat') : 'all';
      if(cat && cat !== 'all') [].forEach.call(grid.querySelectorAll('.b-card'), function(c){ c.classList.toggle('hide', c.getAttribute('data-cat') !== cat); });
    }
  }
  function go(){
    if(!document.getElementById('galleryScroller') && !document.getElementById('bentoGrid')) return;
    try{ var c = JSON.parse(localStorage.getItem(KEY) || 'null'); if(c) render(c); }catch(e){}
    fetch(URL_, { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
      var f = j && j.fields && j.fields.json && j.fields.json.stringValue; if(!f) return;
      var arr = JSON.parse(f); try{ localStorage.setItem(KEY, f); }catch(e){} render(arr);
    }).catch(function(){});
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  document.addEventListener('fom-refresh', go);
})();

/* ---- Coming back to the site (Nov 2026) ----
   iPhone home screen apps (and tabs left open) reopen the page exactly as it was, without loading it again,
   so changes published on the dashboard Website and Photos pages did not show. Now:
   - back after a minute or more: the live details and photos are fetched again and re-applied;
   - a home screen app back after 30 minutes or more: the page reloads, so new site code shows too
     (never while the Book a shoot form is open, so nothing typed is lost). */
(function(){
  var hiddenAt = 0;
  function standalone(){ return window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function busy(){ var o = document.getElementById('bookingOverlay'); return !!(o && o.classList.contains('show')); }
  function back(away){
    if(away < 60e3) return;
    if(standalone() && away >= 30 * 60e3 && !busy()){ location.reload(); return; }
    try{ document.dispatchEvent(new Event('fom-refresh')); }catch(e){}
  }
  document.addEventListener('visibilitychange', function(){
    if(document.hidden){ hiddenAt = Date.now(); return; }
    var away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0; back(away);
  });
  window.addEventListener('pageshow', function(e){ if(e.persisted){ var away = hiddenAt ? Date.now() - hiddenAt : 60e3; hiddenAt = 0; back(away); } });
})();
