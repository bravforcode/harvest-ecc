/* Harvest Trend · shared UI/state contract tests (node built-ins only) */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const apiInternals = require('../api/line-webhook.js')._internals;

const appSource = fs.readFileSync(__dirname + '/../assets/app.js', 'utf8');
const homeSource = fs.readFileSync(__dirname + '/../rutun-price.html', 'utf8');
const homeInlineSource = homeSource.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const chartSource = fs.readFileSync(__dirname + '/../price-chart.html', 'utf8');
const chartInlineSource = chartSource.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const reportSource = fs.readFileSync(__dirname + '/../report.html', 'utf8');
const reportInlineSource = reportSource.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const watchSource = fs.readFileSync(__dirname + '/../watch.html', 'utf8');
const watchInlineSource = watchSource.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const lineSource = fs.readFileSync(__dirname + '/../line.html', 'utf8');
const lineInlineSource = lineSource.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const stylesSource = fs.readFileSync(__dirname + '/../assets/styles.css', 'utf8');

function makeClassList(owner) {
  const names = new Set();
  return {
    add(...values) { values.forEach(value => names.add(value)); owner.className = [...names].join(' '); },
    remove(...values) { values.forEach(value => names.delete(value)); owner.className = [...names].join(' '); },
    contains(value) { return names.has(value); },
    toggle(value, force) {
      const on = force === undefined ? !names.has(value) : force;
      if (on) names.add(value); else names.delete(value);
      owner.className = [...names].join(' ');
      return on;
    }
  };
}

function makeElement(tag = 'div', className = '') {
  const attrs = Object.create(null);
  const element = {
    tagName: tag.toUpperCase(),
    nodeName: tag.toUpperCase(),
    className,
    dataset: Object.create(null),
    style: {},
    disabled: false,
    hidden: false,
    textContent: '',
    innerHTML: '',
    children: [],
    parentElement: null,
    listeners: Object.create(null),
    classList: null,
    addEventListener(name, handler) {
      this.listeners[name] = this.listeners[name] || [];
      this.listeners[name].push(handler);
    },
    dispatch(name, event) {
      (this.listeners[name] || []).forEach(handler => handler.call(this, event));
    },
    setAttribute(name, value) {
      attrs[name] = String(value);
      if (name === 'id') this.id = String(value);
      if (name === 'class') {
        this.className = String(value);
        this.classList = makeClassList(this);
        String(value).split(/\s+/).filter(Boolean).forEach(v => this.classList.add(v));
      }
    },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null; },
    removeAttribute(name) { delete attrs[name]; },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    insertAdjacentElement(_position, child) { return this.parentElement ? this.parentElement.appendChild(child) : child; },
    remove() {
      this.removed = true;
      if (this.parentElement) {
        this.parentElement.children = this.parentElement.children.filter(child => child !== this);
      }
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const wanted = selector.split(',').map(s => s.trim());
      const all = [];
      const visit = node => {
        node.children.forEach(child => { all.push(child); visit(child); });
      };
      visit(this);
      return all.filter(child => wanted.some(s => matches(child, s)));
    },
    closest(selector) {
      const wanted = selector.split(',').map(s => s.trim());
      let node = this;
      while (node) {
        if (wanted.some(s => matches(node, s))) return node;
        node = node.parentElement;
      }
      return null;
    },
    getBoundingClientRect() { return { width: 0 }; },
    scrollIntoView(options) { this.scrollOptions = options; },
    focus() { this.focused = true; }
  };
  let textValue = '';
  let htmlValue = '';
  Object.defineProperty(element, 'textContent', {
    configurable: true,
    get() { return textValue; },
    set(value) {
      textValue = String(value ?? '');
      if (textValue === '') this.children = [];
    }
  });
  Object.defineProperty(element, 'innerHTML', {
    configurable: true,
    get() { return htmlValue; },
    set(value) {
      htmlValue = String(value ?? '');
      if (htmlValue === '') this.children = [];
    }
  });
  element.classList = makeClassList(element);
  className.split(/\s+/).filter(Boolean).forEach(v => element.classList.add(v));
  return element;
}

function matches(element, selector) {
  if (!element) return false;
  if (selector === '*') return true;
  if (selector.startsWith('#')) return element.id === selector.slice(1);
  if (selector.startsWith('.')) return element.className.split(/\s+/).includes(selector.slice(1));
  if (selector === '[data-live-badge]') return element.dataset.liveBadge !== undefined;
  if (selector === '[data-i18n="mockNote"]') return element.dataset.i18n === 'mockNote';
  const dataAttr = selector.match(/^\[data-([\w-]+)\]$/);
  if (dataAttr) {
    const key = dataAttr[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    return element.dataset[key] !== undefined;
  }
  return element.tagName.toLowerCase() === selector.toLowerCase();
}

function makeDocument() {
  const nodes = [];
  const byId = new Map();
  const document = {
    nodes,
    byId,
    hidden: false,
    documentElement: { lang: '', style: {} },
    body: { firstElementChild: null },
    addEventListener() {},
    createElement(tag) { return makeElement(tag); },
    getElementById(id) { return byId.get(id) || null; },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const wanted = selector.split(',').map(s => s.trim());
      const all = [];
      const visit = node => {
        all.push(node);
        node.children.forEach(visit);
      };
      nodes.forEach(visit);
      return all.filter(node => wanted.some(s => matches(node, s)));
    }
  };
  document.register = (node, id) => {
    nodes.push(node);
    if (id || node.id) byId.set(id || node.id, node);
    return node;
  };
  return document;
}

function makeStorage() {
  const values = new Map();
  return {
    fail: false,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (this.fail) throw new Error('storage unavailable');
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); },
    values
  };
}

function loadApp() {
  const document = makeDocument();
  const localStorage = makeStorage();
  const media = { reduced: false };
  const window = {
    matchMedia() { return { matches: media.reduced }; },
    addEventListener() {},
    open() {}
  };
  const context = vm.createContext({
    console,
    Date,
    Error,
    JSON,
    Math,
    Promise,
    Set,
    Map,
    WeakMap,
    Object,
    Array,
    Number,
    String,
    RegExp,
    URLSearchParams,
    parseInt,
    parseFloat,
    isNaN,
    document,
    localStorage,
    navigator: {},
    location: { protocol: 'http:', pathname: '/' },
    window,
    setTimeout,
    clearTimeout,
    setInterval() { return 1; },
    clearInterval,
    fetch: async () => { throw new Error('fetch not stubbed'); },
    AbortController
  });
  vm.runInContext(appSource, context, { filename: 'assets/app.js' });
  return { context, document, localStorage, media, window };
}

function loadHome() {
  const loaded = loadApp();
  vm.runInContext(homeInlineSource, loaded.context, { filename: 'rutun-price.html:inline' });
  return loaded;
}

function loadReport() {
  const loaded = loadApp();
  const { context, document } = loaded;
  document.body = makeElement('body');
  const domReadyHandlers = [];
  document.addEventListener = (name, handler) => {
    if (name === 'DOMContentLoaded') domReadyHandlers.push(handler);
  };
  const append = (parent, tag, id, className = '') => {
    const node = parent.appendChild(makeElement(tag, className));
    if (id) {
      node.id = id;
      document.byId.set(id, node);
    }
    return node;
  };
  const main = document.register(makeElement('main'), 'main');
  main.id = 'main';
  document.body.appendChild(main);
  document.body.firstElementChild = main;
  const report = append(main, 'section', 'report');
  const form = append(report, 'form', 'rep-form');
  append(form, 'input', 'rep-prov');
  append(form, 'input', 'rep-crop');
  const price = append(form, 'input', 'rep-price');
  price.setAttribute('aria-describedby', 'rep-price-error');
  price.setAttribute('aria-invalid', 'false');
  const priceError = append(form, 'div', 'rep-price-error');
  priceError.hidden = true;
  append(form, 'div', 'rep-price-hint');
  append(form, 'textarea', 'rep-note');
  append(form, 'button', 'rep-submit');
  append(report, 'div', 'rep-list');
  append(report, 'p', 'rep-empty');
  append(report, 'p', 'rep-status');
  const toastNode = append(main, 'div', 'toast');
  toastNode.setAttribute('role', 'status');
  vm.runInContext(reportInlineSource, context, { filename: 'report.html:inline' });
  loaded.dispatchDomReady = () => domReadyHandlers.forEach(handler => handler());
  loaded.dispatchDomReady();
  return loaded;
}

