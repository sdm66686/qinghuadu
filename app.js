/* 青花渡 · The Cobalt Crossing — prototype interaction layer
   47 open-access objects from The Met and the Cleveland Museum of Art.
   All data and images are local; no external API is needed at runtime. */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const STORAGE_KEY = 'qinghuadu_record_v2';
  const PAGE_SIZE = 12;
  const regionList = [
    { key: 'all', label: '全部' },
    { key: 'china', label: '中国' },
    { key: 'japan', label: '日本' },
    { key: 'korea', label: '朝鲜半岛' },
    { key: 'vietnam', label: '越南' },
    { key: 'europe', label: '欧洲' },
    { key: 'islamic', label: '伊斯兰世界' }
  ];
  const typeOrder = ['盘碟', '碗杯', '瓶壶', '罐', '其他'];
  const params = new URLSearchParams(window.location.search);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const LAB_SOURCES = {
    sumali: {
      label: '苏麻离青', hint: '进口钴料：高铁、低锰，常呈深蓝与铁锈斑。',
      hue: 212, sat: 74, light: 32, spots: 0.78
    },
    pingdeng: {
      label: '平等青', hint: '国产钴料：色调相对柔和，青中泛灰。',
      hue: 210, sat: 39, light: 46, spots: 0.05
    },
    oxide: {
      label: '氧化钴', hint: '近现代工业钴料：发色明艳、均匀。',
      hue: 217, sat: 92, light: 39, spots: 0
    }
  };
  const ATMOSPHERES = {
    reduce: { label: '还原气氛', short: '还原' },
    oxidize: { label: '氧化气氛', short: '氧化' }
  };

  const state = {
    objects: [],
    objectById: new Map(),
    motifs: [],
    motifByKey: new Map(),
    motifCounts: new Map(),
    motifPairs: new Map(),
    routes: null,
    meta: null,
    archive: {
      query: '', region: 'all', century: 'all', type: 'all',
      motif: null, savedOnly: false, range: null, page: 1
    },
    motifKey: null,
    routeIndex: 0,
    lab: {
      source: 'sumali', concentration: 3, temperature: 1300,
      atmosphere: 'reduce', fired: false, saved: false, firing: false, runId: 0, result: null
    }
  };
  let record = emptyRecord();
  let recordTab = 'objects';
  let recordLastFocus = null;
  let detailLastFocus = null;
  let detailCurrentId = null;
  let compareLastFocus = null;
  let routeMap = null;
  let routeMapLoading = false;
  let labRunId = 0;

  // ------------------------------------------------------------
  // small helpers
  // ------------------------------------------------------------
  const htmlEscape = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const pad = (n) => String(n).padStart(2, '0');
  const debounce = (fn, ms = 140) => {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  };
  const isoDate = (date = new Date()) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  function emptyRecord() {
    return { objects: [], kilns: [], motifs: [], compare: [] };
  }

  function loadJson(url) {
    return fetch(url, { cache: 'no-store' }).then(response => {
      if (!response.ok) throw new Error(`${url} :: HTTP ${response.status}`);
      return response.json();
    });
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }

  function showToast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function syncScrollLock() {
    const hasOverlay = !!$('.overlay.is-open') || !!$('.mobile-menu.is-open');
    document.body.classList.toggle('no-scroll', hasOverlay);
  }

  function setHtml(id, markup) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = markup;
  }

  // ------------------------------------------------------------
  // header, navigation, mobile menu
  // ------------------------------------------------------------
  function initHeader() {
    const header = $('#siteHeader');
    const progress = $('#scrollProgress');
    if (!header) return;
    const navLinks = new Map($$('.desktop-nav a[data-nav]').map(a => [a.dataset.nav, a]));
    const sectionEls = ['kiln', 'motifs', 'routes', 'archive', 'record', 'method']
      .map(id => document.getElementById(id))
      .filter(Boolean);
    let raf = 0;

    const paint = () => {
      const y = window.scrollY || window.pageYOffset || 0;
      header.classList.toggle('is-scrolled', y > 24);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress) {
        const p = max > 0 ? clamp(y / max, 0, 1) : 0;
        progress.style.transform = `scaleX(${p})`;
      }
      const probe = y + window.innerHeight * 0.34;
      let current = null;
      sectionEls.forEach(section => {
        const top = section.getBoundingClientRect().top + y;
        if (top <= probe) current = section.id;
      });
      navLinks.forEach((link, id) => link.classList.toggle('is-active', id === current));
    };
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; paint(); });
    };
    paint();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  function initMobileMenu() {
    const menu = $('#mobileMenu');
    const toggle = $('#menuToggle');
    const closeButton = $('#menuClose');
    if (!menu || !toggle) return;
    let lastFocus = null;

    const open = () => {
      lastFocus = document.activeElement && document.activeElement !== document.body
        ? document.activeElement
        : toggle;
      menu.classList.add('is-open');
      menu.setAttribute('aria-hidden', 'false');
      toggle.setAttribute('aria-expanded', 'true');
      syncScrollLock();
      setTimeout(() => closeButton?.focus(), 60);
    };
    const close = () => {
      if (!menu.classList.contains('is-open')) return;
      menu.classList.remove('is-open');
      menu.setAttribute('aria-hidden', 'true');
      toggle.setAttribute('aria-expanded', 'false');
      syncScrollLock();
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    };
    toggle.addEventListener('click', () => menu.classList.contains('is-open') ? close() : open());
    closeButton?.addEventListener('click', close);
    $$('#mobileMenu a').forEach(a => a.addEventListener('click', close));
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1050 && menu.classList.contains('is-open')) close();
    });
  }

  function handleGlobalKey(event) {
    if (event.key !== 'Escape') return;
    if ($('#compareModal')?.classList.contains('is-open')) {
      event.preventDefault(); closeCompare(); return;
    }
    if ($('#detailModal')?.classList.contains('is-open')) {
      event.preventDefault(); closeDetail(); return;
    }
    if ($('#recordOverlay')?.classList.contains('is-open')) {
      event.preventDefault(); closeRecord(); return;
    }
    if ($('#mobileMenu')?.classList.contains('is-open')) {
      event.preventDefault(); closeMobileMenuFromKey();
    }
  }

  function initFocusTrap() {
    document.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const container = $('#compareModal')?.classList.contains('is-open')
        ? $('#compareModal .modal-card')
        : $('#detailModal')?.classList.contains('is-open')
          ? $('#detailModal .modal-card')
          : $('#recordOverlay')?.classList.contains('is-open')
            ? $('#recordOverlay .record-drawer')
            : $('#mobileMenu')?.classList.contains('is-open')
              ? $('#mobileMenu')
              : null;
      if (!container) return;
      const focusable = $$('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])', container)
        .filter(element => {
          if (element.hidden) return false;
          const style = window.getComputedStyle(element);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          const rect = element.getBoundingClientRect();
          return rect.width > 0 || rect.height > 0;
        });
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeInside = container.contains(document.activeElement);
      if (event.shiftKey) {
        if (!activeInside || document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!activeInside || document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  function closeMobileMenuFromKey() {
    const menu = $('#mobileMenu');
    const toggle = $('#menuToggle');
    if (!menu || !menu.classList.contains('is-open')) return;
    menu.classList.remove('is-open');
    menu.setAttribute('aria-hidden', 'true');
    toggle?.setAttribute('aria-expanded', 'false');
    syncScrollLock();
    toggle?.focus();
  }

  // ------------------------------------------------------------
  // record storage and overlays
  // ------------------------------------------------------------
  function loadRecord() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (error) {
      console.warn('record storage unavailable', error);
    }
    const next = emptyRecord();
    if (!raw || typeof raw !== 'object') return next;

    const seenObjects = new Set();
    (Array.isArray(raw.objects) ? raw.objects : []).forEach(item => {
      if (!item || !item.id || seenObjects.has(item.id) || !getObject(item.id)) return;
      seenObjects.add(item.id);
      next.objects.push({
        id: item.id,
        note: typeof item.note === 'string' ? item.note : '',
        addedAt: item.addedAt || new Date().toISOString()
      });
    });

    const seenKilns = new Set();
    (Array.isArray(raw.kilns) ? raw.kilns : []).forEach(item => {
      if (!item || !item.id || seenKilns.has(item.id)) return;
      seenKilns.add(item.id);
      next.kilns.push(item);
    });

    const seenMotifs = new Set();
    (Array.isArray(raw.motifs) ? raw.motifs : []).forEach(item => {
      if (!item || !item.key || seenMotifs.has(item.key) || !state.motifByKey.has(item.key)) return;
      seenMotifs.add(item.key);
      next.motifs.push({
        key: item.key,
        note: typeof item.note === 'string' ? item.note : '',
        addedAt: item.addedAt || new Date().toISOString()
      });
    });

    const savedIds = new Set(next.objects.map(item => item.id));
    next.compare = (Array.isArray(raw.compare) ? raw.compare : [])
      .filter(id => savedIds.has(id))
      .slice(0, 3);
    return next;
  }

  function persistRecord() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (error) {
      console.warn('record storage unavailable', error);
      showToast('浏览器无法保存瓷录；本次更改只保留在当前页面');
    }
  }

  function getObject(id) {
    return state.objectById.get(String(id));
  }
  function getMotif(key) {
    return state.motifByKey.get(key);
  }
  function isObjectSaved(id) {
    return record.objects.some(item => item.id === String(id));
  }
  function isMotifSaved(key) {
    return record.motifs.some(item => item.key === key);
  }
  function totalRecordItems() {
    return record.objects.length + record.kilns.length + record.motifs.length;
  }
  function compareIds() {
    return record.compare
      .filter(id => isObjectSaved(id))
      .slice(0, 3);
  }

  function updateRecordBadges() {
    const total = totalRecordItems();
    const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = String(value); };
    setText('headerRecordCount', total);
    setText('recordDrawerCount', total);
    setText('tabCountObjects', record.objects.length);
    setText('tabCountKilns', record.kilns.length);
    setText('tabCountMotifs', record.motifs.length);
    setText('recordOverviewObjects', record.objects.length);
    setText('recordOverviewKilns', record.kilns.length);
    setText('recordOverviewMotifs', record.motifs.length);
    setText('recordCompareCount', compareIds().length);

    const compareButton = $('#recordCompare');
    if (compareButton) compareButton.disabled = compareIds().length < 2;
    const compareRow = $('#recordCompareRow');
    if (compareRow) compareRow.classList.toggle('is-hidden', recordTab !== 'objects');
    const exportButton = $('#recordExport');
    const clearButton = $('#recordClear');
    if (exportButton) exportButton.disabled = total === 0;
    if (clearButton) clearButton.disabled = total === 0;
  }

  function syncSaveControls() {
    $$('.object-save').forEach(button => {
      const id = button.dataset.saveObject;
      const saved = isObjectSaved(id);
      const object = getObject(id);
      button.classList.toggle('is-saved', saved);
      button.setAttribute('aria-pressed', saved ? 'true' : 'false');
      button.textContent = saved ? '✓ 已藏' : '＋ 收藏';
      button.setAttribute('aria-label', saved
        ? `取消收藏《${object?.titleZh || object?.title || ''}》`
        : `收藏《${object?.titleZh || object?.title || ''}》`);
    });
    updateDetailSaveButton();
    updateMotifSaveButton();
    updateRecordBadges();
  }

  function updateDetailSaveButton() {
    const button = $('#detailSaveBtn');
    if (!button || !detailCurrentId) return;
    const saved = isObjectSaved(detailCurrentId);
    button.textContent = saved ? '已收进 · 点击移除' : '收进我的瓷录';
    button.setAttribute('aria-pressed', saved ? 'true' : 'false');
  }

  function updateMotifSaveButton() {
    const button = $('#motifSaveButton');
    if (!button || !state.motifKey) return;
    const saved = isMotifSaved(state.motifKey);
    button.textContent = saved ? '已收藏 · 点击移除' : '收藏这个纹样';
    button.setAttribute('aria-pressed', saved ? 'true' : 'false');
  }

  function openRecord(tab = recordTab, opener = null) {
    recordTab = tab || 'objects';
    recordLastFocus = opener || document.activeElement;
    renderRecordWindow();
    const overlay = $('#recordOverlay');
    if (!overlay) return;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    syncScrollLock();
    setTimeout(() => $('#recordClose')?.focus(), 80);
  }

  function closeRecord() {
    const overlay = $('#recordOverlay');
    if (!overlay || !overlay.classList.contains('is-open')) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    syncScrollLock();
    if (recordLastFocus && document.contains(recordLastFocus)) recordLastFocus.focus();
  }

  function renderRecordWindow() {
    $$('.record-tab').forEach(button => {
      const active = button.dataset.recordTab === recordTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderRecordBody();
    updateRecordBadges();
    syncSaveControls();
  }

  function recordEmptyMarkup(kind) {
    const text = {
      objects: ['还没有器物', '打开图鉴，点一张器物卡片上的「＋ 收藏」，它会出现在这里。'],
      kilns: ['还没有烧成卡', '去窑火实验室调一组参数，入窑之后把烧成卡收进来。'],
      motifs: ['还没有纹样', '在纹样星图里点一颗星，把它收进自己的瓷录。']
    }[kind];
    return `<div class="record-empty"><b>${text[0]}</b><p>${text[1]}</p></div>`;
  }

  function recordObjectMarkup(item) {
    const object = getObject(item.id);
    if (!object) return '';
    const checked = record.compare.includes(item.id);
    return `<article class="record-card" data-record-card="${htmlEscape(item.id)}">
      <div class="record-card-media" style="--card-bg:${htmlEscape(object.bgColor)}"><img loading="lazy" src="${htmlEscape(object.imageSmall)}" alt=""></div>
      <div class="record-card-body">
        <p class="record-card-meta"><span>${htmlEscape(object.regionZh)}</span><span>${htmlEscape(object.typeGroup)}</span></p>
        <h3 class="record-card-title">${htmlEscape(object.titleZh || object.title)}</h3>
        <p class="record-card-sub">${htmlEscape(object.title)} · ${htmlEscape(object.periodZh)}</p>
        <textarea class="record-note" rows="2" data-note-object="${htmlEscape(item.id)}" placeholder="写一句你的观察…" aria-label="为${htmlEscape(object.titleZh || object.title)}写一句观察">${htmlEscape(item.note || '')}</textarea>
        <div class="record-card-controls">
          <label class="record-check"><input type="checkbox" data-compare-object="${htmlEscape(item.id)}" ${checked ? 'checked' : ''}> 并置</label>
          <button class="record-remove" type="button" data-remove-object="${htmlEscape(item.id)}">移除</button>
        </div>
      </div>
    </article>`;
  }

  function recordKilnMarkup(card) {
    const style = `--disc-light:${htmlEscape(card.bodyLight || '#fbf8f1')};--disc-cobalt:${htmlEscape(card.cobaltColor || '#164889')}`;
    return `<article class="record-card" data-record-card="${htmlEscape(card.id)}">
      <div class="record-kiln-disc" style="${style}"><span>${htmlEscape(card.temperature)}°</span></div>
      <div class="record-card-body">
        <p class="record-card-meta"><span>烧成卡</span><span>${htmlEscape(card.sourceLabel)}</span></p>
        <h3 class="record-card-title">${htmlEscape(card.sourceLabel)} · ${htmlEscape(card.temperature)}°C</h3>
        <p class="record-kiln-line">${htmlEscape(card.atmosphereLabel)} · 钴料浓度 ${htmlEscape(card.concentration)}</p>
        <p class="record-kiln-line">发色：${htmlEscape(card.colorText)}<br>成瓷：${htmlEscape(card.bodyText)}<br>${htmlEscape(card.noteText)}</p>
        <div class="record-card-controls"><span></span><button class="record-remove" type="button" data-remove-kiln="${htmlEscape(card.id)}">移除</button></div>
      </div>
    </article>`;
  }

  function recordMotifMarkup(item) {
    const motif = getMotif(item.key);
    if (!motif) return '';
    const count = state.motifCounts.get(item.key) || 0;
    return `<article class="record-card" data-record-card="${htmlEscape(item.key)}">
      <div class="record-motif-disc" aria-hidden="true">${htmlEscape(motif.zh)}</div>
      <div class="record-card-body">
        <p class="record-card-meta"><span>纹样工作标签</span><span>${htmlEscape(motif.en)}</span></p>
        <h3 class="record-card-title">${htmlEscape(motif.zh)}</h3>
        <p class="record-card-sub">被标记于 ${count} 件器物</p>
        <textarea class="record-note" rows="2" data-note-motif="${htmlEscape(item.key)}" placeholder="写一句为什么收下它…" aria-label="为${htmlEscape(motif.zh)}写一句观察">${htmlEscape(item.note || '')}</textarea>
        <div class="record-card-controls"><span></span><button class="record-remove" type="button" data-remove-motif="${htmlEscape(item.key)}">移除</button></div>
      </div>
    </article>`;
  }

  function renderRecordBody() {
    const body = $('#recordBody');
    if (!body) return;
    if (recordTab === 'objects') {
      const items = [...record.objects].sort((a, b) => new Date(b.addedAt || 0) - new Date(a.addedAt || 0));
      body.innerHTML = items.length ? items.map(recordObjectMarkup).join('') : recordEmptyMarkup('objects');
    } else if (recordTab === 'kilns') {
      const items = [...record.kilns].sort((a, b) => new Date(b.addedAt || 0) - new Date(a.addedAt || 0));
      body.innerHTML = items.length ? items.map(recordKilnMarkup).join('') : recordEmptyMarkup('kilns');
    } else {
      const items = [...record.motifs].sort((a, b) => new Date(b.addedAt || 0) - new Date(a.addedAt || 0));
      body.innerHTML = items.length ? items.map(recordMotifMarkup).join('') : recordEmptyMarkup('motifs');
    }
  }

  function toggleObject(id) {
    const object = getObject(id);
    if (!object) return;
    const saved = isObjectSaved(id);
    if (saved) {
      record.objects = record.objects.filter(item => item.id !== String(id));
      record.compare = record.compare.filter(itemId => itemId !== String(id));
      showToast('已从我的瓷录移除');
    } else {
      record.objects.push({ id: String(id), note: '', addedAt: new Date().toISOString() });
      showToast('已收进我的瓷录');
    }
    persistRecord();
    syncSaveControls();
    if (recordTab === 'objects' && $('#recordOverlay')?.classList.contains('is-open')) renderRecordBody();
    if (state.archive.savedOnly && typeof renderArchive === 'function') renderArchive();
    updateRecordBadges();
  }

  function removeObjectFromRecord(id) {
    record.objects = record.objects.filter(item => item.id !== String(id));
    record.compare = record.compare.filter(itemId => itemId !== String(id));
    persistRecord();
    if (detailCurrentId === String(id)) updateDetailSaveButton();
    if (state.archive.savedOnly && typeof renderArchive === 'function') renderArchive();
    renderRecordWindow();
    syncSaveControls();
  }

  function removeKilnFromRecord(id) {
    record.kilns = record.kilns.filter(item => String(item.id) !== String(id));
    persistRecord();
    renderRecordWindow();
  }

  function toggleMotif(key) {
    if (!getMotif(key)) return;
    if (isMotifSaved(key)) {
      record.motifs = record.motifs.filter(item => item.key !== key);
      showToast('已从我的瓷录移除');
    } else {
      record.motifs.push({ key, note: '', addedAt: new Date().toISOString() });
      showToast('已收进我的瓷录');
    }
    persistRecord();
    updateMotifSaveButton();
    updateRecordBadges();
    if (recordTab === 'motifs' && $('#recordOverlay')?.classList.contains('is-open')) renderRecordBody();
  }

  function removeMotifFromRecord(key) {
    record.motifs = record.motifs.filter(item => item.key !== key);
    persistRecord();
    renderRecordWindow();
    updateMotifSaveButton();
  }

  function openCompare(opener = null) {
    const ids = compareIds();
    if (ids.length < 2) {
      showToast('请先勾选 2—3 件器物');
      return;
    }
    const grid = $('#compareGrid');
    if (!grid) return;
    grid.style.setProperty('--compare-cols', String(ids.length));
    grid.innerHTML = ids.map(id => {
      const object = getObject(id);
      if (!object) return '';
      const noteItem = record.objects.find(item => item.id === id);
      const motifNames = object.motifKeys.map(key => getMotif(key)?.zh || key).join('、');
      return `<article class="compare-item">
        <div class="compare-item-image" style="--card-bg:${htmlEscape(object.bgColor)}"><img loading="lazy" src="${htmlEscape(object.image)}" alt="${htmlEscape(object.titleZh || object.title)}"></div>
        <h3>${htmlEscape(object.titleZh || object.title)}</h3>
        <p class="compare-en">${htmlEscape(object.title)}</p>
        <p><b>年代：</b>${htmlEscape(object.periodZh)}</p>
        <p><b>文化—地域：</b>${htmlEscape(object.regionZh)}${object.siteZh ? ` · ${htmlEscape(object.siteZh)}` : ''}</p>
        <p><b>材质 / 工艺：</b>${htmlEscape(object.medium)}</p>
        <p><b>纹样标签：</b>${htmlEscape(motifNames)}</p>
        <p><b>馆藏机构：</b>${htmlEscape(object.sourceName)}</p>
        <div class="compare-note">${noteItem?.note ? htmlEscape(noteItem.note) : '尚未写下观察。'}</div>
        <a class="compare-link" href="${htmlEscape(object.sourceUrl)}" target="_blank" rel="noreferrer">查看馆方记录 ↗</a>
      </article>`;
    }).join('');
    compareLastFocus = opener || document.activeElement;
    const overlay = $('#compareModal');
    if (!overlay) return;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    syncScrollLock();
    setTimeout(() => $('#compareClose')?.focus(), 70);
  }

  function closeCompare() {
    const overlay = $('#compareModal');
    if (!overlay || !overlay.classList.contains('is-open')) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    syncScrollLock();
    if (compareLastFocus && document.contains(compareLastFocus)) compareLastFocus.focus();
  }

  // ------------------------------------------------------------
  // object detail modal
  // ------------------------------------------------------------
  function detailRow(label, value) {
    if (!value) return '';
    return `<div class="detail-meta-row"><dt>${htmlEscape(label)}</dt><dd>${htmlEscape(value)}</dd></div>`;
  }

  function detailMarkup(object) {
    const motifButtons = object.motifKeys.map(key => getMotif(key)).filter(Boolean)
      .map(motif => `<button class="detail-tag" type="button" data-detail-motif="${htmlEscape(motif.key)}" title="在纹样星图中查看">${htmlEscape(motif.zh)} · ${htmlEscape(motif.en)}</button>`).join('');
    const rows = [
      detailRow('馆方年代', object.dateDisplay),
      detailRow('项目分期', object.periodZh),
      detailRow('文化 / 地域', object.cultureRaw || object.countryZh),
      detailRow('生产地', object.siteZh),
      detailRow('国家 / 区域（项目）', object.countryZh),
      detailRow('材质 / 工艺', object.medium),
      detailRow('尺寸', object.dimensions),
      detailRow('作者 / 工坊', object.maker),
      detailRow('馆藏机构', object.sourceName),
      detailRow('登录号', object.accession),
      detailRow('来源记录', object.creditLine),
      detailRow('图像授权', object.license)
    ].filter(Boolean).join('');
    const saved = isObjectSaved(object.id);
    return `<div class="detail-media" style="--detail-bg:${htmlEscape(object.bgColor)}"><img src="${htmlEscape(object.image)}" alt="${htmlEscape(object.titleZh || object.title)}"></div>
      <div class="detail-info">
        <p class="detail-kicker">${htmlEscape(object.regionZh)} · ${htmlEscape(object.centuryLabel)} · ${htmlEscape(object.typeGroup)}</p>
        <h2 class="detail-title-zh" id="detailTitle">${htmlEscape(object.titleZh || object.title)}</h2>
        <p class="detail-title-en">${htmlEscape(object.title)}</p>
        <p class="detail-description">馆方标题与原始记录保留原文；中文题名和纹样标签为项目译写或视觉工作标签。</p>
        <dl class="detail-meta">${rows}</dl>
        <div class="detail-tags">${motifButtons}</div>
        <div class="detail-actions">
          <button class="button button-cobalt button-small" id="detailSaveBtn" type="button" aria-pressed="${saved ? 'true' : 'false'}">${saved ? '已收进 · 点击移除' : '收进我的瓷录'}</button>
          <a class="detail-link" href="${htmlEscape(object.sourceUrl)}" target="_blank" rel="noreferrer">查看馆方页面 ↗</a>
        </div>
        <p class="detail-credit">图像：${htmlEscape(object.imageCredit)} · ${htmlEscape(object.license)}</p>
      </div>`;
  }

  function openDetail(id, opener = null) {
    const object = getObject(id);
    if (!object) { showToast('这件器物暂时不在当前数据中'); return; }
    const modal = $('#detailModal');
    if (!modal) return;
    if (!modal.classList.contains('is-open')) detailLastFocus = opener || document.activeElement;
    detailCurrentId = String(id);
    setHtml('detailContent', detailMarkup(object));
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    syncScrollLock();
    $('#detailSaveBtn')?.addEventListener('click', () => {
      toggleObject(id);
      updateDetailSaveButton();
    });
    $$('#detailContent [data-detail-motif]').forEach(button => {
      button.addEventListener('click', () => {
        const key = button.dataset.detailMotif;
        closeDetail();
        selectMotif(key, false);
        $('#motifs')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      });
    });
    setTimeout(() => $('#detailClose')?.focus(), 70);
  }

  function closeDetail() {
    const modal = $('#detailModal');
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    detailCurrentId = null;
    syncScrollLock();
    if (detailLastFocus && document.contains(detailLastFocus)) detailLastFocus.focus();
  }

  // ------------------------------------------------------------
  // hero + kiln lab
  // ------------------------------------------------------------
  function initHero() {
    const count = $('#heroSampleCount');
    const museumCount = $('#heroMuseumCount');
    if (count) count.textContent = String(state.objects.length);
    if (museumCount) museumCount.textContent = String(new Set(state.objects.map(o => o.sourceName)).size);
    const openHeroObject = event => openDetail('met-39638', event?.currentTarget);
    $('#heroPlateButton')?.addEventListener('click', openHeroObject);
    $('#heroPlateLink')?.addEventListener('click', openHeroObject);
  }

  function computeLabResult() {
    const source = LAB_SOURCES[state.lab.source];
    const concentration = state.lab.concentration;
    const temperature = state.lab.temperature;
    const atmosphere = state.lab.atmosphere;
    let sat = source.sat * (0.70 + concentration * 0.09);
    let light = source.light * (1.08 - concentration * 0.025);

    if (atmosphere === 'reduce') {
      sat *= 1.08; light *= 0.92;
    } else {
      sat *= 0.68; light *= 1.08;
    }

    let band;
    if (temperature < 1270) {
      sat *= 0.62; light *= 1.15; band = 'low';
    } else if (temperature <= 1320) {
      sat *= 0.98; light *= 1.0; band = 'good';
    } else {
      sat *= 1.0; light *= 0.92; band = 'high';
    }
    sat = clamp(sat, 0, 100);
    light = clamp(light, 8, 86);
    const cobaltColor = hslToHex(source.hue, sat, light);
    const ironOpacity = clamp(source.spots * (0.30 + concentration * 0.14) * (band === 'low' ? 0.7 : 1), 0, 1);

    let palette;
    if (band === 'low') {
      palette = { light: '#f0eadc', body: '#e7dfd0', shadow: '#c9bca7', edge: '#d8cdbb' };
    } else if (band === 'high') {
      palette = { light: '#fcf4e6', body: '#f0e5d2', shadow: '#c5b198', edge: '#d5c2a9' };
    } else {
      palette = { light: '#fbf8f1', body: '#f2eee4', shadow: '#c5bdae', edge: '#d8d1c2' };
    }

    const colorWord = concentration <= 2 ? '偏淡' : concentration >= 4 ? '浓郁' : '适中';
    const sourceWord = {
      sumali: `深蓝调，发色${colorWord}`,
      pingdeng: `青灰调，发色${colorWord}`,
      oxide: `明快的蓝调，发色${colorWord}`
    }[state.lab.source];
    const ironNote = source.spots > 0 && concentration >= 3 && band !== 'low' ? '，局部可见铁锈斑' : '';
    const colorText = `${sourceWord}${ironNote}`;
    const bodyText = {
      low: '胎体欠火，釉面光泽不足',
      good: '胎釉结合良好',
      high: '有过火与变形风险'
    }[band];
    const noteText = atmosphere === 'reduce'
      ? (band === 'good' ? '还原气氛使蓝色更沉静' : '气氛偏还原；仍需控制温度')
      : '氧化气氛让蓝色更灰、更浅';
    const statusText = state.lab.firing
      ? '烧成中……'
      : state.lab.fired
        ? (state.lab.saved ? '已烧成 · 已收进瓷录' : '已烧成')
        : '尚未入窑';
    const captionText = state.lab.firing
      ? '窑室升温中，观察钴蓝在釉下的变化……'
      : state.lab.fired
        ? (state.lab.saved
          ? '烧成卡已收进我的瓷录。可以继续调整参数，再烧一张。'
          : '烧成卡已生成。真实烧成还受胎土、釉层、窑室与冷却方式影响。')
        : '当前是参数预览；点击“入窑”生成一张烧成卡。';
    return {
      sourceKey: state.lab.source,
      sourceLabel: source.label,
      concentration,
      temperature,
      atmosphere,
      atmosphereLabel: ATMOSPHERES[atmosphere].label,
      cobaltColor,
      ironOpacity,
      palette,
      colorText,
      bodyText,
      noteText,
      statusText,
      captionText,
      band
    };
  }

  function applyLabToDom(result) {
    const display = $('#kilnDisplay');
    if (display) {
      display.style.setProperty('--lab-cobalt', result.cobaltColor);
      display.style.setProperty('--lab-body-light', result.palette.light);
      display.style.setProperty('--lab-body', result.palette.body);
      display.style.setProperty('--lab-body-edge', result.palette.edge);
      display.style.setProperty('--lab-body-shadow', result.palette.shadow);
      display.style.setProperty('--lab-iron-opacity', String(result.ironOpacity));
    }
    const set = (selector, text) => { const el = $(selector); if (el) el.textContent = text; };
    set('#labStageCaption', `${result.sourceLabel} · ${ATMOSPHERES[result.atmosphere].short}气氛 · ${result.temperature}°C`);
    set('#kilnStatus', result.statusText);
    set('#kilnColorText', result.colorText);
    set('#kilnBodyText', result.bodyText);
    set('#kilnNoteText', result.noteText);
    set('#kilnResultCaption', result.captionText);
    const status = $('.result-status');
    if (status) {
      status.classList.toggle('is-fired', state.lab.fired);
      status.classList.toggle('is-ready', state.lab.firing);
    }
    const saveButton = $('#saveKiln');
    if (saveButton) {
      saveButton.disabled = !state.lab.fired || state.lab.saved || state.lab.firing;
      saveButton.textContent = state.lab.saved ? '已收进 ✓' : '收进我的瓷录';
    }
    const fireButton = $('#fireKiln');
    if (fireButton) {
      fireButton.disabled = state.lab.firing;
      fireButton.textContent = state.lab.firing ? '烧成中…' : '入窑 →';
    }
  }

  function resetLabAfterChange() {
    state.lab.runId++;
    labRunId = state.lab.runId;
    state.lab.fired = false;
    state.lab.saved = false;
    state.lab.firing = false;
    $('#kilnDisplay')?.classList.remove('is-firing');
  }

  function renderLab() {
    const result = computeLabResult();
    state.lab.result = result;
    applyLabToDom(result);
    const sourceValue = $('#concentrationValue');
    if (sourceValue) {
      const labels = ['低', '偏低', '中等', '偏高', '高'];
      sourceValue.textContent = `${labels[state.lab.concentration - 1] || ''} · ${state.lab.concentration}`;
    }
    const temperatureValue = $('#temperatureValue');
    if (temperatureValue) temperatureValue.textContent = `${state.lab.temperature}°C`;
    const sourceHint = $('#cobaltHint');
    if (sourceHint) sourceHint.textContent = LAB_SOURCES[state.lab.source].hint;
    $$('#cobaltSourceGroup .seg').forEach(button => {
      const active = button.dataset.source === state.lab.source;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    $$('#atmosphereGroup .seg').forEach(button => {
      const active = button.dataset.atmosphere === state.lab.atmosphere;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const sourceInput = $('#cobaltConcentration');
    if (sourceInput) sourceInput.value = String(state.lab.concentration);
    const tempInput = $('#kilnTemperature');
    if (tempInput) tempInput.value = String(state.lab.temperature);
  }

  function initKiln() {
    if (!$('#labPlate')) return;
    $('#cobaltSourceGroup')?.addEventListener('click', event => {
      const button = event.target.closest('[data-source]');
      if (!button || button.dataset.source === state.lab.source) return;
      state.lab.source = button.dataset.source;
      resetLabAfterChange();
      renderLab();
    });
    $('#atmosphereGroup')?.addEventListener('click', event => {
      const button = event.target.closest('[data-atmosphere]');
      if (!button || button.dataset.atmosphere === state.lab.atmosphere) return;
      state.lab.atmosphere = button.dataset.atmosphere;
      resetLabAfterChange();
      renderLab();
    });
    $('#cobaltConcentration')?.addEventListener('input', event => {
      state.lab.concentration = Number(event.target.value);
      resetLabAfterChange();
      renderLab();
    });
    $('#kilnTemperature')?.addEventListener('input', event => {
      state.lab.temperature = Number(event.target.value);
      resetLabAfterChange();
      renderLab();
    });
    $('#fireKiln')?.addEventListener('click', () => {
      if (state.lab.firing) return;
      resetLabAfterChange();
      const run = ++state.lab.runId;
      labRunId = run;
      state.lab.firing = true;
      renderLab();
      $('#kilnDisplay')?.classList.add('is-firing');
      setTimeout(() => {
        if (state.lab.runId !== labRunId) return;
        state.lab.firing = false;
        state.lab.fired = true;
        $('#kilnDisplay')?.classList.remove('is-firing');
        renderLab();
        showToast('烧成卡已生成，可以收进我的瓷录');
      }, reducedMotion ? 80 : 820);
    });
    $('#saveKiln')?.addEventListener('click', () => {
      if (!state.lab.fired || state.lab.saved || state.lab.firing) return;
      const result = state.lab.result || computeLabResult();
      const card = {
        id: `kiln-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
        sourceKey: result.sourceKey,
        sourceLabel: result.sourceLabel,
        concentration: result.concentration,
        temperature: result.temperature,
        atmosphere: result.atmosphere,
        atmosphereLabel: result.atmosphereLabel,
        colorText: result.colorText,
        bodyText: result.bodyText,
        noteText: result.noteText,
        cobaltColor: result.cobaltColor,
        bodyLight: result.palette.light,
        body: result.palette.body,
        bodyShadow: result.palette.shadow,
        addedAt: new Date().toISOString()
      };
      record.kilns.push(card);
      persistRecord();
      state.lab.saved = true;
      renderLab();
      updateRecordBadges();
      if ($('#recordOverlay')?.classList.contains('is-open') && recordTab === 'kilns') renderRecordBody();
      syncSaveControls();
      showToast('烧成卡已收进我的瓷录');
    });
    renderLab();
  }

  // ------------------------------------------------------------
  // motif constellation
  // ------------------------------------------------------------
  const motifColors = {
    water: '#a9cee9', plant: '#dce7d3', animal: '#c2d9ee',
    narrative: '#d9b5a2', environment: '#aad4e5', order: '#f1eee5'
  };
  const centerMotifKey = 'floral';
  function prepareMotifData() {
    state.motifCounts = new Map(state.motifs.map(m => [m.key, 0]));
    state.motifPairs = new Map();
    state.objects.forEach(object => {
      const keys = [...new Set((object.motifKeys || []).filter(key => state.motifCounts.has(key)))];
      keys.forEach(key => state.motifCounts.set(key, state.motifCounts.get(key) + 1));
      for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
          const pair = [keys[i], keys[j]].sort().join('|');
          state.motifPairs.set(pair, (state.motifPairs.get(pair) || 0) + 1);
        }
      }
    });
  }

  function seededRandom(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function motifGraphMarkup() {
    const random = seededRandom(20261218);
    const width = 1000, height = 660;
    const center = { x: 500, y: 330 };
    const outer = state.motifs
      .filter(m => m.key !== centerMotifKey)
      .sort((a, b) => (state.motifCounts.get(b.key) || 0) - (state.motifCounts.get(a.key) || 0));
    const positions = new Map();
    if (state.motifByKey.has(centerMotifKey)) {
      positions.set(centerMotifKey, { ...center, r: 46, center: true });
    }
    outer.forEach((motif, index) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / outer.length;
      const rx = 390, ry = 252;
      const r = 8 + Math.sqrt(state.motifCounts.get(motif.key) || 0) * 4.0;
      positions.set(motif.key, {
        x: center.x + Math.cos(angle) * rx,
        y: center.y + Math.sin(angle) * ry,
        r, center: false, angle,
        anchor: Math.cos(angle) > 0.25 ? 'start' : Math.cos(angle) < -0.25 ? 'end' : 'middle',
        lx: center.x + Math.cos(angle) * (rx + r + 15),
        ly: center.y + Math.sin(angle) * (ry + r + 15) + (Math.abs(Math.cos(angle)) < 0.25 ? (Math.sin(angle) > 0 ? 16 : -12) : 0)
      });
    });

    const stars = [];
    for (let i = 0; i < 90; i++) {
      stars.push(`<circle cx="${(random() * width).toFixed(1)}" cy="${(random() * height).toFixed(1)}" r="${(0.45 + random() * 1.35).toFixed(2)}" opacity="${(0.15 + random() * 0.48).toFixed(2)}"></circle>`);
    }

    const edgeData = [];
    for (const [pair, count] of state.motifPairs) {
      if (count < 1) continue;
      const [a, b] = pair.split('|');
      if (!positions.has(a) || !positions.has(b)) continue;
      const pa = positions.get(a), pb = positions.get(b);
      const opacity = (0.06 + Math.min(0.18, count * 0.016)).toFixed(3);
      const widthLine = (0.7 + Math.min(1.2, count * 0.14)).toFixed(2);
      edgeData.push(`<line class="motif-edge" data-a="${htmlEscape(a)}" data-b="${htmlEscape(b)}" data-count="${count}" data-base-opacity="${opacity}" data-base-width="${widthLine}" x1="${pa.x.toFixed(1)}" y1="${pa.y.toFixed(1)}" x2="${pb.x.toFixed(1)}" y2="${pb.y.toFixed(1)}" stroke-width="${widthLine}" opacity="${opacity}"></line>`);
    }

    const nodes = state.motifs.map(motif => {
      const pos = positions.get(motif.key);
      if (!pos) return '';
      const count = state.motifCounts.get(motif.key) || 0;
      const fill = motifColors[motif.family] || '#e7e4da';
      const aria = `${motif.zh}，被标记于 ${count} 件器物`;
      if (pos.center) {
        return `<g class="motif-node is-center" data-motif-key="${htmlEscape(motif.key)}" tabindex="0" role="button" aria-label="${htmlEscape(aria)}" aria-pressed="false">
          <circle class="node-core" cx="${pos.x}" cy="${pos.y}" r="${pos.r}" fill="${fill}" stroke="rgba(245,242,232,.82)" stroke-width="1.4"></circle>
          <text class="motif-center-label" x="${pos.x}" y="${pos.y - 6}">${htmlEscape(motif.zh)}</text>
          <text class="motif-center-count" x="${pos.x}" y="${pos.y + 22}">${count} 件</text>
        </g>`;
      }
      return `<g class="motif-node" data-motif-key="${htmlEscape(motif.key)}" tabindex="0" role="button" aria-label="${htmlEscape(aria)}" aria-pressed="false">
        <circle class="node-hit" cx="${pos.x.toFixed(1)}" cy="${pos.y.toFixed(1)}" r="${Math.max(pos.r + 10, 22).toFixed(1)}"></circle>
        <circle class="node-core" cx="${pos.x.toFixed(1)}" cy="${pos.y.toFixed(1)}" r="${pos.r.toFixed(1)}" fill="${fill}"></circle>
        <text class="node-label" x="${pos.lx.toFixed(1)}" y="${pos.ly.toFixed(1)}" text-anchor="${pos.anchor}" dominant-baseline="middle"><tspan class="node-name">${htmlEscape(motif.zh)}</tspan><tspan class="node-count" dx="4">${count}</tspan></text>
      </g>`;
    }).join('');

    return `<defs>
      <filter id="nodeGlow" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="3.2" result="blur"></feGaussianBlur>
        <feMerge><feMergeNode in="blur"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode></feMerge>
      </filter>
    </defs>
    <g class="star-field" fill="#d7e8f6" aria-hidden="true">${stars.join('')}</g>
    <g class="orbit-line" fill="none" stroke="rgba(166,200,230,.10)" stroke-width="1" aria-hidden="true">
      <ellipse cx="500" cy="330" rx="390" ry="252"></ellipse>
      <ellipse cx="500" cy="330" rx="470" ry="306" stroke-dasharray="2 10"></ellipse>
      <ellipse cx="500" cy="330" rx="300" ry="168" stroke="rgba(166,200,230,.07)"></ellipse>
    </g>
    <g class="edge-layer" aria-hidden="true">${edgeData.join('')}</g>
    <g class="node-layer">${nodes}</g>`;
  }

  function motifPanelDefaultMarkup() {
    const top = [...state.motifs].sort((a, b) => (state.motifCounts.get(b.key) || 0) - (state.motifCounts.get(a.key) || 0));
    return `<div class="motif-placeholder">
      <p class="eyebrow">SELECT A MOTIF</p>
      <h3>点一颗星。</h3>
      <p>这些标签来自器物标题与图像观察，不是馆方的纹样分类。最大的星是“花卉”，因为它是范围最宽的标签，而不是因为它最重要。</p>
      <div class="motif-list">${top.map(motif => `<button class="motif-chip" type="button" data-motif-select="${htmlEscape(motif.key)}">${htmlEscape(motif.zh)}<b>${state.motifCounts.get(motif.key) || 0}</b></button>`).join('')}</div>
      <div class="motif-read">
        <span class="motif-related-label">怎样读</span>
        <p>圆的大小表示标签出现的器物数量，不是重要性排名。线是两个标签在同一件器物上共同出现的次数。当前样本中一共有 ${state.motifPairs.size} 组共现关系。</p>
      </div>
    </div>`;
  }

  function motifRelated(key) {
    const related = [];
    for (const [pair, count] of state.motifPairs) {
      const [a, b] = pair.split('|');
      if (a === key) related.push({ key: b, count });
      else if (b === key) related.push({ key: a, count });
    }
    return related.sort((a, b) => b.count - a.count).filter(item => item.count > 0).slice(0, 6);
  }

  function motifPanelSelectedMarkup(key) {
    const motif = getMotif(key);
    if (!motif) return motifPanelDefaultMarkup();
    const count = state.motifCounts.get(key) || 0;
    const related = motifRelated(key);
    const objects = state.objects.filter(object => object.motifKeys.includes(key)).sort((a, b) => a.sortOrder - b.sortOrder);
    const objectMarkup = objects.slice(0, 3).map(object => `<button class="motif-object" type="button" data-motif-object="${htmlEscape(object.id)}">
      <img loading="lazy" src="${htmlEscape(object.imageSmall)}" alt="">
      <span><b>${htmlEscape(object.titleZh || object.title)}</b><small>${htmlEscape(object.periodZh)} · ${htmlEscape(object.sourceShort)}</small></span>
    </button>`).join('');
    const saved = isMotifSaved(key);
    return `<article class="motif-card">
      <div class="motif-card-head">
        <div>
          <p class="motif-en">${htmlEscape(motif.en)}</p>
          <h3>${htmlEscape(motif.zh)}</h3>
        </div>
        <button class="icon-button" type="button" data-motif-clear aria-label="清除纹样选择">×</button>
      </div>
      <div class="motif-count"><b>${count}</b><span>件器物被标为这一工作纹样</span></div>
      <p class="motif-desc">${htmlEscape(motif.description)}</p>
      <div class="motif-related">
        <span class="motif-related-label">与它共同出现</span>
        <div class="motif-list">${related.length ? related.map(item => `<button class="motif-chip" type="button" data-motif-select="${htmlEscape(item.key)}">${htmlEscape(getMotif(item.key)?.zh || item.key)}<b>${item.count}</b></button>`).join('') : '<span class="small-note">在这个样本中没有共同出现的标签。</span>'}</div>
      </div>
      <div class="motif-objects">
        <span class="motif-related-label">样本中的三件</span>
        ${objectMarkup || '<span class="small-note">没有器物。</span>'}
      </div>
      <div class="motif-panel-actions">
        <button class="button button-cobalt button-small" id="motifSaveButton" type="button" aria-pressed="${saved ? 'true' : 'false'}">${saved ? '已收藏 · 点击移除' : '收藏这个纹样'}</button>
        <button class="text-button" id="viewMotifObjects" type="button">在图鉴里看全部 ${count} 件 →</button>
      </div>
      <p class="fineprint">工作标签不是馆方分类。共现只表示同一件器物在本项目中获得了两个标签，不等于历史上的影响关系。</p>
    </article>`;
  }

  function renderMotifPanel() {
    const panel = $('#motifPanel');
    if (!panel) return;
    panel.innerHTML = state.motifKey ? motifPanelSelectedMarkup(state.motifKey) : motifPanelDefaultMarkup();
  }

  function updateMotifMapSelection() {
    const map = $('#motifMap');
    if (!map) return;
    const selected = state.motifKey;
    $$('.motif-node', map).forEach(node => {
      const active = node.dataset.motifKey === selected;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    $$('.motif-edge', map).forEach(edge => {
      const incident = !!selected && (edge.dataset.a === selected || edge.dataset.b === selected);
      const count = Number(edge.dataset.count || 0);
      const baseOpacity = Number(edge.dataset.baseOpacity || 0.06);
      const baseWidth = Number(edge.dataset.baseWidth || 0.7);
      edge.style.opacity = selected ? (incident ? Math.min(0.92, 0.42 + count * 0.055) : 0.035) : baseOpacity;
      edge.style.strokeWidth = selected && incident ? (baseWidth + Math.min(1.6, count * 0.16)) : baseWidth;
      edge.classList.toggle('is-active', incident);
    });
  }

  function selectMotif(key, toggle = false) {
    if (key && !state.motifByKey.has(key)) return;
    state.motifKey = toggle && state.motifKey === key ? null : key;
    updateMotifMapSelection();
    renderMotifPanel();
  }

  function initMotifs() {
    const map = $('#motifMap');
    if (!map) return;
    prepareMotifData();
    map.innerHTML = motifGraphMarkup();
    renderMotifPanel();
    const mapMeta = $('#motifMapMeta');
    if (mapMeta) mapMeta.textContent = `${state.motifs.length} 个标签 · ${state.objects.length} 件器物`;
    map.addEventListener('click', event => {
      const node = event.target.closest('.motif-node');
      if (node) selectMotif(node.dataset.motifKey, true);
    });
    map.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const node = event.target.closest('.motif-node');
      if (!node) return;
      event.preventDefault();
      selectMotif(node.dataset.motifKey, true);
    });
    $('#motifPanel')?.addEventListener('click', event => {
      const clear = event.target.closest('[data-motif-clear]');
      if (clear) { selectMotif(null); return; }
      const chip = event.target.closest('[data-motif-select]');
      if (chip) { selectMotif(chip.dataset.motifSelect, false); return; }
      const objectButton = event.target.closest('[data-motif-object]');
      if (objectButton) { openDetail(objectButton.dataset.motifObject, objectButton); return; }
      if (event.target.closest('#motifSaveButton')) { toggleMotif(state.motifKey); return; }
      if (event.target.closest('#viewMotifObjects')) { applyMotifFilter(state.motifKey); }
    });
  }

  // ------------------------------------------------------------
  // route map
  // ------------------------------------------------------------
  const routeLabelPosition = {
    jingdezhen: 'right', guangzhou: 'left', malacca: 'left', hormuz: 'left',
    goa: 'right', cape: 'right', lisbon: 'left', batavia: 'right',
    amsterdam: 'top', arita: 'right'
  };
  const mobileRouteLabelPosition = {
    jingdezhen: 'top', guangzhou: 'bottom', malacca: 'left', hormuz: 'left',
    goa: 'top', cape: 'right', lisbon: 'left', batavia: 'right',
    amsterdam: 'top', arita: 'top'
  };

  function relatedObjectsForPhase(phase) {
    const [start, end] = phase.years;
    return state.objects
      .filter(object => object.dateBegin != null && object.dateEnd != null && object.dateBegin <= end && object.dateEnd >= start)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function renderRoutePanel(index) {
    const phase = state.routes.phases[index];
    if (!phase) return;
    const related = relatedObjectsForPhase(phase);
    const setText = (selector, text) => { const el = $(selector); if (el) el.textContent = text; };
    setText('#phaseKicker', `PHASE ${pad(index + 1)} · ${phase.label}`);
    setText('#phaseTitle', phase.title);
    setText('#phaseYears', `${phase.label} · ${related.length} 件样本与这一时段有年代交集`);
    setText('#phaseStory', phase.story);
    const phaseObjects = $('#phaseObjects');
    if (phaseObjects) {
      const show = related.slice(0, 3);
      phaseObjects.innerHTML = `<div class="phase-objects-label"><b>这一时期的样本</b><span>不是器物实际路线</span></div>
        ${show.length ? show.map(object => `<button class="phase-object" type="button" data-phase-object="${htmlEscape(object.id)}"><img loading="lazy" src="${htmlEscape(object.imageSmall)}" alt=""><span><b>${htmlEscape(object.titleZh || object.title)}</b><small>${htmlEscape(object.periodZh)} · ${htmlEscape(object.sourceShort)}</small></span></button>`).join('') : '<span class="small-note">这个时段暂时没有样本。</span>'}`;
    }
    const toArchive = $('#phaseToArchive');
    if (toArchive) toArchive.innerHTML = `在图鉴中查看这一时段的 ${related.length} 件样本 <span aria-hidden="true">→</span>`;
  }

  function buildRouteOption(phase) {
    const nodeInfo = state.routes.nodes;
    const small = window.innerWidth < 760;
    const labelPositions = small ? mobileRouteLabelPosition : routeLabelPosition;
    const nodes = phase.nodes.map(id => {
      const node = nodeInfo[id];
      const kindSize = { production: 12, port: 9, destination: 10, waypoint: 7 };
      const colors = {
        production: { color: '#c8664f', border: '#ffe3d4' },
        port: { color: '#e3edf2', border: '#0b2339' },
        destination: { color: '#78b3e6', border: '#e9f4fd' },
        waypoint: { color: '#a6bfd4', border: '#0b2339' }
      };
      const style = colors[node.kind] || colors.port;
      return {
        name: node.zh,
        value: node.coords,
        note: node.note,
        symbol: 'circle',
        symbolSize: kindSize[node.kind] || 9,
        itemStyle: { color: style.color, borderColor: style.border, borderWidth: 1.5 },
        label: {
          show: true, position: labelPositions[id] || 'right', formatter: node.zh,
          color: '#e9f2f8', fontSize: small ? 11 : 12, fontFamily: 'Noto Sans SC',
          textBorderColor: '#051729', textBorderWidth: 3
        }
      };
    });
    const lines = phase.routes.map(route => ({
      coords: [nodeInfo[route.from].coords, nodeInfo[route.to].coords],
      routeType: route.type
    }));
    const coreLines = lines.filter(line => line.routeType === 'core');
    const branchLines = lines.filter(line => line.routeType === 'branch');
    const option = {
      backgroundColor: 'transparent',
      animationDuration: 650,
      animationDurationUpdate: 600,
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(6,24,42,.95)',
        borderColor: 'rgba(170,203,232,.35)',
        textStyle: { color: '#e8f0f5', fontFamily: 'Noto Sans SC', fontSize: 12 },
        formatter: params => params.data?.note ? `<b>${params.name}</b><br>${params.data.note}` : params.name
      },
      geo: {
        map: 'world',
        roam: false,
        silent: true,
        center: small ? [56, 16] : [54, 24],
        zoom: small ? 1.8 : 1.28,
        aspectScale: 0.78,
        itemStyle: {
          areaColor: '#0d2e49',
          borderColor: 'rgba(161,197,229,.24)',
          borderWidth: 0.65
        },
        emphasis: { disabled: true },
        select: { disabled: true }
      },
      series: [
        {
          type: 'lines', coordinateSystem: 'geo', silent: true, z: 2,
          lineStyle: { color: '#c7e3f7', width: 1.25, opacity: 0.82, curveness: 0.16 },
          effect: { show: true, period: 5, trailLength: 0.35, symbol: 'circle', symbolSize: 3.2, color: '#fff4df' },
          data: coreLines
        },
        {
          type: 'lines', coordinateSystem: 'geo', silent: true, z: 2,
          lineStyle: { color: '#cf977f', width: 1.15, opacity: 0.82, curveness: 0.16, type: 'dashed' },
          effect: { show: true, period: 6, trailLength: 0.25, symbol: 'circle', symbolSize: 2.6, color: '#ffd9c3' },
          data: branchLines
        },
        {
          type: 'effectScatter', coordinateSystem: 'geo', z: 4,
          rippleEffect: { brushType: 'stroke', scale: 2.6, period: 4.5, number: 2 },
          showEffectOn: 'render',
          data: nodes,
          emphasis: { scale: 1.16, itemStyle: { borderColor: '#fff', borderWidth: 2 } }
        }
      ]
    };
    return option;
  }

  function setRoutePhase(index, options = {}) {
    const phases = state.routes?.phases || [];
    const phase = phases[index];
    if (!phase) return;
    state.routeIndex = index;
    $$('#phaseTabs .phase-tab').forEach((button, i) => {
      const active = i === index;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderRoutePanel(index);
    if (routeMap) routeMap.setOption(buildRouteOption(phase), true);
    if (options.scroll) $('#routePanel')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  }

  async function initRouteChart() {
    if (routeMap || routeMapLoading) return;
    routeMapLoading = true;
    if (!window.echarts) {
      routeMapLoading = false;
      const fallback = $('#routeChartFallback');
      if (fallback) fallback.hidden = false;
      return;
    }
    try {
      const world = await loadJson('assets/vendor/world.json');
      echarts.registerMap('world', world);
      const element = $('#routeChart');
      if (!element) return;
      routeMap = echarts.init(element);
      const phase = state.routes.phases[state.routeIndex] || state.routes.phases[0];
      routeMap.setOption(buildRouteOption(phase), true);
      window.addEventListener('resize', () => routeMap?.resize(), { passive: true });
      const routeBreakpoint = window.matchMedia('(max-width: 760px)');
      const rebuildForBreakpoint = () => {
        if (!routeMap) return;
        const current = state.routes.phases[state.routeIndex] || state.routes.phases[0];
        if (!current) return;
        routeMap.resize();
        routeMap.setOption(buildRouteOption(current), true);
      };
      if (routeBreakpoint.addEventListener) routeBreakpoint.addEventListener('change', rebuildForBreakpoint);
      else if (routeBreakpoint.addListener) routeBreakpoint.addListener(rebuildForBreakpoint);
    } catch (error) {
      console.warn('route map unavailable', error);
      const fallback = $('#routeChartFallback');
      if (fallback) fallback.hidden = false;
    } finally {
      routeMapLoading = false;
    }
  }

  function initRoutes() {
    if (!state.routes) return;
    const tabs = $('#phaseTabs');
    if (tabs) {
      tabs.innerHTML = state.routes.phases.map((phase, index) => `<button class="phase-tab" type="button" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}" data-phase="${index}">${htmlEscape(phase.label)}</button>`).join('');
      tabs.addEventListener('click', event => {
        const button = event.target.closest('[data-phase]');
        if (!button) return;
        setRoutePhase(Number(button.dataset.phase));
      });
    }
    const notice = $('#routeNotice');
    if (notice) notice.textContent = state.routes.notice;
    const phaseObjects = $('#phaseObjects');
    phaseObjects?.addEventListener('click', event => {
      const button = event.target.closest('[data-phase-object]');
      if (button) openDetail(button.dataset.phaseObject, button);
    });
    $('#phaseToArchive')?.addEventListener('click', () => {
      const phase = state.routes.phases[state.routeIndex];
      if (phase) applyRangeFilter(phase);
    });
    renderRoutePanel(0);
    initRouteChart();
  }

  // ------------------------------------------------------------
  // archive / object grid
  // ------------------------------------------------------------
  function filterMatches(query, object) {
    if (!query) return true;
    return object.searchText.includes(query);
  }

  function filteredObjects() {
    const filter = state.archive;
    const query = filter.query.trim().toLowerCase();
    return state.objects.filter(object => {
      if (filter.region !== 'all' && object.regionKey !== filter.region) return false;
      if (filter.century !== 'all') {
        const startCentury = object.dateBegin == null ? null : Math.floor(object.dateBegin / 100) + 1;
        if (String(startCentury) !== String(filter.century)) return false;
      }
      if (filter.type !== 'all' && object.typeGroup !== filter.type) return false;
      if (filter.motif && !object.motifKeys.includes(filter.motif)) return false;
      if (filter.savedOnly && !isObjectSaved(object.id)) return false;
      if (filter.range) {
        const { start, end } = filter.range;
        if (object.dateBegin == null || object.dateEnd == null) return false;
        if (!(object.dateBegin <= end && object.dateEnd >= start)) return false;
      }
      if (!filterMatches(query, object)) return false;
      return true;
    }).sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function syncArchiveControls() {
    $$('#regionChips .chip').forEach(button => {
      const active = button.dataset.region === state.archive.region;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const century = $('#centurySelect');
    if (century) century.value = state.archive.range ? 'all' : state.archive.century;
    const type = $('#typeSelect');
    if (type) type.value = state.archive.type;
    const savedOnly = $('#savedOnlyToggle');
    if (savedOnly) {
      savedOnly.setAttribute('aria-pressed', state.archive.savedOnly ? 'true' : 'false');
      savedOnly.textContent = state.archive.savedOnly ? '只看收藏 · 开' : '只看我的收藏';
    }
    const search = $('#archiveSearch');
    if (search && search.value !== state.archive.query) search.value = state.archive.query;
  }

  function activeFiltersMarkup() {
    const chips = [];
    if (state.archive.motif) {
      const motif = getMotif(state.archive.motif);
      chips.push(`<span class="active-filter">纹样：${htmlEscape(motif?.zh || state.archive.motif)}<button type="button" data-clear-archive="motif" aria-label="清除纹样筛选">×</button></span>`);
    }
    if (state.archive.range) {
      chips.push(`<span class="active-filter">时段：${htmlEscape(state.archive.range.label)}<button type="button" data-clear-archive="range" aria-label="清除时段筛选">×</button></span>`);
    }
    return chips.join('');
  }

  function renderArchive() {
    const grid = $('#objectGrid');
    if (!grid) return;
    syncArchiveControls();
    const filtered = filteredObjects();
    const shown = filtered.slice(0, state.archive.page * PAGE_SIZE);
    grid.innerHTML = shown.map(object => {
      const saved = isObjectSaved(object.id);
      const motifCount = object.motifKeys.length;
      return `<article class="object-card">
        <button class="object-open" type="button" data-open-object="${htmlEscape(object.id)}" aria-label="查看${htmlEscape(object.titleZh || object.title)}的完整记录">
          <span class="object-thumb" style="--card-bg:${htmlEscape(object.bgColor)}"><img loading="lazy" src="${htmlEscape(object.imageSmall)}" alt=""></span>
          <span class="object-info">
            <span class="object-kicker"><i></i>${htmlEscape(object.regionZh)} · ${htmlEscape(object.typeGroup)}</span>
            <span class="object-title">${htmlEscape(object.titleZh || object.title)}</span>
            <span class="object-title-en">${htmlEscape(object.title)}</span>
            <span class="object-meta"><span>${htmlEscape(object.periodZh)}</span><span>${htmlEscape(object.sourceShort)}</span></span>
          </span>
        </button>
        <button class="object-save${saved ? ' is-saved' : ''}" type="button" data-save-object="${htmlEscape(object.id)}" aria-pressed="${saved ? 'true' : 'false'}" aria-label="${saved ? '取消收藏' : '收藏'}《${htmlEscape(object.titleZh || object.title)}》">${saved ? '✓ 已藏' : '＋ 收藏'}</button>
      </article>`;
    }).join('');
    const empty = $('#archiveEmpty');
    if (empty) empty.hidden = filtered.length > 0;
    const more = $('#loadMore');
    if (more) {
      const remaining = filtered.length - shown.length;
      more.hidden = remaining <= 0;
      more.textContent = `加载更多（还有 ${remaining} 件）`;
    }
    const summary = $('#archiveSummary');
    if (summary) {
      const hasFilter = state.archive.query || state.archive.region !== 'all' || state.archive.century !== 'all' || state.archive.type !== 'all' || state.archive.motif || state.archive.savedOnly || state.archive.range;
      summary.textContent = hasFilter
        ? `匹配 ${filtered.length} 件 / 共 ${state.objects.length} 件 · 当前显示 ${shown.length} 件`
        : `共 ${state.objects.length} 件开放样本 · 当前显示 ${shown.length} 件`;
    }
    const activeFilters = $('#activeFilters');
    if (activeFilters) activeFilters.innerHTML = activeFiltersMarkup();
    const toggle = $('#savedOnlyToggle');
    if (state.archive.savedOnly && !record.objects.length) {
      // No special state: the empty grid explains itself.
      if (toggle) toggle.title = '目前还没有收藏器物';
    }
    syncSaveControls();
  }

  function populateArchiveControls() {
    const regionChips = $('#regionChips');
    if (regionChips) {
      const counts = state.meta?.regionCounts || {};
      regionChips.innerHTML = regionList.map(region => {
        const count = region.key === 'all' ? state.objects.length : counts[region.key] || state.objects.filter(object => object.regionKey === region.key).length;
        return `<button class="chip" type="button" data-region="${region.key}" aria-pressed="false">${region.label}<b>${count}</b></button>`;
      }).join('');
    }
    const century = $('#centurySelect');
    if (century) {
      const values = [...new Set(state.objects.map(object => object.dateBegin == null ? null : Math.floor(object.dateBegin / 100) + 1).filter(Boolean))].sort((a, b) => a - b);
      century.innerHTML = `<option value="all">全部</option>${values.map(value => `<option value="${value}">${value} 世纪</option>`).join('')}`;
    }
    const type = $('#typeSelect');
    if (type) {
      const values = [...new Set(state.objects.map(object => object.typeGroup))].sort((a, b) => {
        const ai = typeOrder.indexOf(a), bi = typeOrder.indexOf(b);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
      type.innerHTML = `<option value="all">全部</option>${values.map(value => `<option value="${htmlEscape(value)}">${htmlEscape(value)}</option>`).join('')}`;
    }
  }

  function setArchiveFilter(partial) {
    Object.assign(state.archive, partial, { page: 1 });
    renderArchive();
  }

  function applyMotifFilter(key) {
    state.archive.query = '';
    state.archive.region = 'all';
    state.archive.century = 'all';
    state.archive.type = 'all';
    state.archive.savedOnly = false;
    state.archive.range = null;
    state.archive.page = 1;
    state.archive.motif = key;
    renderArchive();
    $('#archive')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function applyRangeFilter(phase) {
    state.archive.query = '';
    state.archive.region = 'all';
    state.archive.century = 'all';
    state.archive.type = 'all';
    state.archive.savedOnly = false;
    state.archive.motif = null;
    state.archive.page = 1;
    state.archive.range = { start: phase.years[0], end: phase.years[1], label: phase.label };
    renderArchive();
    $('#archive')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function clearArchiveFilter(which) {
    if (which === 'motif') state.archive.motif = null;
    if (which === 'range') state.archive.range = null;
    state.archive.page = 1;
    renderArchive();
  }

  function initArchive() {
    populateArchiveControls();
    const search = $('#archiveSearch');
    search?.addEventListener('input', debounce(() => {
      state.archive.query = search.value;
      setArchiveFilter({ query: state.archive.query });
    }, 120));
    $('#regionChips')?.addEventListener('click', event => {
      const button = event.target.closest('[data-region]');
      if (!button) return;
      setArchiveFilter({ region: button.dataset.region });
    });
    $('#centurySelect')?.addEventListener('change', event => {
      setArchiveFilter({ century: event.target.value, range: null });
    });
    $('#typeSelect')?.addEventListener('change', event => {
      setArchiveFilter({ type: event.target.value });
    });
    $('#savedOnlyToggle')?.addEventListener('click', () => {
      setArchiveFilter({ savedOnly: !state.archive.savedOnly });
    });
    const reset = () => {
      state.archive = { query: '', region: 'all', century: 'all', type: 'all', motif: null, savedOnly: false, range: null, page: 1 };
      syncArchiveControls();
      renderArchive();
    };
    $('#resetArchive')?.addEventListener('click', reset);
    $('#archiveEmptyReset')?.addEventListener('click', reset);
    $('#loadMore')?.addEventListener('click', () => {
      state.archive.page += 1;
      renderArchive();
    });
    $('#objectGrid')?.addEventListener('click', event => {
      const openButton = event.target.closest('[data-open-object]');
      if (openButton) { openDetail(openButton.dataset.openObject, openButton); return; }
      const saveButton = event.target.closest('[data-save-object]');
      if (saveButton) { toggleObject(saveButton.dataset.saveObject); }
    });
    $('#activeFilters')?.addEventListener('click', event => {
      const button = event.target.closest('[data-clear-archive]');
      if (button) clearArchiveFilter(button.dataset.clearArchive);
    });
    renderArchive();
  }

  // ------------------------------------------------------------
  // record drawer
  // ------------------------------------------------------------
  function initRecord() {
    $('#headerRecordOpen')?.addEventListener('click', event => openRecord('objects', event.currentTarget));
    $('#recordSectionOpen')?.addEventListener('click', event => openRecord('objects', event.currentTarget));
    $('#recordClose')?.addEventListener('click', closeRecord);
    $('#recordBackdrop')?.addEventListener('click', closeRecord);

    $$('.record-tab').forEach(button => button.addEventListener('click', () => {
      recordTab = button.dataset.recordTab;
      renderRecordWindow();
    }));

    const body = $('#recordBody');
    body?.addEventListener('click', event => {
      const removeObject = event.target.closest('[data-remove-object]');
      if (removeObject) { removeObjectFromRecord(removeObject.dataset.removeObject); return; }
      const removeKiln = event.target.closest('[data-remove-kiln]');
      if (removeKiln) { removeKilnFromRecord(removeKiln.dataset.removeKiln); return; }
      const removeMotif = event.target.closest('[data-remove-motif]');
      if (removeMotif) { removeMotifFromRecord(removeMotif.dataset.removeMotif); }
    });
    body?.addEventListener('input', event => {
      const objectInput = event.target.closest('[data-note-object]');
      if (objectInput) {
        const item = record.objects.find(entry => entry.id === objectInput.dataset.noteObject);
        if (item) { item.note = objectInput.value; persistRecord(); }
        return;
      }
      const motifInput = event.target.closest('[data-note-motif]');
      if (motifInput) {
        const item = record.motifs.find(entry => entry.key === motifInput.dataset.noteMotif);
        if (item) { item.note = motifInput.value; persistRecord(); }
      }
    });
    body?.addEventListener('change', event => {
      const checkbox = event.target.closest('[data-compare-object]');
      if (!checkbox) return;
      const id = checkbox.dataset.compareObject;
      if (checkbox.checked) {
        if (compareIds().length >= 3) {
          checkbox.checked = false;
          showToast('最多并置 3 件器物');
          return;
        }
        if (!record.compare.includes(id)) record.compare.push(id);
      } else {
        record.compare = record.compare.filter(itemId => itemId !== id);
      }
      persistRecord();
      updateRecordBadges();
    });
    $('#recordCompare')?.addEventListener('click', event => openCompare(event.currentTarget));
    $('#recordExport')?.addEventListener('click', exportRecordMarkdown);
    $('#recordClear')?.addEventListener('click', () => {
      if (totalRecordItems() === 0) return;
      if (!window.confirm('清空我的瓷录？其中的器物、烧成卡、纹样与观察都会被移除。')) return;
      record = emptyRecord();
      persistRecord();
      renderRecordWindow();
      syncSaveControls();
      if (state.archive.savedOnly && typeof renderArchive === 'function') renderArchive();
      showToast('我的瓷录已清空');
    });
    updateRecordBadges();
  }

  function initModalBackdrops() {
    $('#detailClose')?.addEventListener('click', closeDetail);
    $('#detailBackdrop')?.addEventListener('click', closeDetail);
    $('#compareClose')?.addEventListener('click', closeCompare);
    $('#compareBackdrop')?.addEventListener('click', closeCompare);
  }

  function exportRecordMarkdown() {
    if (totalRecordItems() === 0) {
      showToast('瓷录还是空的');
      return;
    }
    const lines = [];
    lines.push('# 青花渡 · 我的瓷录', '');
    lines.push(`导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`, '');
    lines.push('> 本文件由浏览器中的个人瓷录生成。器物记录来自 The Met 与 Cleveland Museum of Art 的开放数据，中文题名和纹样标签为项目工作文本。', '');
    if (record.objects.length) {
      lines.push('## 器物', '');
      [...record.objects]
        .sort((a, b) => new Date(a.addedAt || 0) - new Date(b.addedAt || 0))
        .forEach(item => {
          const object = getObject(item.id);
          if (!object) return;
          lines.push(`### ${object.titleZh || object.title}`, '');
          lines.push(`- 馆方标题：${object.title}`);
          lines.push(`- 年代：${object.dateDisplay}（${object.periodZh}）`);
          lines.push(`- 文化—地域：${object.regionZh}`);
          if (object.siteZh) lines.push(`- 项目产地：${object.siteZh}`);
          lines.push(`- 材质 / 工艺：${object.medium}`);
          lines.push(`- 馆藏机构：${object.sourceName}（${object.accession || '登录号未注明'}）`);
          lines.push(`- 馆方页面：${object.sourceUrl}`);
          lines.push(`- 图像许可：${object.license}`);
          lines.push('');
          lines.push('观察：');
          lines.push('');
          lines.push(item.note ? item.note : '（尚未写下观察）', '');
        });
    }
    if (record.kilns.length) {
      lines.push('## 烧成卡', '');
      [...record.kilns]
        .sort((a, b) => new Date(a.addedAt || 0) - new Date(b.addedAt || 0))
        .forEach(card => {
          lines.push(`### ${card.sourceLabel} · ${card.temperature}°C`, '');
          lines.push(`- 窑内气氛：${card.atmosphereLabel}`);
          lines.push(`- 钴料浓度：${card.concentration} / 5`);
          lines.push(`- 发色：${card.colorText}`);
          lines.push(`- 成瓷：${card.bodyText}`);
          lines.push(`- 提示：${card.noteText}`);
          lines.push('- 说明：这是教学示意，不是科学预测。', '');
        });
    }
    if (record.motifs.length) {
      lines.push('## 纹样', '');
      [...record.motifs]
        .sort((a, b) => new Date(a.addedAt || 0) - new Date(b.addedAt || 0))
        .forEach(item => {
          const motif = getMotif(item.key);
          if (!motif) return;
          lines.push(`### ${motif.zh}（${motif.en}）`, '');
          lines.push(`- 被标记于 ${state.motifCounts.get(item.key) || 0} 件样本器物`);
          lines.push(`- 项目说明：${motif.description}`);
          lines.push('');
          lines.push('观察：');
          lines.push('');
          lines.push(item.note ? item.note : '（尚未写下观察）', '');
        });
    }
    if (compareIds().length >= 2) {
      lines.push('## 并置比较', '');
      compareIds().forEach(id => {
        const object = getObject(id);
        if (object) lines.push(`- ${object.titleZh || object.title}（${object.periodZh}，${object.regionZh}）`);
      });
      lines.push('');
    }
    lines.push('---', '', '教学研究原型 · 内容只保存在当前浏览器的一个副本中；本导出文件不包含图像。');
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `青花渡_瓷录_${isoDate()}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('瓷录已导出为 Markdown');
  }

  // ------------------------------------------------------------
  // method / sources
  // ------------------------------------------------------------
  function renderMethod() {
    const meta = state.meta;
    if (!meta) return;
    const sourceCount = new Set(state.objects.map(object => object.sourceName)).size;
    const stats = [
      [meta.objectCount, '首批开放样本'],
      [sourceCount, '馆藏机构'],
      [meta.motifCount, '纹样工作标签'],
      [state.routes?.phases.length || 0, '航路时代'],
      [meta.dateRange.label, '年代跨度']
    ];
    setHtml('methodStats', stats.map(([value, label]) => `<div class="method-stat"><b>${htmlEscape(value)}</b><span>${htmlEscape(label)}</span></div>`).join(''));
    setHtml('methodSelection', (meta.selection || []).map(item => `<li>${htmlEscape(item)}</li>`).join(''));

    const sourceLinks = {
      'The Metropolitan Museum of Art': {
        href: 'https://metmuseum.github.io/',
        label: 'The Met Collection API ↗'
      },
      'Cleveland Museum of Art': {
        href: 'https://openaccess-api.clevelandart.org/',
        label: 'Cleveland Open Access API ↗'
      }
    };
    setHtml('methodSources', (meta.sources || []).map(source => {
      const count = meta.sourceCounts?.[source.name];
      const link = sourceLinks[source.name];
      return `<div class="source-card">
        <div class="source-card-head"><b>${htmlEscape(source.name)}</b>${count != null ? `<span class="source-count">${count}</span>` : ''}</div>
        <p>${htmlEscape(source.note || '')}</p>
        ${link ? `<a href="${link.href}" target="_blank" rel="noreferrer">${link.label}</a>` : ''}
        ${source.api ? `<p>${htmlEscape(source.api)}</p>` : ''}
      </div>`;
    }).join(''));

    const boundaryTitles = ['样本边界', '题名边界', '标签边界', '航线边界', '实验边界', '来源边界'];
    setHtml('methodBoundaries', (meta.notes || []).slice(0, boundaryTitles.length).map((note, index) => `<div class="boundary-card"><b>${String(index + 1).padStart(2, '0')} / ${htmlEscape(boundaryTitles[index])}</b><p>${htmlEscape(note)}</p></div>`).join(''));
    setHtml('methodReading', (meta.reading || []).map(item => `<li>${htmlEscape(item)}</li>`).join(''));
    const generated = $('#methodGenerated');
    if (generated) {
      generated.textContent = `DATA SNAPSHOT · ${meta.generatedAt} · ${meta.objectCount} OBJECTS · ${sourceCount} OPEN-ACCESS COLLECTIONS`;
    }
  }

  // ------------------------------------------------------------
  // object preparation / startup
  // ------------------------------------------------------------
  function prepareObjects() {
    state.objectById = new Map(state.objects.map(object => [String(object.id), object]));
    state.motifByKey = new Map(state.motifs.map(motif => [motif.key, motif]));
    state.objects.forEach(object => {
      const motifNames = (object.motifKeys || [])
        .map(key => {
          const motif = state.motifByKey.get(key);
          return motif ? `${motif.zh} ${motif.en}` : key;
        }).join(' ');
      object.searchText = [
        object.title, object.titleZh, object.dateDisplay, object.periodZh,
        object.regionZh, object.countryZh, object.siteZh, object.medium,
        object.maker, object.sourceName, object.sourceShort, object.classification,
        object.objectName, object.accession, object.sourceUrl, motifNames
      ].filter(Boolean).join(' ').toLowerCase();
    });
  }

  async function init() {
    initHeader();
    initMobileMenu();
    initModalBackdrops();
    initFocusTrap();
    document.addEventListener('keydown', handleGlobalKey);

    try {
      const [objects, motifs, routes, meta] = await Promise.all([
        loadJson('data/objects.json'),
        loadJson('data/motifs.json'),
        loadJson('data/routes.json'),
        loadJson('data/meta.json')
      ]);
      state.objects = objects;
      state.motifs = motifs;
      state.routes = routes;
      state.meta = meta;
      prepareObjects();
      record = loadRecord();
      initHero();
      initKiln();
      initMotifs();
      initRoutes();
      initArchive();
      initRecord();
      syncSaveControls();
      renderMethod();

      if (params.get('qa') === '1') {
        document.documentElement.dataset.qa = 'ready';
      }
    } catch (error) {
      console.error(error);
      const summary = $('#archiveSummary');
      if (summary) summary.textContent = '数据载入失败：请在本地服务器中打开本站（例如 python -m http.server）。';
      const grid = $('#objectGrid');
      if (grid) grid.innerHTML = '';
      showToast('数据载入失败，请检查本地服务器');
    }
  }

  init();
})();
