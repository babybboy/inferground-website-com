const navigation = (() => {
const NAV = [{"label": "Products", "items": ["/product", "/services/subscription", "/services/optimization"]}, {"label": "Solutions", "items": ["/solutions", "/solutions/compute-providers", "/solutions/chip-vendors", "/solutions/private-inference", "/solutions/model-vendors", "/solutions/oem"]}, {"label": "Open source", "items": ["/open-source", "/performance", "/technology", "/resources"]}, {"label": "Company", "items": ["/company", "/partners", "/faq", "/contact", "https://inferground.org/blog/"]}];
const ALIAS = {"/pricing": ["/services/subscription"], "/resources/physical-limits-2026-12": ["/performance"], "/company/careers": ["/company", "Careers and technical discussions"]};
const STATIC_PATHS = ["/", "/technology", "/product", "/performance", "/open-source", "/services/subscription", "/services/optimization", "/solutions", "/solutions/compute-providers", "/solutions/chip-vendors", "/solutions/private-inference", "/solutions/model-vendors", "/solutions/oem", "/partners", "/resources", "/resources/effective-throughput", "/resources/evaluation-guide", "/resources/production-maintenance", "/company", "/contact", "/faq", "/privacy", "/terms", "/trademarks", "/resources/quality-regression"];
const STATIC_PREFIX = "/en";
const navSections = g => g.items.every(x => typeof x === 'string') ? [{items: g.items}] : g.items.map(x => typeof x === 'string' ? {items: [x]} : x);
function navPos(path){
  const item = /^\/resources\/./.test(path) ? '/resources' : path;
  for (const g of NAV){
    if (g.items && navSections(g).some(x => x.items.includes(item))) return {g, item};
  }
  return null;
}
function markNav(path){
  const pos = navPos(path);
  document.querySelectorAll('#nav .navi').forEach(n => n.classList.toggle('cur', !!pos && n.dataset.g === pos.g.label));
  document.querySelectorAll('#nav a[data-p], #mnav a[data-p]').forEach(a => {
    if (pos && a.dataset.p === pos.item) a.setAttribute('aria-current', pos.item === path ? 'page' : 'true');
    else a.removeAttribute('aria-current');
  });
}
function setupNavigation(){
  const header = document.querySelector('header.site');
  const nav = document.getElementById('nav');
  const pill = nav.querySelector('.nav-pill');
  const indicator = nav.querySelector('.nav-ind');
  const drawer = document.getElementById('mnav');
  const drawerButton = document.getElementById('mbtn');
  const mobile = window.matchMedia('(max-width:960px)');
  const tabs = [...nav.querySelectorAll('.navi')].map(root => {
    const links = [...root.querySelectorAll('.menu a')];
    links.forEach((link, i) => link.style.setProperty('--item-delay', `${Math.min(i * 16, 80)}ms`));
    return {root, trigger:root.firstElementChild, panel:root.querySelector('.menu'), links};
  });
  let openTab = null, locked = false, pointedTab = null, openedAt = 0;
  let hoverTimer, blockedTab = null, hoverCooldown = 0;

  function moveMarker(marker, tab, inset, instant){
    if (!tab || !nav.offsetWidth){ marker.classList.remove('shown'); return; }
    const button = tab.trigger.getBoundingClientRect();
    const bar = nav.getBoundingClientRect();
    const snap = instant || !marker.classList.contains('shown');
    if (snap) marker.classList.add('snap');
    marker.style.setProperty('--x', `${button.left - bar.left + inset}px`);
    marker.style.setProperty('--w', `${button.width - 2 * inset}px`);
    if (marker === pill){
      marker.style.setProperty('--y', `${button.top - bar.top}px`);
      marker.style.setProperty('--h', `${button.height}px`);
    }
    if (snap){
      // Commit the destination before fading in or resuming transitions.
      marker.getBoundingClientRect();
      marker.classList.remove('snap');
    }
    marker.classList.add('shown');
  }

  function updatePill(instant = false){
    const focused = tabs.find(tab => tab.trigger.matches(':focus-visible'));
    moveMarker(pill, openTab || pointedTab || focused, 0, instant);
  }

  function updateIndicator(instant = false){
    moveMarker(indicator, tabs.find(tab => tab.root.classList.contains('cur')), 12, instant);
  }

  function setOpen(next, lock = false, immediate = false){
    clearTimeout(hoverTimer);
    const previous = openTab;
    openTab = next;
    locked = !!next && lock;
    if (next && next !== previous) openedAt = performance.now();
    nav.classList.toggle('has-open', !!next);
    if (previous !== next && previous?.panel.contains(document.activeElement)) document.activeElement.blur();
    // A switch clears every outgoing panel before the new panel animates in.
    for (const tab of tabs){
      if (!tab.panel) continue;
      const expanded = tab === next;
      tab.root.classList.toggle('menu-cut', !expanded && (immediate || !!next));
      tab.root.classList.toggle('open', expanded);
      tab.trigger.setAttribute('aria-expanded', String(expanded));
      tab.panel.inert = !expanded;
    }
    updatePill();
  }

  function dismissMenu(immediate = true, cooldown = 0){
    blockedTab = tabs.find(tab => tab.root.matches(':hover')) || null;
    if (cooldown) hoverCooldown = performance.now() + cooldown;
    setOpen(null, false, immediate);
  }

  function setDrawer(expanded){
    if (!expanded && drawer.contains(document.activeElement)) document.activeElement.blur();
    drawer.classList.toggle('open', expanded);
    drawer.inert = !expanded;
    drawerButton.setAttribute('aria-expanded', String(expanded));
  }

  for (const tab of tabs){
    tab.root.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      clearTimeout(hoverTimer);
      pointedTab = tab;
      updatePill();
      if (!tab.panel){ if (openTab && !locked) setOpen(null); return; }
      if (blockedTab === tab || performance.now() < hoverCooldown) return;
      if (openTab) setOpen(tab, locked);
      else hoverTimer = setTimeout(() => setOpen(tab), 55);
    });
    tab.root.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse') return;
      if (blockedTab === tab) blockedTab = null;
      clearTimeout(hoverTimer);
      if (openTab === tab && !locked && !tab.panel.contains(document.activeElement)){
        hoverTimer = setTimeout(() => setOpen(null), 130);
      }
    });
    if (!tab.panel){ tab.trigger.addEventListener('click', () => dismissMenu(true)); continue; }
    tab.trigger.addEventListener('click', () => {
      if (openTab === tab){
        if (!locked && performance.now() - openedAt < 380) setOpen(tab, true);
        else dismissMenu(false);
      } else setOpen(tab, true);
    });
    tab.panel.addEventListener('click', event => {
      if (event.target.closest('a')) dismissMenu(true, 180);
    });
  }

  nav.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    pointedTab = null;
    updatePill();
  });
  nav.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) pointedTab = null;
    updatePill();
  });
  nav.addEventListener('focusout', event => {
    if (openTab?.root.contains(event.target) && !openTab.root.contains(event.relatedTarget)) setOpen(null);
    queueMicrotask(() => updatePill());
  });
  nav.addEventListener('keydown', event => {
    const tab = tabs.find(tab => tab.root.contains(event.target));
    if (!tab) return;
    const {key} = event;
    if (key === 'ArrowLeft' || key === 'ArrowRight'){
      event.preventDefault();
      pointedTab = null;
      const offset = key === 'ArrowLeft' ? -1 : 1;
      const next = tabs[(tabs.indexOf(tab) + offset + tabs.length) % tabs.length];
      if (openTab) setOpen(next.panel ? next : null, locked);
      next.trigger.focus();
      return;
    }
    const index = tab.links.indexOf(event.target);
    const last = tab.links.length - 1;
    if (last < 0 || (openTab !== tab && key !== 'ArrowDown')) return;
    let target;
    switch (key){
      case 'ArrowDown': target = index === last ? 0 : index + 1; break;
      case 'ArrowUp': target = index <= 0 ? last : index - 1; break;
      case 'Home': target = 0; break;
      case 'End': target = last; break;
      default: return;
    }
    event.preventDefault();
    setOpen(tab, true);
    tab.links[target].focus();
  });

  drawerButton.addEventListener('click', () => setDrawer(drawer.inert));
  drawer.addEventListener('click', event => {
    if (event.target.closest('a')) setDrawer(false);
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target)) dismissMenu();
    if (!drawer.contains(event.target) && !drawerButton.contains(event.target)) setDrawer(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (openTab){
      event.preventDefault();
      const trigger = openTab.trigger;
      dismissMenu();
      trigger.focus({preventScroll:true});
    } else if (!drawer.inert){
      event.preventDefault();
      setDrawer(false);
      drawerButton.focus({preventScroll:true});
    }
  });

  const updateScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
  const syncMarkers = () => { updateIndicator(true); updatePill(true); };
  window.addEventListener('scroll', updateScroll, {passive:true});
  window.addEventListener('resize', syncMarkers);
  document.fonts.ready.then(syncMarkers);
  mobile.addEventListener('change', () => {
    pointedTab = blockedTab = null;
    setOpen(null, false, true);
    setDrawer(false);
    syncMarkers();
  });
  updateScroll();

  return {updateIndicator, dismiss(){ dismissMenu(); setDrawer(false); }};
}