function loadWatch() {
  const loaded = loadApp();
  const { context, document } = loaded;
  document.body = makeElement('body');
  const domReadyHandlers = [];
  document.addEventListener = (name, handler) => {
    if (name === 'DOMContentLoaded') domReadyHandlers.push(handler);
  };
  const append = (parent, tag, id, className = '') => {
    const node = parent.appendChild(makeElement(tag, className));
    if (id) {
      node.id = id;
      document.byId.set(id, node);
    }
    return node;
  };
  const main = document.register(makeElement('main'), 'main');
  main.id = 'main';
  document.body.appendChild(main);
  document.body.firstElementChild = main;
  const watch = append(main, 'section', 'watch');
  const row = append(watch, 'div', 'watch-row');
  row.setAttribute('aria-live', 'polite');
  const empty = append(watch, 'p', 'watch-empty');
  empty.setAttribute('role', 'status');
  empty.setAttribute('aria-live', 'polite');
  const status = append(watch, 'p', 'watch-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const toastNode = append(main, 'div', 'toast');
  toastNode.setAttribute('role', 'status');
  vm.runInContext(watchInlineSource, context, { filename: 'watch.html:inline' });
  loaded.dispatchDomReady = () => domReadyHandlers.forEach(handler => handler());
  loaded.dispatchDomReady();
  return loaded;
}

function loadChart() {
  const loaded = loadApp();
  const { context, document } = loaded;
  document.body = makeElement('body');
  const domReadyHandlers = [];
  document.addEventListener = (name, handler) => {
    if (name === 'DOMContentLoaded') domReadyHandlers.push(handler);
  };
  const append = (parent, tag, id, className = '') => {
    const node = parent.appendChild(makeElement(tag, className));
    if (id) {
      node.id = id;
      document.byId.set(id, node);
    }
    return node;
  };
  const main = document.register(makeElement('main'), 'main');
  main.id = 'main';
  document.body.appendChild(main);
  document.body.firstElementChild = main;

  const price = append(main, 'section', 'price');
  append(price, 'h1', 'price-title');
  append(price, 'p', 'price-sub');
  const qc = append(price, 'div', null, 'qc-row');
  append(qc, 'select', 'qc-prov').dataset.i18nAria = 'aQcProv';
  append(qc, 'select', 'qc-crop').dataset.i18nAria = 'aQcCrop';
  append(qc, 'button', 'chart-share-btn');
  append(qc, 'button', 'line-share-btn');
  const now = append(price, 'div', null, 'now-price');
  append(now, 'span', 'now-price', 'big');
  append(now, 'span', 'now-unit', 'unit');
  append(now, 'span', 'now-trend', 'trend');
  append(price, 'div', 'stat-strip');
  const gradeRow = append(price, 'div', 'grade-row', 'grade-row');
  ['A', 'B', 'C', 'D'].forEach((grade, index) => {
    const button = append(gradeRow, 'button', null, 'grade-btn' + (index === 0 ? ' active' : ''));
    button.dataset.grade = grade;
    button.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
  });
  const chartBox = append(price, 'div', null, 'chart-box');
  append(chartBox, 'svg', 'chart-svg');
  append(chartBox, 'div', 'tip');
  const hint = append(price, 'p', 'chart-data-hint', 'chart-note');
  hint.dataset.i18n = 'chartDataHint';
  const details = append(price, 'details', 'tbl-details', 'tbl-details');
  const table = append(details, 'table', 'price-table');
  const caption = append(table, 'caption');
  caption.dataset.i18n = 'tblCaption';
  const tbody = append(table, 'tbody');
  append(details, 'button', 'csv-btn');

  const signals = append(main, 'section', 'signals');
  ['s1-stat', 's2-stat', 's3-stat', 's4-stat', 's1-note', 's2-note', 's3-note', 's4-note',
    's1-why', 's2-why', 's3-why', 's4-why'].forEach(id => append(signals, 'p', id));
  const season = append(main, 'section', 'season');
  append(season, 'div', 'season-grid');
  const toastNode = append(main, 'div', 'toast');
  toastNode.setAttribute('role', 'status');
  const badge = append(main, 'div');
  badge.dataset.liveBadge = '';
  const badgeTitle = makeElement('span');
  const badgeMeta = makeElement('span');
  badge.querySelector = selector => selector === '.lb-title' ? badgeTitle : (selector === '.lb-meta' ? badgeMeta : null);
  const thButton = append(main, 'button', null, 'lang-btn');
  thButton.dataset.lang = 'th';
  const enButton = append(main, 'button', null, 'lang-btn');
  enButton.dataset.lang = 'en';
  const chartSurfaces = { hint, caption, thButton, enButton };

  const originalQuerySelector = document.querySelector.bind(document);
  const originalQuerySelectorAll = document.querySelectorAll.bind(document);
  const dataNodes = property => originalQuerySelectorAll('*').filter(node => node.dataset && node.dataset[property] !== undefined);
  document.querySelector = selector => {
    if (selector === '#price-table tbody') return tbody;
    if (selector === '[data-i18n-title]') return dataNodes('i18nTitle')[0] || null;
    return originalQuerySelector(selector);
  };
  document.querySelectorAll = selector => {
    const dataProperties = {
      '[data-i18n]': 'i18n',
      '[data-i18n-html]': 'i18nHtml',
      '[data-i18n-ph]': 'i18nPh',
      '[data-i18n-aria]': 'i18nAria',
      '[data-i18n-meta]': 'i18nMeta'
    };
    return dataProperties[selector] ? dataNodes(dataProperties[selector]) : originalQuerySelectorAll(selector);
  };

  loaded.createdAnchors = [];
  const originalCreateElement = document.createElement.bind(document);
  document.createElement = tag => {
    const element = originalCreateElement(tag);
    if (tag === 'a') {
      element.click = () => { loaded.clickedAnchor = element; };
      loaded.createdAnchors.push(element);
    }
    return element;
  };
  context.Blob = class BlobStub {
    constructor(parts, options) { this.parts = parts; this.type = options.type; }
  };
  context.URL = {
    createObjectURL(blob) { loaded.createdBlob = blob; return 'blob:test'; },
    revokeObjectURL(url) { loaded.revokedUrl = url; }
  };
  vm.runInContext(chartInlineSource, context, { filename: 'price-chart.html:inline' });
  loaded.dispatchDomReady = () => domReadyHandlers.forEach(handler => handler());
  loaded.chartSurfaces = chartSurfaces;
  return loaded;
}

function loadLine(fetchHandler, lineConfig) {
  const loaded = loadApp();
  const { context, document } = loaded;
  document.body = makeElement('body');
  const domReadyHandlers = [];
  document.addEventListener = (name, handler) => {
    if (name === 'DOMContentLoaded') domReadyHandlers.push(handler);
  };
  const append = (parent, tag, id, className = '') => {
    const node = parent.appendChild(makeElement(tag, className));
    if (id) {
      node.id = id;
      document.byId.set(id, node);
    }
    return node;
  };
  const main = document.register(makeElement('main'), 'main');
  main.id = 'main';
  document.body.appendChild(main);
  document.body.firstElementChild = main;

  const statusPanel = append(main, 'section');
  const lineHead = append(statusPanel, 'div', null, 'line-head');
  const status = append(lineHead, 'span', 'line-status', 'st-badge wait');
  status.dataset.i18n = 'lineStatusCheck';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const statusRetry = append(lineHead, 'button', 'line-status-retry', 'btn btn-ghost lb-btn');
  statusRetry.dataset.i18n = 'lineStatusRetry';
  statusRetry.hidden = true;

  const chatPanel = append(main, 'section');
  append(chatPanel, 'div', 'chat');
  const inputRow = append(chatPanel, 'div', null, 'chat-input-row');
  append(inputRow, 'input', 'chat-input');
  append(inputRow, 'button', 'chat-send', 'btn btn-forest');
  append(chatPanel, 'div', 'chat-chips');

  const addPanel = append(main, 'section');
  const qrBox = append(addPanel, 'div', 'qr-box');
  const qrPlaceholder = append(qrBox, 'div', 'qr-placeholder', 'qr-placeholder');
  append(qrPlaceholder, 'span', 'qr-state').dataset.i18n = 'lineOaNotConfigured';
  append(qrPlaceholder, 'small', 'qr-state-detail').dataset.i18n = 'lineOaNotConfiguredBody';
  const steps = append(addPanel, 'ol', 'line-steps', 'steps');
  steps.hidden = true;
  append(steps, 'li', 'line-step-1').dataset.i18n = 'step1';
  append(steps, 'li', 'line-step-2').dataset.i18nHtml = 'step2Unavailable';
  append(steps, 'li', 'line-step-3').dataset.i18nHtml = 'step3Unavailable';
  append(main, 'div', 'toast');

  context.window.HARVEST_LINE_OA_CONFIG = lineConfig;
  context.fetch = fetchHandler || (async (_url, options = {}) => options.method === 'POST'
    ? { ok: true, async json() { return { ok: true, messages: [{ type: 'text', text: 'demo response' }] }; } }
    : { ok: true, async json() { return { status: 'not-configured' }; } });
  vm.runInContext(lineInlineSource, context, { filename: 'line.html:inline' });
  loaded.dispatchDomReady = () => domReadyHandlers.forEach(handler => handler());
  return loaded;
}

function jsonResponse(payload, ok = true) {
  return { ok, async json() { return payload; } };
}

function registerLiveSurface(loaded) {
  const { document } = loaded;
  const rec = document.register(makeElement('article', 'rec-card'));
  const chip = rec.appendChild(makeElement('div', 'live-src'));
  const note = document.register(makeElement('div'));
  note.dataset.i18n = 'mockNote';
  const badge = document.register(makeElement('div'));
  badge.dataset.liveBadge = '';
  const badgeTitle = makeElement('span');
  const badgeMeta = makeElement('span');
  badge.querySelector = selector => selector === '.lb-title' ? badgeTitle : (selector === '.lb-meta' ? badgeMeta : null);
  return { rec, chip, note, badge, badgeTitle, badgeMeta };
}

const loaded = loadApp();
const { context, document, localStorage, media } = loaded;
const storeApi = vm.runInContext('store', context);
const liveData = vm.runInContext('LiveData', context);
const actualUpdateLiveBadge = vm.runInContext('updateLiveBadge', context);

// Most refresh tests focus on LiveData state; integration coverage restores the real badge below.
vm.runInContext('updateLiveBadge = function() {};', context);

function setFetch(handler) {
  context.fetch = handler;
}

function resetLiveData() {
  liveData.map = {};
  liveData.updated = null;
  liveData.ok = false;
  liveData._fails = 0;
  liveData._fns = [];
}

test('UI.setButtonState is presentation-only and restores disabled state', () => {
  assert.equal(typeof context.UI?.setButtonState, 'function');
  const button = makeElement('button');
  button.textContent = 'Keep this label';
  button.style.minWidth = '88px';
  button.getBoundingClientRect = () => ({ width: 144.5 });
  const before = button.textContent;

  context.UI.setButtonState(button, 'busy');
  assert.equal(button.dataset.uiState, 'busy');
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(button.style.minWidth, '144.5px');
  assert.equal(button.textContent, before);

  context.UI.setButtonState(button, 'success');
  assert.equal(button.dataset.uiState, 'success');
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute('aria-busy'), 'false');
  assert.equal(button.style.minWidth, '88px');

  button.style.minWidth = '';
  button.disabled = true;
  context.UI.setButtonState(button, 'busy');
  context.UI.setButtonState(button, 'error');
  assert.equal(button.dataset.uiState, 'error');
  assert.equal(button.disabled, true, 'a pre-disabled button stays disabled after busy');
  assert.equal(button.style.minWidth, '');
  assert.doesNotThrow(() => context.UI.setButtonState(null, 'busy'));
  assert.doesNotThrow(() => context.UI.setButtonState(makeElement('input'), 'busy'));
  assert.doesNotThrow(() => context.UI.setButtonState(makeElement('button'), 'busy'));
});

test('UI.scrollTo honors reduced motion and starts at the element', () => {
  assert.equal(typeof context.UI?.scrollTo, 'function');
  const element = makeElement();
  media.reduced = true;
  context.UI.scrollTo(element);
  assert.equal(element.scrollOptions.behavior, 'auto');
  assert.equal(element.scrollOptions.block, 'start');
  media.reduced = false;
  context.UI.scrollTo(element);
  assert.equal(element.scrollOptions.behavior, 'smooth');
  assert.equal(element.scrollOptions.block, 'start');
  assert.doesNotThrow(() => context.UI.scrollTo(null));
});

test('LINE page has one primary heading, atomic status semantics, and gates unverified OA setup', async () => {
  assert.equal((lineSource.match(/<h1\b/g) || []).length, 1, 'LINE page keeps one h1');
  assert.match(lineSource, /<h1[^>]*id="line-h"/);
  assert.match(lineSource, /<h2\b/);
  const statusTag = lineSource.match(/<span[^>]*id="line-status"[^>]*>/)?.[0] || '';
  assert.match(statusTag, /role="status"/);
  assert.match(statusTag, /aria-live="polite"/);
  assert.match(statusTag, /aria-atomic="true"/);
  assert.doesNotMatch(lineSource, /@[0-9]{5,}/);
  assert.doesNotMatch(appSource, /@[0-9]{5,}/);
  assert.match(lineSource, /HARVEST_LINE_OA_CONFIG/);
  assert.match(lineSource, /id="line-steps"[^>]*hidden/);

  const isolated = loadLine();
  isolated.dispatchDomReady();
  await new Promise(resolve => setTimeout(resolve, 0));
  const { context, document } = isolated;
  const qrBox = document.getElementById('qr-box');
  assert.equal(qrBox.querySelector('img'), null, 'unverified setup never creates an external QR');
  assert.equal(document.getElementById('qr-placeholder').hidden, false);
  assert.equal(document.getElementById('line-steps').hidden, true);
  assert.equal(document.getElementById('qr-state').textContent, vm.runInContext('T.th.lineOaNotConfigured', context));
  assert.match(document.getElementById('qr-state-detail').textContent, /LINE OA|เดโม/);
});

test('LINE status failure is retryable and transitions to the returned status', async () => {
  let statusCalls = 0;
  const isolated = loadLine((url, options = {}) => {
    if (options.method === 'POST') return Promise.resolve(jsonResponse({ ok: true, messages: [{ type: 'text', text: 'ok' }] }));
    statusCalls += 1;
    if (statusCalls === 1) return Promise.reject(new Error('missing endpoint'));
    return Promise.resolve(jsonResponse({ status: 'ok' }));
  }, { verified: true, id: 'status-demo' });
  isolated.dispatchDomReady();
  await new Promise(resolve => setTimeout(resolve, 0));
  const { document } = isolated;
  const status = document.getElementById('line-status');
  const retry = document.getElementById('line-status-retry');
  assert.equal(status.textContent, 'ไม่สามารถเช็กสถานะได้');
  assert.equal(retry.hidden, false);

  retry.dispatch('click', { target: retry });
  assert.equal(retry.dataset.uiState, 'busy');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(status.textContent, 'พร้อมใช้งาน');
  assert.equal(retry.hidden, true);
  assert.equal(retry.dataset.uiState, 'idle');
});