const STATIC_ROUTE = document.documentElement.dataset.route || '/';
const staticHref = (path, fragment = '') => STATIC_PREFIX + path.replace(/\/+$/, '') + '/' + fragment;

function redirectLegacy() {
  const legacy = location.hash.slice(1);
  if (!/^\/[^#]/.test(legacy)) return false;
  const hash = legacy.indexOf('#');
  const path = (hash < 0 ? legacy : legacy.slice(0, hash)).replace(/\/+$/, '');
  const target = ALIAS[path]?.[0] || path;
  if (!STATIC_PATHS.includes(target)) return false;
  location.replace(staticHref(target, hash < 0 ? '' : legacy.slice(hash)));
  return true;
}

if (redirectLegacy()) return null;
window.addEventListener('hashchange', redirectLegacy);
const navigation = setupNavigation();
markNav(STATIC_ROUTE);
navigation.updateIndicator();

if (STATIC_ROUTE === '/solutions') {
  const jump = document.querySelector('.hero a[href="' + staticHref('/solutions') + '"]');
  const tiles = document.querySelector('#main .tiles');
  if (jump && tiles) jump.addEventListener('click', e => {
    e.preventDefault();
    const top = tiles.getBoundingClientRect().top + window.scrollY - document.querySelector('header.site').offsetHeight - 28;
    window.scrollTo({top, behavior: window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
  });
}


// 语言切换（2026-12-13）：顶栏按钮指向另一种语言的同一页。
// 预览文件：inferground_官网_vX.html ↔ inferground_官网英文版_vX.html（路由在 # 后面）；
// 发布版：/x/ ↔ /en/x/。浏览器语言与页面语言不符、且没选过语言时，右下角提示一次；
// 例外：从站外直接打开中文首页、浏览器语言里没有中文时，直接换成英文首页（内页、站内回首页、爬虫都不跳）。
(function () {
  const en = document.documentElement.lang.startsWith('en');
  const sw = document.getElementById('langsw');
  if (!sw) return;
  const KEY = 'ig-lang';
  const remember = v => { try { localStorage.setItem(KEY, v); } catch (e) {} };
  let first = true;
  try { first = !sessionStorage.getItem('ig-seen'); sessionStorage.setItem('ig-seen', '1'); } catch (e) {}
  const altPath = sw.getAttribute('href');
  const altHref = () => altPath + location.hash;
  const links = [sw];
  const sync = () => links.forEach(a => { a.href = altHref(); });
  sync();
  addEventListener('hashchange', sync);
  sw.addEventListener('click', () => remember(en ? 'zh' : 'en'));

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  const langs = (navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language || '']).map(x => String(x).toLowerCase());
  const mismatch = en ? (langs[0] || '').startsWith('zh') : !langs.some(x => x.startsWith('zh'));
  if (saved || !mismatch || navigator.webdriver || /GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|Bytespider|CCBot|Applebot|Meta-ExternalAgent|Diffbot|YouBot|cohere-ai|DeepSeek|Kimi|Baidu|Sogou|360Spider|YisouSpider|bot|crawl|spider|slurp|headless|lighthouse|inspectiontool/i.test(navigator.userAgent)) return;
  const home = STATIC_ROUTE === '/';
  let external = true;
  try { external = !document.referrer || new URL(document.referrer).origin !== location.origin; } catch (e) {}
  if (!en && home && first && external) { location.replace(altHref()); return; }
  const t = en
    ? {lang: 'zh-CN', text: '本网站有中文版。', go: '切换到中文', close: '关闭'}
    : {lang: 'en', text: 'This site is also available in English.', go: 'Switch to English', close: 'Close'};
  const tip = document.createElement('div');
  tip.className = 'lang-tip';
  tip.lang = t.lang;
  tip.setAttribute('role', 'region');
  tip.setAttribute('aria-label', t.text);
  tip.innerHTML = '<p>' + t.text + '</p><a class="btn pri sm" href="' + sw.href + '">' + t.go + '</a>' +
    '<button type="button" class="lang-tip-x" aria-label="' + t.close + '"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>';
  const go = tip.querySelector('a');
  links.push(go);
  go.addEventListener('click', () => remember(en ? 'zh' : 'en'));
  tip.querySelector('button').addEventListener('click', () => { remember(en ? 'en' : 'zh'); tip.remove(); });
  document.body.appendChild(tip);
})();

return navigation;
})();