test('LINE demo locks send, Enter, quick replies, and retry controls until failure or success', async () => {
  const requests = [];
  const isolated = loadLine((url, options = {}) => {
    if (options.method !== 'POST') return Promise.resolve(jsonResponse({ status: 'not-configured' }));
    return new Promise((resolve, reject) => requests.push({ resolve, reject }));
  });
  isolated.dispatchDomReady();
  await new Promise(resolve => setTimeout(resolve, 0));
  const { context, document } = isolated;
  vm.runInContext(`renderChips({ items: [{ action: { label: 'Again', text: 'help' } }] });`, context);
  const quick = document.getElementById('chat-chips').children[0];
  const send = document.getElementById('chat-send');
  const input = document.getElementById('chat-input');

  quick.dispatch('click', { target: quick });
  assert.equal(requests.length, 1);
  assert.equal(send.dataset.uiState, 'busy');
  assert.equal(send.disabled, true);
  assert.equal(input.disabled, true);
  assert.equal(quick.disabled, true);
  assert.equal(document.getElementById('chat').querySelector('.busy') !== null, true);

  input.value = 'duplicate from Enter';
  let prevented = false;
  input.dispatch('keydown', { key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(requests.length, 1, 'Enter cannot start a second request while busy');

  requests[0].reject(new Error('offline'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(send.dataset.uiState, 'idle');
  assert.equal(send.disabled, false);
  assert.equal(input.disabled, false);
  assert.equal(quick.disabled, false);
  assert.match(document.getElementById('chat').querySelector('.chat-retry').textContent, /ลอง.*อีกครั้ง/);
  assert.ok([...document.getElementById('chat').querySelectorAll('.msg-text')].some(node => /backend|ยังไม่มีคำตอบ|ไม่สามารถ/.test(node.textContent)));

  quick.dispatch('click', { target: quick });
  assert.equal(requests.length, 2);
  assert.equal(send.dataset.uiState, 'busy');
  assert.equal(quick.disabled, true);
  requests[1].resolve(jsonResponse({ ok: true, messages: [{ type: 'text', text: 'success response' }] }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(send.dataset.uiState, 'idle');
  assert.equal(send.disabled, false);
  assert.equal(input.disabled, false);
  assert.equal(document.getElementById('chat-chips').children[0]?.disabled, false);
  assert.ok([...document.getElementById('chat').querySelectorAll('.msg-text')].some(node => /success response/.test(node.textContent)));
});

test('LINE demo treats a response without messages as no-backend and offers a localized retry', async () => {
  const isolated = loadLine((url, options = {}) => options.method === 'POST'
    ? Promise.resolve(jsonResponse({ ok: true }))
    : Promise.resolve(jsonResponse({ status: 'not-configured' })));
  isolated.dispatchDomReady();
  await new Promise(resolve => setTimeout(resolve, 0));
  const { context, document } = isolated;
  const promise = context.sendChat('help');
  await promise;
  const chat = document.getElementById('chat');
  assert.ok([...chat.querySelectorAll('.msg-text')].some(node => /backend|ยังไม่มีคำตอบ/i.test(node.textContent)));
  assert.ok(chat.querySelector('.chat-retry'), 'missing backend response offers retry');
  assert.equal(chat.querySelector('.flex-card'), null, 'no successful bot card is fabricated');
  assert.equal(document.getElementById('chat-send').disabled, false);
});

test('verified LINE OA config alone enables QR, preserves link semantics, and reports QR failure', () => {
  const isolated = loadLine(undefined, { verified: true, id: '@verified-demo' });
  isolated.dispatchDomReady();
  const { context, document } = isolated;
  const qrBox = document.getElementById('qr-box');
  const image = qrBox.querySelector('img');
  const link = qrBox.querySelector('a');
  assert.ok(image);
  assert.ok(link);
  assert.equal(image.getAttribute('alt'), vm.runInContext("T.th.qrAlt.replace('{id}', LINE_OA_ID)", context));
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener');
  assert.match(link.getAttribute('href'), /line\.me\/R\/ti\/p\/@verified-demo/);
  assert.equal(document.getElementById('line-steps').hidden, false);
  assert.match(document.getElementById('line-step-2').innerHTML, /@verified-demo/);

  image.dispatch('error', { target: image });
  assert.equal(image.hidden, true);
  assert.equal(qrBox.querySelector('.qr-error').textContent, vm.runInContext('T.th.qrError', context));
  assert.equal(qrBox.querySelector('a'), link, 'QR error keeps the verified add-friend target');
});

test('chart keeps heading hierarchy and exposes exact table data without hover', () => {
  const priceHeading = chartSource.match(/<h([1-6]) id="price-title">/);
  assert.ok(priceHeading, 'chart has a price heading');
  assert.equal(priceHeading[1], '1');
  assert.equal((chartSource.match(/<h1\b/g) || []).length, 1, 'chart keeps one primary heading');
  assert.match(chartSource, /<h2 id="sig-title"/);
  assert.match(chartSource, /<h2 id="season-title"/);

  const chartSvg = chartSource.match(/<svg id="chart-svg"[^>]*>/)?.[0] || '';
  assert.match(chartSvg, /aria-describedby="chart-data-hint"/);
  assert.match(chartSource, /<p[^>]*id="chart-data-hint"[^>]*data-i18n="chartDataHint"/);
  assert.match(chartSource, /<table id="price-table"[^>]*>\s*<caption[^>]*data-i18n="tblCaption"/s);
  assert.match(chartSource, /<details class="tbl-details" id="tbl-details">/);
  const translations = loadApp().context;
  assert.match(vm.runInContext('T.th.chartDataHint', translations), /ตาราง.*ราคา/);
  assert.match(vm.runInContext('T.en.chartDataHint', translations), /expandable table.*exact week and price/i);
  assert.match(vm.runInContext('T.en.tblCaption', translations), /exact week and price/i);
});

test('chart caption and accessible explanation follow runtime language changes', () => {
  const isolated = loadChart();
  isolated.dispatchDomReady();
  const { context } = isolated;
  const { hint, caption, thButton, enButton } = isolated.chartSurfaces;
  assert.equal(hint.textContent, vm.runInContext('T.th.chartDataHint', context));
  assert.equal(caption.textContent, vm.runInContext('T.th.tblCaption', context));

  enButton.dispatch('click', { target: enButton });
  assert.equal(context.document.documentElement.lang, 'en');
  assert.equal(hint.textContent, vm.runInContext('T.en.chartDataHint', context));
  assert.equal(caption.textContent, vm.runInContext('T.en.tblCaption', context));

  thButton.dispatch('click', { target: thButton });
  assert.equal(context.document.documentElement.lang, 'th');
  assert.equal(hint.textContent, vm.runInContext('T.th.chartDataHint', context));
  assert.equal(caption.textContent, vm.runInContext('T.th.tblCaption', context));
});

test('chart preserves native selects and grade pressed-state controls', () => {
  const controls = chartSource.match(/<div class="qc-row">([\s\S]*?)<\/div>/)?.[1] || '';
  assert.deepEqual([...controls.matchAll(/<select id="([^"]+)"/g)].map(match => match[1]), ['qc-prov', 'qc-crop']);
  const grades = chartSource.match(/<div class="grade-row"[\s\S]*?<\/div>/)?.[0] || '';
  for (const grade of ['A', 'B', 'C', 'D']) {
    assert.match(grades, new RegExp(`<button class="grade-btn[^>]*data-grade="${grade}"[^>]*aria-pressed="(?:true|false)"`));
  }
  assert.doesNotMatch(controls, /role\s*=\s*["'](?:listbox|combobox)["']/i);
});

test('chart synchronizes grade pressed state with hydrated selection', () => {
  const isolated = loadChart();
  const { context, document } = isolated;
  const grades = ['A', 'B', 'C', 'D'].map(grade => {
    const button = document.register(makeElement('button', 'grade-btn'));
    button.dataset.grade = grade;
    return button;
  });

  vm.runInContext("state.grade = 'C'; syncGradeButtons();", context);
  grades.forEach(button => {
    const selected = button.dataset.grade === 'C';
    assert.equal(button.getAttribute('aria-pressed'), selected ? 'true' : 'false');
    assert.equal(button.classList.contains('active'), selected);
  });
});

test('chart share and CSV actions expose truthful busy and completion states', async () => {
  const isolated = loadChart();
  const { context, document } = isolated;
  isolated.dispatchDomReady();
  const shareButton = document.getElementById('chart-share-btn');
  const csvButton = document.getElementById('csv-btn');
  assert.equal(shareButton.listeners.click.length, 1, 'DOMContentLoaded wires chart sharing');
  assert.equal(csvButton.listeners.click.length, 1, 'DOMContentLoaded wires CSV export');
  let finishShare;
  context.navigator.share = () => new Promise(resolve => { finishShare = resolve; });

  shareButton.dispatch('click', { target: shareButton });
  assert.equal(shareButton.dataset.uiState, 'busy');
  await Promise.resolve();
  assert.equal(shareButton.dataset.uiState, 'busy', 'share stays busy until the native operation resolves');
  finishShare();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(shareButton.dataset.uiState, 'idle');
  assert.equal(shareButton.getAttribute('aria-busy'), 'false');

  context.navigator.share = () => Promise.reject({ name: 'AbortError' });
  shareButton.dispatch('click', { target: shareButton });
  assert.equal(shareButton.dataset.uiState, 'busy');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(shareButton.dataset.uiState, 'idle');

  context.navigator.share = () => Promise.reject({ name: 'NotAllowedError' });
  shareButton.dispatch('click', { target: shareButton });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(shareButton.dataset.uiState, 'error');

  vm.runInContext("state.crop = 'durian'; state.prov = 'rayong';", context);
  csvButton.dispatch('click', { target: csvButton });
  assert.equal(csvButton.dataset.uiState, 'idle');
  assert.equal(isolated.clickedAnchor.download, 'price-durian-rayong.csv');
  assert.equal(isolated.revokedUrl, 'blob:test');
  assert.match(isolated.createdBlob.parts[0], new RegExp(String(vm.runInContext('CUR_WEEK', context))));
  assert.match(isolated.createdBlob.parts[0], /ย้อนหลัง|History/);

  context.Blob = class FailingBlob { constructor() { throw new Error('blob unavailable'); } };
  csvButton.dispatch('click', { target: csvButton });
  assert.equal(csvButton.dataset.uiState, 'error');
});

test('chart selection wiring refreshes shared provenance and removes stale source chips', () => {
  const isolated = loadChart();
  const { context, document } = isolated;
  isolated.dispatchDomReady();
  vm.runInContext(`
    state.crop = 'durian';
    state.prov = 'rayong';
    LiveData.ok = true;
    LiveData.map = { 'durian|rayong': { crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14' } };
    renderPriceChart();
  `, context);
  const chartBox = document.querySelector('.chart-box');
  assert.match(chartBox.querySelector('.live-src').textContent, /official/);
  assert.match(document.querySelector('[data-live-badge]').className, /on/);

  const cropSelect = document.getElementById('qc-crop');
  cropSelect.value = 'rubber';
  cropSelect.dispatch('change', { target: cropSelect });
  assert.equal(vm.runInContext('state.crop', context), 'rubber');
  assert.equal(chartBox.querySelector('.live-src'), null);
  assert.match(document.querySelector('[data-live-badge]').className, /off/);
});

test('currentModelWeek is UTC-stable and constrained to model weeks 1..52', () => {
  assert.equal(typeof context.currentModelWeek, 'function');
  const known = new Date('2026-08-14T00:00:00Z');
  assert.equal(context.currentModelWeek(known), 33);
  for (const value of [
    '2026-01-01T00:00:00Z',
    '2026-12-31T23:59:59Z',
    '2032-02-29T12:00:00Z'
  ]) {
    const week = context.currentModelWeek(new Date(value));
    assert.ok(Number.isInteger(week) && week >= 1 && week <= 52, value + ' should map to 1..52');
  }
});

test('modelWeekNumber wraps display weeks at both model-year boundaries', () => {
  assert.equal(typeof context.modelWeekNumber, 'function');
  for (const [input, expected] of [[-52, 52], [-1, 51], [0, 52], [1, 1], [52, 52], [53, 1], [104, 52], [105, 1]]) {
    assert.equal(context.modelWeekNumber(input), expected, 'week ' + input + ' should display as ' + expected);
  }
});

test('chart, table, and CSV display paths call the shared week normalizer', () => {
  const isolated = loadChart();
  isolated.dispatchDomReady();
  const { context } = isolated;
  vm.runInContext(`
    const originalModelWeekNumber = modelWeekNumber;
    let weekCalls = 0;
    modelWeekNumber = function(week) { weekCalls += 1; return originalModelWeekNumber(week); };
    renderChart();
    const chartCalls = weekCalls;
    weekCalls = 0;
    renderTable();
    const tableCalls = weekCalls;
    weekCalls = 0;
    exportCSV();
    const csvCalls = weekCalls;
  `, context);
  assert.ok(vm.runInContext('chartCalls', context) >= 30);
  assert.ok(vm.runInContext('tableCalls', context) >= 30);
  assert.ok(vm.runInContext('csvCalls', context) >= 30);
});

test('SIGNAL_WEIGHTS is exposed with the visible normalized weights', () => {
  assert.equal(JSON.stringify(context.window.SIGNAL_WEIGHTS),
    JSON.stringify({ momentum: 0.4, supply: 0.25, harvest: 0.2, weather: 0.15 }));
});

test('recommend uses normalized weighted contributions and the existing three verdicts', () => {
  // Contract thresholds: score <= -0.25 = sell, >= 0.25 = recover, otherwise wait.
  // Confidence remains four keyed levels at abs(score) >= .75/.50/.25, else confMedLow.
  const positive = context.recommend({ momSt: 'up', supSt: 'easing', harvSt: 'yes', wxSt: 'dry' });
  const negative = context.recommend({ momSt: 'down', supSt: 'peak', harvSt: 'no', wxSt: 'wet' });
  const neutral = context.recommend({ momSt: 'flat', supSt: 'normal', harvSt: 'all', wxSt: 'normal' });
  const momentumOnly = context.recommend({ momSt: 'up', supSt: 'normal', harvSt: 'all', wxSt: 'normal' });

  assert.equal(positive.score, 1);
  assert.equal(positive.rec, 'recover');
  assert.equal(positive.confKey, 'confHigh');
  assert.equal(negative.score, -1);
  assert.equal(negative.rec, 'sell');
  assert.equal(negative.confKey, 'confHigh');
  assert.equal(neutral.score, 0);
  assert.equal(neutral.rec, 'wait');
  assert.equal(neutral.confKey, 'confMedLow');
  assert.equal(momentumOnly.score, 0.4);
  assert.equal(momentumOnly.rec, 'recover');
  assert.equal(momentumOnly.confKey, 'confMed');
});

test('web and LINE share model week, grade-independent noise, and verdict thresholds', () => {
  assert.equal(typeof apiInternals.currentModelWeek, 'function');
  if (typeof apiInternals.currentModelWeek !== 'function') return;
  const known = new Date('2026-08-14T00:00:00Z');
  assert.equal(apiInternals.currentModelWeek(known), context.currentModelWeek(known));
  assert.equal(apiInternals.CUR_WEEK, vm.runInContext('CUR_WEEK', context));
  assert.equal(JSON.stringify(apiInternals.SIGNAL_WEIGHTS), JSON.stringify(context.window.SIGNAL_WEIGHTS));

  for (const sg of [
    { momSt: 'up', supSt: 'normal', harvSt: 'all', wxSt: 'normal' },
    { momSt: 'down', supSt: 'normal', harvSt: 'all', wxSt: 'normal' },
    { momSt: 'up', supSt: 'easing', harvSt: 'yes', wxSt: 'dry' },
    { momSt: 'down', supSt: 'peak', harvSt: 'no', wxSt: 'wet' }
  ]) {
    const web = context.recommend(sg);
    const line = apiInternals.recommend(sg);
    assert.equal(line.rec, web.rec);
    assert.equal(line.confKey, web.confKey);
    assert.equal(Object.prototype.hasOwnProperty.call(line, 'score'), false, 'LINE output schema stays unchanged');
  }

  vm.runInContext('state.grade = "A";', context);
  const webA = context.priceAt('durian', 'rayong', 17);
  const lineA = apiInternals.priceAt('durian', 'rayong', 'A', 17);
  vm.runInContext('state.grade = "B";', context);
  const webB = context.priceAt('durian', 'rayong', 17);
  const lineB = apiInternals.priceAt('durian', 'rayong', 'B', 17);
  assert.ok(Math.abs(webA - lineA) < 1e-12, 'grade A web/API price parity');
  assert.ok(Math.abs(webB - lineB) < 1e-12, 'grade B web/API price parity');
  assert.ok(Math.abs((webB / webA) - (lineB / lineA)) < 1e-12, 'noise seed is grade-independent');
  vm.runInContext('state.grade = "A";', context);
});

test('store.set reports successful and failed localStorage writes', () => {
  assert.equal(storeApi.set('ui-contract', { value: 1 }), true);
  assert.equal(JSON.parse(localStorage.getItem('ui-contract')).value, 1);
  localStorage.fail = true;
  assert.equal(storeApi.set('ui-contract', { value: 2 }), false);
});

test('LiveData.label keeps exact wording and discloses regional/national fallback scope', () => {
  resetLiveData();
  liveData.ok = true;
  vm.runInContext('state.lang = "en";', context);
  liveData.map = {
    'durian|rayong': {
      crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14'
    }
  };
  assert.equal(liveData.label('durian', 'rayong'), 'Real price · official (2026-08-14)');

  delete liveData.map['durian|rayong'];
  liveData.map['durian|rg:east'] = {
    crop: 'durian', prov: 'rg:east', price: 142, source: 'regional', date: '2026-08-14'
  };
  assert.match(liveData.label('durian', 'rayong'), /Real price · regional \(2026-08-14\) · regional reference · East/);

  delete liveData.map['durian|rg:east'];
  liveData.map['durian|rg:*'] = {
    crop: 'durian', prov: 'rg:*', price: 139, source: 'national', date: '2026-08-14'
  };
  assert.match(liveData.label('durian', 'rayong'), /national reference/);

  vm.runInContext('state.lang = "th";', context);
  assert.match(liveData.label('durian', 'rayong'), /อ้างอิงระดับประเทศ/);
  liveData.map = { 'durian|rg:east': { crop: 'durian', prov: 'rg:east', price: 142, source: 'regional', date: '2026-08-14' } };
  assert.match(liveData.label('durian', 'rayong'), /อ้างอิงภูมิภาค.*ภาคตะวันออก/);
  assert.equal(liveData.label('rubber', 'rayong'), null);
});

test('LiveData.refresh preserves server timestamps and truthful map state', async () => {
  resetLiveData();
  const serverTime = '2026-08-14T03:04:05.000Z';
  setFetch(async () => ({
    ok: true,
    async json() {
      return { updated: serverTime, prices: [{ crop: 'durian', prov: 'rayong', price: 150, source: 'official' }] };
    }
  }));
  await liveData.refresh();
  assert.equal(liveData.updated, serverTime);
  assert.equal(liveData.ok, true);
  const previousMap = liveData.map;

  setFetch(async () => { throw new Error('temporary network failure'); });
  await liveData.refresh();
  assert.equal(liveData.map, previousMap, 'a failed refresh must not discard a valid snapshot');
  assert.equal(liveData.ok, false, 'a failed refresh must not keep a live UI badge');
  assert.equal(liveData.get('durian', 'rayong'), null, 'failed data is not used as a live selection');
  assert.equal(liveData.updated, serverTime);

  const emptyTime = '2026-08-14T03:14:05.000Z';
  setFetch(async () => ({ ok: true, async json() { return { updated: emptyTime, prices: [] }; } }));
  await liveData.refresh();
  assert.equal(Object.keys(liveData.map).length, 0);
  assert.equal(liveData.ok, false, 'an explicit empty valid response is not live');
  assert.equal(liveData.updated, emptyTime);
});

test('LiveData.refresh passes an AbortController signal with an 8-second timeout', async () => {
  resetLiveData();
  const originalSetTimeout = context.setTimeout;
  const originalClearTimeout = context.clearTimeout;
  let timeoutMs = null;
  let signal = null;
  context.setTimeout = (fn, ms) => { timeoutMs = ms; fn(); return 1; };
  context.clearTimeout = () => {};
  setFetch(async (_url, options) => {
    signal = options.signal;
    throw new Error('aborted');
  });
  try {
    await liveData.refresh();
  } finally {
    context.setTimeout = originalSetTimeout;
    context.clearTimeout = originalClearTimeout;
  }
  assert.equal(timeoutMs, 8000);
  assert.ok(signal, 'fetch receives an AbortSignal');
  assert.equal(signal.aborted, true);
  assert.equal(liveData.ok, false);
});

test('refresh and updateLiveBadge use per-selection provenance and source chips', async () => {
  document.nodes.length = 0;
  document.byId.clear();
  const rec = document.register(makeElement('article', 'rec-card'));
  const chart = document.register(makeElement('section', 'chart-box'));
  const now = document.register(makeElement('div', 'now-price'));
  const nowPrice = now.appendChild(makeElement('span'));
  nowPrice.id = 'now-price';
  document.byId.set('now-price', nowPrice);
  const badge = document.register(makeElement('div'));
  badge.dataset.liveBadge = '';
  const badgeTitle = makeElement('span');
  const badgeMeta = makeElement('span');
  badge.querySelector = selector => selector === '.lb-title' ? badgeTitle : (selector === '.lb-meta' ? badgeMeta : null);
  context.__actualUpdateLiveBadge = actualUpdateLiveBadge;
  vm.runInContext('state.crop = "durian"; state.prov = "rayong"; state.lang = "th"; updateLiveBadge = __actualUpdateLiveBadge;', context);

  resetLiveData();
  setFetch(async () => ({
    ok: true,
    async json() {
      return { updated: '2026-08-14T03:04:05.000Z', prices: [{ crop: 'rubber', prov: 'rayong', price: 70, source: 'other' }] };
    }
  }));
  await liveData.refresh();
  assert.match(badge.className, /off/);
  assert.equal(document.querySelectorAll('.live-src').length, 0, 'other selection cannot mark current selection live');

  setFetch(async () => ({
    ok: true,
    async json() {
      return { updated: '2026-08-14T03:14:05.000Z', prices: [{ crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14' }] };
    }
  }));
  await liveData.refresh();
  assert.match(badge.className, /on/);
  assert.equal(document.querySelectorAll('.live-src').length, 3);
  assert.match(rec.querySelector('.live-src').textContent, /official/);
  assert.match(chart.querySelector('.live-src').textContent, /official/);
  assert.match(now.querySelector('.live-src').textContent, /official/);

  setFetch(async () => ({ ok: true, async json() { return { updated: '2026-08-14T03:24:05.000Z', prices: [] }; } }));
  await liveData.refresh();
  assert.match(badge.className, /off/);
  assert.equal(document.querySelectorAll('.live-src').length, 0, 'empty selected data removes stale source chips');
  vm.runInContext('updateLiveBadge = function() {};', context);
});

test('home picker and watch controls expose pressed state without listbox semantics', () => {
  const regionFn = homeSource.slice(homeSource.indexOf('function buildRegionChips'), homeSource.indexOf('function filterProvinces'));
  const cropFn = homeSource.slice(homeSource.indexOf('function buildCropChips'), homeSource.indexOf('function renderVerdict'));
  const verdictFn = homeSource.slice(homeSource.indexOf('function renderVerdict'), homeSource.indexOf('function syncPickUI'));
  assert.match(regionFn, /setAttribute\('aria-pressed', on \? 'true' : 'false'\)/);
  assert.match(cropFn, /setAttribute\('aria-pressed', c\.id === state\.crop \? 'true' : 'false'\)/);
  assert.match(verdictFn, /setAttribute\('aria-pressed', inW \? 'true' : 'false'\)/);
  assert.doesNotMatch(homeSource, /role\s*=\s*["']listbox["']/i);
});

test('hydrateState gives valid URL selections precedence and falls back per invalid field', () => {
  const isolated = loadApp();
  const { context, localStorage } = isolated;
  localStorage.setItem('rtp_cfg_v2', JSON.stringify({ prov: 'rayong', crop: 'durian', grade: 'B' }));

  context.location.search = '?prov=chanthaburi&crop=mangosteen&grade=C';
  vm.runInContext('hydrateState()', context);
  assert.equal(vm.runInContext('JSON.stringify({ prov: state.prov, crop: state.crop, grade: state.grade })', context),
    JSON.stringify({ prov: 'chanthaburi', crop: 'mangosteen', grade: 'C' }));

  context.location.search = '?prov=not-a-province&crop=rice&grade=toString';
  vm.runInContext('hydrateState()', context);
  assert.equal(vm.runInContext('JSON.stringify({ prov: state.prov, crop: state.crop, grade: state.grade })', context),
    JSON.stringify({ prov: 'rayong', crop: 'rice', grade: 'B' }));
});

test('hydrateState tolerates null and non-object config before URLSearchParams hydration', () => {
  for (const persisted of ['null', '"not-an-object"', '[]']) {
    const isolated = loadApp();
    const { context, localStorage } = isolated;
    localStorage.setItem('rtp_cfg_v2', persisted);
    context.location.search = '?prov=trat&crop=rambutan&grade=D';
    assert.doesNotThrow(() => vm.runInContext('hydrateState()', context), persisted);
    assert.equal(vm.runInContext('state.prov', context), 'trat');
    assert.equal(vm.runInContext('state.crop', context), 'rambutan');
    assert.equal(vm.runInContext('state.grade', context), 'D');
  }
});

test('share payload includes selection, verdict, price, date, provenance, disclaimer, and deep link', () => {
  const isolated = loadApp();
  const { context } = isolated;
  vm.runInContext('toast = function() {};', context);
  vm.runInContext(`
    state.lang = 'en';
    state.prov = 'rayong';
    state.crop = 'durian';
    state.grade = 'B';
    location.href = 'https://example.test/rutun-price.html#verdict-sec';
    location.pathname = '/rutun-price.html';
    LiveData.ok = true;
    LiveData.map = { 'durian|rayong': { crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14' } };
  `, context);
  const payload = vm.runInContext('sharePayload()', context);

  assert.equal(payload.title, 'Harvest Trend');
  assert.equal(payload.url, 'https://example.test/rutun-price.html?prov=rayong&crop=durian&grade=B');
  assert.match(payload.text, /Rayong/);
  assert.match(payload.text, /Durian/);
  assert.match(payload.text, /THB\/kg/);
  assert.match(payload.text, /official/);
  assert.match(payload.text, /2026-08-14/);
  assert.match(payload.text, /financial advice|proof of live profit/i);
  assert.ok(payload.text.includes(payload.url), 'copy/LINE text includes the same deep link');

  vm.runInContext("LiveData.ok = false; state.crop = 'rubber';", context);
  const estimate = vm.runInContext('sharePayload()', context);
  assert.match(estimate.text, /mock|simulated|estimate/i);
  assert.doesNotMatch(estimate.text, /Real price|official/i);
  assert.doesNotMatch(estimate.url, /grade=/);

  vm.runInContext(`
    state.crop = 'durian';
    LiveData.ok = true;
    LiveData.map = { 'durian|rg:east': { crop: 'durian', prov: 'rg:east', price: 142, source: 'regional', date: '2026-08-14' } };
  `, context);
  const regional = vm.runInContext('sharePayload()', context);
  assert.match(regional.text, /current price ~142\.0 THB\/kg/);
  assert.match(regional.text, /regional reference · East/);
});

test('share adapters use the complete payload for Web Share, clipboard, and LINE', async () => {
  const isolated = loadApp();
  const { context } = isolated;
  vm.runInContext('toast = function() {};', context);
  vm.runInContext("state.lang = 'en'; state.prov = 'rayong'; state.crop = 'durian'; location.href = 'https://example.test/rutun-price.html';", context);
  const expected = vm.runInContext('sharePayload()', context);

  let shared = null;
  context.navigator.share = options => { shared = options; return Promise.resolve(); };
  context.shareVerdict();
  assert.deepEqual({ title: shared.title, text: shared.text, url: shared.url }, {
    title: expected.title, text: expected.text, url: expected.url
  });

  let copied = null;
  context.navigator.share = undefined;
  context.navigator.clipboard = { writeText(value) { copied = value; return Promise.resolve(); } };
  context.shareVerdict();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(copied, expected.text);

  let opened = null;
  context.window.open = url => { opened = url; };
  context.shareLine();
  assert.ok(opened.includes(encodeURIComponent(expected.text)), 'LINE receives the same complete text payload');
});

test('home renderHome immediately refreshes live note, badge, and source chips after selection changes', () => {
  const isolated = loadHome();
  const { context } = isolated;
  const view = registerLiveSurface(isolated);
  vm.runInContext(`
    state.lang = 'en';
    state.prov = 'rayong';
    state.crop = 'durian';
    LiveData.ok = true;
    LiveData.map = { 'durian|rayong': { crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14' } };
    renderVerdict = function() {};
    flashUpdate = function() {};
    updateLiveBadge();
  `, context);
  assert.match(view.chip.textContent, /official/);
  assert.match(view.badge.className, /on/);

  vm.runInContext("state.crop = 'rubber'; renderHome();", context);
  assert.equal(view.chip.removed, true);
  assert.equal(view.note.textContent, vm.runInContext('T.en.mockNote', context));
  assert.match(view.badge.className, /off/);
});

test('header language changes refresh live note, source, and badge copy after i18n', () => {
  const isolated = loadHome();
  const { context, document } = isolated;
  const view = registerLiveSurface(isolated);
  const enButton = document.register(makeElement('button', 'lang-btn'));
  enButton.dataset.lang = 'en';
  vm.runInContext(`
    state.lang = 'th';
    state.prov = 'rayong';
    state.crop = 'durian';
    LiveData.ok = true;
    LiveData.map = { 'durian|rayong': { crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14' } };
    updateLiveBadge();
    initHeaderControls(function() {});
  `, context);
  enButton.dispatch('click', { target: enButton });

  assert.equal(document.documentElement.lang, 'en');
  assert.equal(view.note.textContent, vm.runInContext('T.en.liveNote', context));
  assert.match(view.chip.textContent, /Real price/);
  assert.equal(view.badgeTitle.textContent, vm.runInContext('T.en.lbLiveTitle', context));
});

test('watch toggle announces a storage failure only after store.set reports false', () => {
  const isolated = loadHome();
  const { context, localStorage } = isolated;
  const messages = [];
  context.__messages = messages;
  vm.runInContext(`
    toast = message => __messages.push(message);
    renderVerdict = function() {};
    state.prov = 'rayong';
    state.crop = 'durian';
  `, context);
  localStorage.fail = true;
  context.toggleWatch();

  const failure = vm.runInContext('T.th.watchSaveFail', context);
  assert.ok(failure, 'a localized storage-failure message exists');
  assert.deepEqual(messages, [failure]);
  assert.notEqual(messages[0], vm.runInContext('T.th.watchAdded', context));
});

test('gpsLocate uses the real UI helper and restores idle for every geolocation outcome', () => {
  const outcomes = [
    handlers => handlers.success({ coords: { latitude: 12.68, longitude: 101.28 } }),
    handlers => handlers.error({ code: 1 }),
    handlers => handlers.error({ code: 2 }),
    handlers => handlers.error({ code: 3 }),
    handlers => handlers.error({ code: 99 })
  ];

  outcomes.forEach(finish => {
    const isolated = loadHome();
    const { context, document } = isolated;
    const button = makeElement('button');
    button.appendChild(makeElement('span'));
    document.register(button, 'gps-btn');
    vm.runInContext('toast = function() {}; syncPickUI = function() {}; renderHome = function() {};', context);
    let handlers;
    context.navigator.userAgent = '';
    context.navigator.geolocation = {
      getCurrentPosition(success, error) { handlers = { success, error }; }
    };

    context.gpsLocate();
    assert.equal(button.dataset.uiState, 'busy');
    assert.equal(button.disabled, true);
    assert.equal(button.getAttribute('aria-busy'), 'true');
    assert.equal(button.querySelector('span').textContent, vm.runInContext('T.th.gpsBusy', context));
    vm.runInContext("state.lang = 'en';", context);
    finish(handlers);
    assert.equal(button.dataset.uiState, 'idle');
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-busy'), 'false');
    assert.equal(button.querySelector('span').textContent, vm.runInContext('T.en.gpsBtn', context));
  });

  const throwing = loadHome();
  const throwingButton = makeElement('button');
  throwingButton.appendChild(makeElement('span'));
  throwing.document.register(throwingButton, 'gps-btn');
  vm.runInContext('toast = function() {}; navigator.userAgent = ""; navigator.geolocation = { getCurrentPosition() { throw new Error("gps unavailable"); } };', throwing.context);
  throwing.context.gpsLocate();
  assert.equal(throwingButton.dataset.uiState, 'idle');
  assert.equal(throwingButton.disabled, false);
  assert.equal(throwingButton.querySelector('span').textContent, vm.runInContext('T.th.gpsBtn', throwing.context));

  const missing = loadHome();
  const missingButton = makeElement('button');
  missingButton.appendChild(makeElement('span'));
  missing.document.register(missingButton, 'gps-btn');
  vm.runInContext('toast = function() {}; navigator.geolocation = undefined;', missing.context);
  missing.context.gpsLocate();
  assert.equal(missingButton.dataset.uiState, 'idle');
});

test('home verdict navigation delegates to UI.scrollTo and preserves reduced-motion behavior', () => {
  assert.ok((homeSource.match(/UI\.scrollTo\(\$\('verdict-sec'\)\)/g) || []).length >= 2);
  assert.doesNotMatch(homeSource, /\$\('verdict-sec'\)\.scrollIntoView/);
  assert.match(appSource, /prefers-reduced-motion: reduce/);
});

test('home report and chart navigation persist the selected grade', () => {
  const navigation = homeSource.slice(homeSource.indexOf("$('scroll-report')"), homeSource.indexOf('initHeaderControls'));
  assert.equal((navigation.match(/persistCfg\(\{ prov: state\.prov, crop: state\.crop, grade: state\.grade \}\);/g) || []).length, 2);
});

test('report and watch pages have one primary heading and native watch controls', () => {
  for (const [name, source, id] of [['report', reportSource, 'report-title'], ['watch', watchSource, 'watch-title']]) {
    assert.equal((source.match(/<h1\b/g) || []).length, 1, name + ' keeps one h1');
    assert.match(source, new RegExp('<h1[^>]*id="' + id + '"'));
  }
  assert.match(reportSource, /<h2[^>]*data-i18n="repListT"/);
  assert.doesNotMatch(reportSource, /<h3[^>]*data-i18n="repListT"/);
  assert.doesNotMatch(watchSource, /role\s*=\s*["'](?:listbox|button)["']/i);

  const isolated = loadWatch();
  const { context, localStorage, document } = isolated;
  localStorage.setItem('rtp_watch_v2', JSON.stringify([{ p: 'rayong', c: 'durian' }]));
  vm.runInContext("state.lang = 'en'; renderWatch();", context);
  const item = document.getElementById('watch-row').children[0];
  const link = item && item.querySelector('a');
  const remove = item && item.querySelector('button');
  assert.ok(link, 'valid watch item has a native open link');
  assert.ok(remove, 'valid watch item has a separate native remove button');
  assert.equal(link.tagName, 'A');
  assert.equal(remove.tagName, 'BUTTON');
  assert.equal(link.getAttribute('href'), 'rutun-price.html?prov=rayong&crop=durian#verdict-sec');
  assert.equal(remove.parentElement, item, 'remove is not nested in the link');
});

test('stored report values, including notes, render as literal text nodes', () => {
  const isolated = loadReport();
  const { context, localStorage, document } = isolated;
  const note = '<img src=x onerror=globalThis.__xss=1>';
  const rawMarkup = '<b>stored-value</b>';
  localStorage.setItem('rtp_reports_v2', JSON.stringify([{
    p: rawMarkup,
    c: '<i>crop</i>',
    price: '<strong>150</strong>',
    date: '<em>today</em>',
    note
  }]));
  vm.runInContext('renderReports()', context);

  const item = document.getElementById('rep-list').children[0];
  assert.ok(item, 'stored report is rendered');
  assert.equal(item.innerHTML, '', 'report row does not interpolate stored values into HTML');
  assert.equal(item.querySelector('.rp-line1').textContent, rawMarkup + ' · <i>crop</i>');
  assert.equal(item.querySelector('.rp-line2').textContent, '<em>today</em> · ' + note);
  assert.equal(item.querySelector('.rp-price').textContent, '<strong>150</strong>');
  assert.equal(item.querySelectorAll('img').length, 0, 'a note cannot create an image element');
});

test('report filters malformed entries before empty-state and preserves stored delete indexes', () => {
  const isolated = loadReport();
  const { context, document, localStorage } = isolated;
  localStorage.setItem('rtp_reports_v2', JSON.stringify([
    null,
    { p: 'rayong', c: 'durian', price: '150', date: 'today', note: '' },
    { p: 'rayong', c: 'durian' },
    'not-an-object'
  ]));

  vm.runInContext('renderReports()', context);
  const row = document.getElementById('rep-list');
  assert.equal(row.children.length, 1, 'only the report with a price renders');
  assert.equal(document.getElementById('rep-empty').hidden, true, 'valid reports hide the empty state');

  const remove = row.children[0].querySelector('button');
  assert.equal(remove.dataset.ri, '1', 'delete action keeps the original storage index');
  row.dispatch('click', {
    target: remove,
    preventDefault() {},
    stopPropagation() {}
  });

  const remaining = JSON.parse(localStorage.getItem('rtp_reports_v2'));
  assert.equal(remaining.length, 3, 'deleting a valid row does not delete a preceding malformed entry');
  assert.equal(remaining.some(entry => entry && entry.price === '150'), false);
  assert.equal(row.children.length, 0, 'no malformed rows render after the valid report is removed');
  assert.equal(document.getElementById('rep-empty').hidden, false, 'only malformed entries show the empty state');
});

test('invalid report price preserves input, associates an error, and clears after correction', () => {
  const isolated = loadReport();
  const { context, document } = isolated;
  const price = document.getElementById('rep-price');
  const note = document.getElementById('rep-note');
  const error = document.getElementById('rep-price-error');
  price.value = '0';
  note.value = 'keep this';
  vm.runInContext('submitReport({ preventDefault() {} })', context);

  assert.equal(price.value, '0', 'invalid input is preserved');
  assert.equal(note.value, 'keep this', 'other entered data is preserved');
  assert.equal(price.getAttribute('aria-invalid'), 'true');
  assert.equal(price.getAttribute('aria-describedby'), 'rep-price-error');
  assert.equal(error.hidden, false);
  assert.equal(error.textContent, vm.runInContext('T.th.repBad', context));
  assert.equal(price.focused, true, 'invalid price receives focus');

  price.value = '-1';
  price.dispatch('input', { target: price });
  assert.equal(error.hidden, false, 'changing to another invalid value keeps the error visible');
  assert.equal(price.getAttribute('aria-invalid'), 'true');

  price.value = '';
  price.dispatch('input', { target: price });
  assert.equal(error.hidden, true, 'empty input clears the field error');
  assert.equal(price.getAttribute('aria-invalid'), 'false');

  price.value = '150';
  price.dispatch('input', { target: price });
  assert.equal(error.hidden, true, 'corrected input clears the field error');
  assert.equal(price.getAttribute('aria-invalid'), 'false');
});

test('report save and delete only announce success after storage succeeds', () => {
  const isolated = loadReport();
  const { context, document, localStorage } = isolated;
  const messages = [];
  context.__messages = messages;
  vm.runInContext('toast = message => __messages.push(message);', context);
  const price = document.getElementById('rep-price');
  const note = document.getElementById('rep-note');
  price.value = '150';
  note.value = 'entered note';

  localStorage.fail = true;
  vm.runInContext('submitReport({ preventDefault() {} })', context);
  assert.equal(price.value, '150', 'failed storage preserves price');
  assert.equal(note.value, 'entered note', 'failed storage preserves note');
  assert.equal(messages.at(-1), vm.runInContext('T.th.storageSaveFail', context));
  assert.notEqual(messages.at(-1), vm.runInContext('T.th.repSaved', context));

  localStorage.fail = false;
  vm.runInContext('submitReport({ preventDefault() {} })', context);
  assert.equal(price.value, '', 'successful storage clears price');
  assert.equal(note.value, '', 'successful storage clears note');
  assert.equal(messages.at(-1), vm.runInContext('T.th.repSaved', context));

  const remove = document.getElementById('rep-list').children[0].querySelector('button');
  localStorage.fail = true;
  document.getElementById('rep-list').dispatch('click', {
    target: remove,
    preventDefault() {},
    stopPropagation() {}
  });
  assert.equal(JSON.parse(localStorage.getItem('rtp_reports_v2')).length, 1, 'failed delete keeps stored report');
  assert.equal(messages.at(-1), vm.runInContext('T.th.storageDeleteFail', context));
  assert.notEqual(messages.at(-1), vm.runInContext('T.th.del', context));
});

test('watch filters invalid stored entries before empty-state calculation and removal never navigates', () => {
  const isolated = loadWatch();
  const { context, document, localStorage } = isolated;
  const row = document.getElementById('watch-row');
  const empty = document.getElementById('watch-empty');
  localStorage.setItem('rtp_watch_v2', JSON.stringify([
    { p: 'missing-province', c: 'durian' },
    { p: 'rayong', c: 'durian' },
    { p: 'rayong', c: 'missing-crop' }
  ]));
  vm.runInContext("state.lang = 'en'; renderWatch();", context);
  assert.equal(row.children.length, 1, 'only valid watch entries render');
  assert.equal(empty.hidden, true, 'a valid watch entry hides the empty state');

  localStorage.setItem('rtp_watch_v2', JSON.stringify([{ p: 'missing-province', c: 'durian' }]));
  vm.runInContext('renderWatch()', context);
  assert.equal(row.children.length, 0);
  assert.equal(empty.hidden, false, 'only invalid entries show the truthful empty state');

  localStorage.setItem('rtp_watch_v2', JSON.stringify([{ p: 'rayong', c: 'durian' }]));
  vm.runInContext('renderWatch()', context);
  const item = row.children[0];
  const remove = item.querySelector('button');
  assert.equal(remove.dataset.rm, 'rayong|durian');
  assert.equal(remove.closest('[data-rm]'), remove);
  const before = 'rutun-price.html?before=remove';
  context.location.href = before;
  row.dispatch('click', {
    target: remove,
    preventDefault() {},
    stopPropagation() {}
  });
  assert.equal(context.location.href, before, 'remove click never navigates');
  assert.equal(row.children.length, 0);
  assert.equal(document.getElementById('watch-status').textContent, vm.runInContext('T.en.watchRemoved', context));
});

test('watch exposes exact source labels and a distinct seasonal-estimate label', () => {
  const isolated = loadWatch();
  const { context, document, localStorage } = isolated;
  localStorage.setItem('rtp_watch_v2', JSON.stringify([{ p: 'rayong', c: 'durian' }]));
  vm.runInContext(`
    state.lang = 'en';
    LiveData.ok = true;
    LiveData.map = { 'durian|rayong': { crop: 'durian', prov: 'rayong', price: 150, source: 'official', date: '2026-08-14' } };
    renderWatch();
  `, context);
  const source = document.getElementById('watch-row').children[0].querySelector('.watch-source');
  assert.equal(source.textContent, vm.runInContext("LiveData.label('durian', 'rayong')", context));
  assert.match(source.textContent, /Real price/);

  vm.runInContext('LiveData.ok = false; renderWatch();', context);
  const estimateSource = document.getElementById('watch-row').children[0].querySelector('.watch-source');
  assert.equal(estimateSource.textContent, vm.runInContext('T.en.estimateLabel', context));
  assert.doesNotMatch(estimateSource.className, /live-src/);
  assert.notEqual(vm.runInContext("LiveData.label('durian', 'rayong')", context), estimateSource.textContent);
});

test('watch renders rg:* provenance with exact, regional, then national precedence', () => {
  const isolated = loadWatch();
  const { context, document, localStorage } = isolated;
  const live = vm.runInContext('LiveData', context);
  localStorage.setItem('rtp_watch_v2', JSON.stringify([{ p: 'rayong', c: 'durian' }]));

  vm.runInContext(`
    state.lang = 'en';
    LiveData.ok = true;
    LiveData.map = {
      'durian|rg:*': { crop: 'durian', prov: 'rg:*', price: 139, source: 'national-official', date: '2026-08-14' },
      'durian|rg:east': { crop: 'durian', prov: 'rg:east', price: 142, source: 'regional-official', date: '2026-08-14' },
      'durian|rayong': { crop: 'durian', prov: 'rayong', price: 150, source: 'exact-official', date: '2026-08-14' }
    };
    renderWatch();
  `, context);

  const source = () => document.getElementById('watch-row').children[0].querySelector('.watch-source').textContent;
  assert.equal(live.get('durian', 'rayong').price, 150, 'exact province data wins');
  assert.match(source(), /exact-official/);

  delete live.map['durian|rayong'];
  vm.runInContext('renderWatch()', context);
  assert.equal(live.get('durian', 'rayong').price, 142, 'matching region data wins over national data');
  assert.match(source(), /regional-official/);
  assert.match(source(), /regional reference · East/);

  delete live.map['durian|rg:east'];
  vm.runInContext('renderWatch()', context);
  assert.equal(live.get('durian', 'rayong').price, 139, 'rg:* national data is used as the final fallback');
  assert.match(source(), /national-official/);
  assert.match(source(), /national reference/);
});

test('watch deletion failure keeps the item and announces no removal success', () => {
  const isolated = loadWatch();
  const { context, document, localStorage } = isolated;
  localStorage.setItem('rtp_watch_v2', JSON.stringify([{ p: 'rayong', c: 'durian' }]));
  vm.runInContext("state.lang = 'en'; renderWatch();", context);

  const row = document.getElementById('watch-row');
  const remove = row.children[0].querySelector('button');
  const messages = [];
  context.__messages = messages;
  vm.runInContext('toast = message => __messages.push(message);', context);
  localStorage.fail = true;

  row.dispatch('click', {
    target: remove,
    preventDefault() {},
    stopPropagation() {}
  });

  assert.equal(row.children.length, 1, 'failed storage keeps the watch item rendered');
  assert.equal(JSON.parse(localStorage.getItem('rtp_watch_v2')).length, 1, 'failed storage keeps the item persisted');
  assert.equal(document.getElementById('watch-status').textContent, vm.runInContext('T.en.storageDeleteFail', context));
  assert.deepEqual(messages, [vm.runInContext('T.en.storageDeleteFail', context)]);
  assert.equal(messages.includes(vm.runInContext('T.en.watchRemoved', context)), false, 'failed deletion never announces removal');
});

test('watch remove has an explicit 44px target and open action remains a native link', () => {
  assert.match(stylesSource, /\.watch-remove\s*\{[^}]*min-width\s*:\s*44px[^}]*min-height\s*:\s*44px/s);
  assert.match(stylesSource, /\.watch-open:focus-visible|a:focus-visible/);
  assert.match(watchInlineSource, /document\.createElement\('a'\)/);
  assert.match(watchInlineSource, /document\.createElement\('button'\)/);
});

test('report delete and watch open hit areas, plus status semantics, are source contracts', () => {
  assert.match(stylesSource, /\.rep-del\s*\{[^}]*min-width\s*:\s*44px[^}]*min-height\s*:\s*44px/s);
  assert.match(stylesSource, /\.watch-open\s*\{[^}]*min-width\s*:\s*44px[^}]*min-height\s*:\s*44px/s);
  assert.match(reportSource, /<p class="visually-hidden" id="rep-status" role="status" aria-live="polite"/);
  assert.match(watchSource, /<div class="watch-row" id="watch-row" aria-live="polite"/);
  assert.match(watchSource, /<p class="watch-empty" id="watch-empty" role="status" aria-live="polite"/);
  assert.match(watchSource, /<p class="visually-hidden" id="watch-status" role="status" aria-live="polite"/);
  assert.match(reportInlineSource, /announceReport\(t\.repSaved\)/);
  assert.match(reportInlineSource, /announceReport\(t\.storageSaveFail\)/);
  assert.match(reportInlineSource, /announceReport\(T\[state\.lang\]\.storageDeleteFail\)/);
  assert.match(watchInlineSource, /announceWatch\(T\[state\.lang\]\.watchRemoved\)/);
  assert.match(watchInlineSource, /announceWatch\(T\[state\.lang\]\.storageDeleteFail\)/);
});
