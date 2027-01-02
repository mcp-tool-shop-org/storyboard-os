// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematicUxHooks.dom.test.tsx ───────────────────────────────────────────
//
// Mounted React 19 DOM integration tests (zero extra test dependencies) proving
// all three UX hook integrations across CinematicProjectBoard,
// CinematicStoryboardCanvas, and CinematicShotEditPanel:
//   1. [P1] 5333d419 — Shared `useEditPanelSession` dirty guard across canvas
//      clicks, Escape, drawer toggles, and Reel sequence switches + clean close
//      + frame deletion + `useRevisionResync` on Undo/Redo.
//   2. [P2] 65bd859e & [P2] 0cc0f7b7 — Shared `useBoardShortcuts` (F/0/+/-/
//      Delete/Escape/P/E) guarded by `isEditableKeyboardTarget` and open modal
//      `PatchReviewDrawer` (`isModalDialogOpen`).
//   3. [P2] 65bd859e — Shared `usePersistedBoardView` restoring saved viewport
//      on mount AND reloading per-sequence saved viewports on Reel swap.
//
// ─────────────────────────────────────────────────────────────────────────────

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Ensure React 19 initializes with canUseDOM=true and input-event support
// before `react-dom/client` is imported in Node Vitest.
const bootDom = vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  const hadWindow = 'window' in g;
  const origWindow = g.window;
  const origDocument = g.document;
  if (!g.window) {
    const bootDoc = {
      oninput: null,
      onchange: null,
      createElement: () => ({ style: {}, setAttribute() {} }),
    };
    g.window = { document: bootDoc };
    g.document = bootDoc;
  }
  return { hadWindow, origWindow, origDocument };
});

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IDBFactory } from 'fake-indexeddb';
import {
  addSequenceToProject,
  createCinematicProject,
} from '@storyboard-os/cinematic-domain';
import {
  getCinematicProject,
  hydrateCinematicStore,
  resetCinematicStoreCache,
  saveCinematicProjectAsync,
} from '../lib/projectStorage';

// ── Mock react-konva so real @storyboard-os/canvas StoryboardCanvas runs ─────

interface FakeStageHandle {
  _scale: number;
  _x: number;
  _y: number;
  scale: (pt: { x: number; y: number }) => void;
  scaleX: () => number;
  position: (pt: { x: number; y: number }) => void;
  x: () => number;
  y: () => number;
  batchDraw: () => void;
  getPointerPosition: () => { x: number; y: number };
  container: () => { style: { cursor: string } };
  getStage: () => FakeStageHandle;
}

const konvaSpy = vi.hoisted(() => ({
  stageHandle: null as FakeStageHandle | null,
  stageClick: null as ((e: unknown) => void) | null,
  frameClickById: new Map<string, () => void>(),
  connectionClickById: new Map<string, () => void>(),
}));

vi.mock('react-konva', async () => {
  const ReactMod = await import('react');

  const Stage = ReactMod.forwardRef(function MockStage(
    props: Record<string, unknown>,
    ref: React.ForwardedRef<FakeStageHandle>,
  ) {
    const handleRef = ReactMod.useRef<FakeStageHandle | null>(null);
    if (!handleRef.current) {
      const h: FakeStageHandle = {
        _scale: 1,
        _x: 0,
        _y: 0,
        scale(pt) {
          h._scale = pt.x;
        },
        scaleX() {
          return h._scale;
        },
        position(pt) {
          h._x = pt.x;
          h._y = pt.y;
        },
        x() {
          return h._x;
        },
        y() {
          return h._y;
        },
        batchDraw() {},
        getPointerPosition() {
          return { x: 500, y: 350 };
        },
        container() {
          return { style: { cursor: '' } };
        },
        getStage() {
          return h;
        },
      };
      handleRef.current = h;
    }
    konvaSpy.stageHandle = handleRef.current;
    konvaSpy.stageClick = (props.onClick as ((e: unknown) => void) | undefined) ?? null;
    ReactMod.useImperativeHandle(ref, () => handleRef.current!, []);
    return ReactMod.createElement('div', { 'data-mock-stage': 'true' }, props.children as React.ReactNode);
  });

  const Layer = (props: Record<string, unknown>) =>
    ReactMod.createElement('div', { 'data-mock-layer': 'true' }, props.children as React.ReactNode);

  const Group = ReactMod.forwardRef(function MockGroup(
    props: Record<string, unknown>,
    ref: React.ForwardedRef<unknown>,
  ) {
    const name = typeof props.name === 'string' ? props.name : undefined;
    if (name && typeof props.onClick === 'function') {
      konvaSpy.frameClickById.set(name, () => (props.onClick as (e: unknown) => void)({ cancelBubble: false }));
    }
    ReactMod.useImperativeHandle(
      ref,
      () => ({
        x: () => Number(props.x ?? 0),
        y: () => Number(props.y ?? 0),
        position: () => {},
        getLayer: () => ({ batchDraw: () => {} }),
      }),
      [props.x, props.y],
    );
    return ReactMod.createElement('div', { 'data-mock-group': 'true' }, props.children as React.ReactNode);
  });

  const Arrow = (props: Record<string, unknown>) => {
    const name = typeof props.name === 'string' ? props.name : undefined;
    if (name && typeof props.onClick === 'function') {
      konvaSpy.connectionClickById.set(name, () => (props.onClick as (e: unknown) => void)({ cancelBubble: false }));
    }
    return null;
  };

  const Leaf = () => null;
  return { Stage, Layer, Group, Rect: Leaf, Text: Leaf, Arrow };
});

import CinematicProjectBoard from './projects/CinematicProjectBoard';
import CinematicShotEditPanel from './projects/CinematicShotEditPanel';

// ── Lightweight interactive DOM harness for React 19 createRoot ──────────────

class MiniEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  target: unknown = null;
  currentTarget: unknown = null;
  _stopPropagation = false;
  _stopImmediatePropagation = false;
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;

  constructor(
    type: string,
    init?: {
      bubbles?: boolean;
      cancelable?: boolean;
      key?: string;
      ctrlKey?: boolean;
      metaKey?: boolean;
      shiftKey?: boolean;
      altKey?: boolean;
    },
  ) {
    this.type = type;
    this.bubbles = Boolean(init?.bubbles);
    this.cancelable = Boolean(init?.cancelable);
    this.key = init?.key ?? '';
    this.ctrlKey = Boolean(init?.ctrlKey);
    this.metaKey = Boolean(init?.metaKey);
    this.shiftKey = Boolean(init?.shiftKey);
    this.altKey = Boolean(init?.altKey);
  }

  preventDefault(): void {
    if (this.cancelable) this.defaultPrevented = true;
  }

  stopPropagation(): void {
    this._stopPropagation = true;
  }

  stopImmediatePropagation(): void {
    this._stopPropagation = true;
    this._stopImmediatePropagation = true;
  }
}

type ListenerFn = (e: unknown) => void;

function matchesSimplePart(el: MiniNode, part: string): boolean {
  if (el.nodeType !== 1) return false;
  let rest = part.trim();
  if (!rest) return false;

  const notMatches: string[] = [];
  rest = rest.replace(/:not\(([^)]+)\)/g, (_m, inner: string) => {
    notMatches.push(inner);
    return '';
  });

  const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }

  const attrRegex = /\[([^\]=^]+)(?:(\^?=)"([^"]*)")?\]/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(rest)) !== null) {
    const [, attrName, op, expected] = m;
    const actual = el.getAttribute(attrName);
    if (op === undefined) {
      if (actual === null) return false;
    } else if (op === '^=') {
      if (actual === null || !actual.startsWith(expected)) return false;
    } else if (actual !== expected) {
      return false;
    }
  }

  for (const neg of notMatches) {
    if (matchesSimplePart(el, neg)) return false;
  }
  return true;
}

function matchesSelector(el: MiniNode, selector: string): boolean {
  return selector
    .split(',')
    .map((s) => s.trim())
    .some((s) => matchesSimplePart(el, s));
}

class MiniNode {
  nodeType: number;
  nodeName: string;
  tagName: string;
  ownerDocument: MiniDocument | null = null;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  nodeValue: string | null = null;
  style: Record<string, unknown> = {};
  attrs = new Map<string, string>();
  captureListeners = new Map<string, Set<ListenerFn>>();
  bubbleListeners = new Map<string, Set<ListenerFn>>();
  hidden = false;
  tabIndex = -1;
  isContentEditable = false;

  constructor(nodeType: number, name: string, doc: MiniDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = name;
    this.tagName = name;
    this.ownerDocument = doc;
  }

  get parentElement(): MiniNode | null {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get isConnected(): boolean {
    let cur: MiniNode | null = this;
    while (cur) {
      if (cur === this.ownerDocument) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): MiniNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return i >= 0 ? (this.parentNode.childNodes[i + 1] ?? null) : null;
  }
  get previousSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return i > 0 ? (this.parentNode.childNodes[i - 1] ?? null) : null;
  }
  get textContent(): string {
    if (this.nodeType === 3) return this.nodeValue ?? '';
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    if (this.nodeType === 3) {
      this.nodeValue = v;
      return;
    }
    this.childNodes = [];
    if (v) {
      const txt = new MiniNode(3, '#text', this.ownerDocument);
      txt.nodeValue = v;
      this.appendChild(txt);
    }
  }
  get disabled(): boolean {
    return this.attrs.has('disabled');
  }
  set disabled(v: boolean) {
    if (v) this.attrs.set('disabled', '');
    else this.attrs.delete('disabled');
  }

  appendChild(child: MiniNode): MiniNode {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  insertBefore(child: MiniNode, before: MiniNode | null): MiniNode {
    if (!before) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    const idx = this.childNodes.indexOf(before);
    child.parentNode = this;
    if (idx < 0) this.childNodes.push(child);
    else this.childNodes.splice(idx, 0, child);
    return child;
  }
  removeChild(child: MiniNode): MiniNode {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) this.childNodes.splice(idx, 1);
    child.parentNode = null;
    return child;
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, String(v));
    if (k === 'tabindex') this.tabIndex = Number(v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  addEventListener(
    type: string,
    fn: ListenerFn | { handleEvent: ListenerFn },
    options?: boolean | { capture?: boolean },
  ): void {
    const handler = typeof fn === 'function' ? fn : (e: unknown) => fn.handleEvent(e);
    const capture = options === true || (typeof options === 'object' && Boolean(options?.capture));
    const map = capture ? this.captureListeners : this.bubbleListeners;
    let set = map.get(type);
    if (!set) {
      set = new Set();
      map.set(type, set);
    }
    set.add(handler);
  }
  removeEventListener(
    type: string,
    fn: ListenerFn | { handleEvent: ListenerFn },
    options?: boolean | { capture?: boolean },
  ): void {
    const capture = options === true || (typeof options === 'object' && Boolean(options?.capture));
    const map = capture ? this.captureListeners : this.bubbleListeners;
    map.get(type)?.delete(fn as ListenerFn);
  }
  dispatchEvent(evt: MiniEvent): boolean {
    if (!evt.target) evt.target = this;
    const chain: MiniNode[] = [];
    let cur: MiniNode | null = this;
    while (cur) {
      chain.push(cur);
      cur = cur.parentNode;
    }
    const win = this.ownerDocument?.defaultView as MiniWindow | undefined;
    // Capture: window -> document -> ... -> target
    if (win) {
      win._invoke(evt.type, true, evt);
    }
    for (let i = chain.length - 1; i >= 0 && !evt._stopPropagation; i--) {
      const node = chain[i];
      evt.currentTarget = node;
      for (const fn of Array.from(node.captureListeners.get(evt.type) ?? [])) {
        fn(evt);
        if (evt._stopImmediatePropagation) break;
      }
    }
    // Target + bubble: target -> ... -> document -> window
    for (let i = 0; i < chain.length && !evt._stopPropagation; i++) {
      if (i > 0 && !evt.bubbles) break;
      const node = chain[i];
      evt.currentTarget = node;
      for (const fn of Array.from(node.bubbleListeners.get(evt.type) ?? [])) {
        fn(evt);
        if (evt._stopImmediatePropagation) break;
      }
    }
    if (win && evt.bubbles && !evt._stopPropagation) {
      win._invoke(evt.type, false, evt);
    }
    return !evt.defaultPrevented;
  }
  contains(other: MiniNode | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  closest(selector: string): MiniNode | null {
    let cur: MiniNode | null = this;
    while (cur) {
      if (cur.nodeType === 1 && matchesSelector(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selector: string): MiniNode[] {
    const out: MiniNode[] = [];
    const walk = (node: MiniNode) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1 && matchesSelector(child, selector)) {
          out.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): MiniNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  focus(): void {
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
    }
  }
  blur(): void {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }
  click(): void {
    if (this.disabled) return;
    const evt = new MiniEvent('click', { bubbles: true, cancelable: true });
    this.dispatchEvent(evt);
    if (!evt.defaultPrevented && this.tagName === 'BUTTON') {
      const btnType = (this.getAttribute('type') ?? 'submit').toLowerCase();
      if (btnType === 'submit') {
        const form = this.closest('form');
        if (form) {
          form.dispatchEvent(new MiniEvent('submit', { bubbles: true, cancelable: true }));
        }
      }
    }
  }
}

class MiniInputElement extends MiniNode {
  _rawValue = '';
  _rawChecked = false;
  defaultValue = '';
  defaultChecked = false;
  type = 'text';

  get value(): string {
    return this._rawValue;
  }
  set value(v: string) {
    this._rawValue = String(v ?? '');
  }
  get checked(): boolean {
    return this._rawChecked;
  }
  set checked(v: boolean) {
    this._rawChecked = Boolean(v);
  }
}

class MiniTextAreaElement extends MiniNode {
  _rawValue = '';
  defaultValue = '';

  get value(): string {
    return this._rawValue;
  }
  set value(v: string) {
    this._rawValue = String(v ?? '');
  }
}

class MiniOptionElement extends MiniNode {
  _rawValue?: string;
  selected = false;
  defaultSelected = false;
  get value(): string {
    return this._rawValue ?? this.getAttribute('value') ?? this.textContent;
  }
  set value(v: string) {
    this._rawValue = String(v ?? '');
  }
}

class MiniSelectElement extends MiniNode {
  _rawValue = '';
  multiple = false;

  get value(): string {
    return this._rawValue;
  }
  set value(v: string) {
    this._rawValue = String(v ?? '');
  }
  get options(): MiniOptionElement[] {
    return this.querySelectorAll('option') as MiniOptionElement[];
  }
  get selectedIndex(): number {
    return this.options.findIndex((o) => o.selected);
  }
}
class MiniIFrameElement extends MiniNode {}

class MiniDocument extends MiniNode {
  defaultView: MiniWindow;
  documentElement: MiniNode;
  body: MiniNode;
  activeElement: MiniNode | null = null;
  oninput: unknown = null;
  onchange: unknown = null;

  constructor(win: MiniWindow) {
    super(9, '#document', null);
    this.ownerDocument = this;
    this.defaultView = win;
    this.documentElement = new MiniNode(1, 'HTML', this);
    this.body = new MiniNode(1, 'BODY', this);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
    this.activeElement = this.body;
  }

  createElement(tag: string): MiniNode {
    const upper = tag.toUpperCase();
    if (upper === 'INPUT') return new MiniInputElement(1, upper, this);
    if (upper === 'TEXTAREA') return new MiniTextAreaElement(1, upper, this);
    if (upper === 'SELECT') return new MiniSelectElement(1, upper, this);
    if (upper === 'OPTION') return new MiniOptionElement(1, upper, this);
    if (upper === 'IFRAME') return new MiniIFrameElement(1, upper, this);
    return new MiniNode(1, upper, this);
  }
  createElementNS(_ns: string, tag: string): MiniNode {
    return new MiniNode(1, tag.toUpperCase(), this);
  }
  createTextNode(text: string): MiniNode {
    const n = new MiniNode(3, '#text', this);
    n.nodeValue = String(text);
    return n;
  }
  createComment(data: string): MiniNode {
    const n = new MiniNode(8, '#comment', this);
    n.nodeValue = String(data);
    return n;
  }
}

class MiniStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
  key(i: number): string | null {
    return Array.from(this.map.keys())[i] ?? null;
  }
}

class MiniWindow {
  captureListeners = new Map<string, Set<ListenerFn>>();
  bubbleListeners = new Map<string, Set<ListenerFn>>();
  document!: MiniDocument;
  location = { search: '', pathname: '/projects/board', href: 'http://localhost/projects/board' };
  history = {
    replaceState: (_data: unknown, _unused: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const qIdx = url.indexOf('?');
        this.location.search = qIdx >= 0 ? url.slice(qIdx) : '';
        this.location.pathname = qIdx >= 0 ? url.slice(0, qIdx) : url;
      }
    },
  };
  innerWidth = 1440;
  innerHeight = 900;
  sessionStorage = new MiniStorage();
  Node = MiniNode;
  Element = MiniNode;
  HTMLElement = MiniNode;
  HTMLInputElement = MiniInputElement;
  HTMLTextAreaElement = MiniTextAreaElement;
  HTMLSelectElement = MiniSelectElement;
  HTMLIFrameElement = MiniIFrameElement;
  Event = MiniEvent;
  KeyboardEvent = MiniEvent;
  requestAnimationFrame!: (cb: FrameRequestCallback) => number;
  cancelAnimationFrame!: (id: number) => void;

  matchMedia() {
    return {
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    };
  }
  getComputedStyle() {
    return { display: 'block', visibility: 'visible' };
  }
  addEventListener(
    type: string,
    fn: ListenerFn,
    options?: boolean | { capture?: boolean },
  ): void {
    const capture = options === true || (typeof options === 'object' && Boolean(options?.capture));
    const map = capture ? this.captureListeners : this.bubbleListeners;
    let set = map.get(type);
    if (!set) {
      set = new Set();
      map.set(type, set);
    }
    set.add(fn);
  }
  removeEventListener(
    type: string,
    fn: ListenerFn,
    options?: boolean | { capture?: boolean },
  ): void {
    const capture = options === true || (typeof options === 'object' && Boolean(options?.capture));
    const map = capture ? this.captureListeners : this.bubbleListeners;
    map.get(type)?.delete(fn);
  }
  _invoke(type: string, capture: boolean, evt: MiniEvent): void {
    const map = capture ? this.captureListeners : this.bubbleListeners;
    evt.currentTarget = this;
    for (const fn of Array.from(map.get(type) ?? [])) {
      fn(evt);
      if (evt._stopImmediatePropagation) break;
    }
  }
  dispatchEvent(evt: MiniEvent): boolean {
    if (!evt.target) evt.target = this;
    this._invoke(evt.type, true, evt);
    if (!evt._stopPropagation) {
      this._invoke(evt.type, false, evt);
    }
    return !evt.defaultPrevented;
  }
}

function installTestDom(search: string) {
  const g = globalThis as Record<string, unknown>;
  const savedKeys = [
    'window',
    'document',
    'sessionStorage',
    'Node',
    'Element',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLTextAreaElement',
    'HTMLSelectElement',
    'HTMLIFrameElement',
    'Event',
    'KeyboardEvent',
    'ResizeObserver',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'IS_REACT_ACT_ENVIRONMENT',
  ];
  const saved = Object.fromEntries(savedKeys.map((k) => [k, g[k]]));

  const win = new MiniWindow();
  win.location.search = search;
  const doc = new MiniDocument(win);
  win.document = doc;

  let rafId = 1;
  const rafs = new Map<number, FrameRequestCallback>();
  const requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = rafId++;
    rafs.set(id, cb);
    return id;
  };
  const cancelAnimationFrame = (id: number) => {
    rafs.delete(id);
  };
  win.requestAnimationFrame = requestAnimationFrame;
  win.cancelAnimationFrame = cancelAnimationFrame;

  class StubResizeObserver {
    private cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb;
    }
    observe(target: Element) {
      this.cb(
        [{ target, contentRect: { width: 1000, height: 700 } } as unknown as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }

  g.window = win;
  g.document = doc;
  g.sessionStorage = win.sessionStorage;
  g.Node = MiniNode;
  g.Element = MiniNode;
  g.HTMLElement = MiniNode;
  g.HTMLInputElement = MiniInputElement;
  g.HTMLTextAreaElement = MiniTextAreaElement;
  g.HTMLSelectElement = MiniSelectElement;
  g.HTMLIFrameElement = MiniIFrameElement;
  g.Event = MiniEvent;
  g.KeyboardEvent = MiniEvent;
  g.ResizeObserver = StubResizeObserver;
  g.requestAnimationFrame = requestAnimationFrame;
  g.cancelAnimationFrame = cancelAnimationFrame;
  g.IS_REACT_ACT_ENVIRONMENT = true;

  const container = doc.createElement('div');
  doc.body.appendChild(container);

  return {
    win,
    doc,
    container,
    flushRaf: () => {
      const entries = Array.from(rafs.entries());
      rafs.clear();
      for (const [, cb] of entries) cb(16.67);
    },
    teardown: () => {
      for (const k of savedKeys) {
        if (saved[k] === undefined) delete g[k];
        else g[k] = saved[k];
      }
    },
  };
}

function setControlValue(el: MiniNode, nextValue: string) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  desc?.set?.call(el, nextValue);
  el.dispatchEvent(new MiniEvent('input', { bubbles: true }));
}

function findButton(root: MiniNode, matcher: string | RegExp): MiniNode {
  const buttons = root.querySelectorAll('button');
  const found = buttons.find((b) => {
    const text = b.textContent.trim();
    const label = b.getAttribute('aria-label') ?? '';
    return typeof matcher === 'string'
      ? text === matcher || text.includes(matcher) || label === matcher
      : matcher.test(text) || matcher.test(label);
  });
  if (!found) {
    throw new Error(
      `Button not found (${String(matcher)}). Available: ${buttons.map((b) => JSON.stringify(b.textContent.trim())).join(', ')}`,
    );
  }
  return found;
}

function findOptionByText(root: MiniNode, text: string): MiniNode {
  const options = root.querySelectorAll('[role="option"]');
  const found = options.find((o) => o.textContent.includes(text));
  if (!found) {
    throw new Error(
      `Option not found (${text}). Available: ${options.map((o) => JSON.stringify(o.textContent.trim())).join(', ')}`,
    );
  }
  return found;
}

function clickCanvasBackground() {
  if (!konvaSpy.stageClick || !konvaSpy.stageHandle) {
    throw new Error('Mock Konva Stage not mounted');
  }
  konvaSpy.stageClick({ target: konvaSpy.stageHandle });
}

function fireWindowKey(
  win: MiniWindow,
  key: string,
  mods?: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean },
): MiniEvent {
  const evt = new MiniEvent('keydown', { key, bubbles: true, cancelable: true, ...mods });
  win.dispatchEvent(evt);
  return evt;
}

async function flushAsync() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 10));
  });
}

async function waitForBoardReady(container: MiniNode) {
  for (let i = 0; i < 40; i++) {
    if (container.querySelector('[role="option"]') !== null && konvaSpy.stageHandle !== null) {
      return;
    }
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`Board did not hydrate cleanly. Text: ${container.textContent.slice(0, 200)}`);
}

describe('Cinematic UX hooks integration (CinematicProjectBoard + Canvas + ShotEditPanel)', () => {
  let dom: ReturnType<typeof installTestDom> | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).indexedDB = new IDBFactory();
    resetCinematicStoreCache();
    konvaSpy.stageHandle = null;
    konvaSpy.stageClick = null;
    konvaSpy.frameClickById.clear();
    konvaSpy.connectionClickById.clear();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    dom?.teardown();
    dom = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (globalThis as Record<string, unknown>).indexedDB;
  });

  afterAll(() => {
    const g = globalThis as Record<string, unknown>;
    if (!bootDom.hadWindow) {
      delete g.window;
      delete g.document;
    } else {
      g.window = bootDom.origWindow;
      g.document = bootDom.origDocument;
    }
  });

  it.each(['already prevented', 'composing', 'no pending callback'])(
    'handles Escape in the mounted editor when %s',
    (scenario) => {
      dom = installTestDom('');
      root = createRoot(dom.container as unknown as Element);
      const onCancel = vi.fn();
      const run = vi.fn();
      const onSave = vi.fn();
      const frame = createCinematicProject({ title: 'Reel', templateId: 'trailer_flow' }).storyboards[0].frames[0];
      act(() => {
        root!.render(React.createElement(CinematicShotEditPanel, {
          frame, onCancel, onSave, pendingAction: { label: 'Close editor', run },
        }));
      });
      const title = dom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
      expect(Boolean(title)).toBe(true);
      const event = Object.assign(new MiniEvent('keydown', {
        key: 'Escape', bubbles: true, cancelable: true,
      }), { isComposing: scenario === 'composing' });
      if (scenario === 'already prevented') event.preventDefault();
      act(() => { title.dispatchEvent(event); });

      const shouldCancel = scenario === 'no pending callback';
      expect(onCancel).toHaveBeenCalledTimes(shouldCancel ? 1 : 0);
      expect(event._stopPropagation).toBe(shouldCancel);
      expect(event.defaultPrevented).toBe(scenario !== 'composing');
      expect(run).not.toHaveBeenCalled();
      expect(onSave).not.toHaveBeenCalled();
    },
  );

  async function mountMultiSequenceBoard(seedViews?: Record<string, { scale: number; x: number; y: number }>) {
    await hydrateCinematicStore();
    const base = createCinematicProject({ title: 'Neon Harbor Reel', templateId: 'trailer_flow' });
    const { project, sequence: seq2 } = addSequenceToProject(base, {
      templateId: 'cutscene_sequence',
      title: 'Rooftop Chase',
    });
    const seq1 = project.storyboards[0];
    await saveCinematicProjectAsync(project);

    dom = installTestDom(`?id=${encodeURIComponent(project.id)}&seq=${encodeURIComponent(seq1.id)}`);
    if (seedViews) {
      for (const [k, v] of Object.entries(seedViews)) {
        dom.win.sessionStorage.setItem(`cinematic-sb:view:${k}`, JSON.stringify(v));
      }
    }

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(CinematicProjectBoard));
    });
    await waitForBoardReady(dom.container);

    return { project, seq1, seq2, dom };
  }

  it('guards dirty edits across canvas click, Escape, drawer toggles, and Reel sequence switch; supports Keep Editing, Discard, Save & validation, and clean close', async () => {
    const { project, seq1, seq2, dom: testDom } = await mountMultiSequenceBoard();
    const firstShot = seq1.frames[0];

    // Select first shot via AccessibleFrameList and open edit panel
    act(() => {
      findOptionByText(testDom.container, firstShot.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    expect(testDom.container.querySelector('aside[aria-label^="Edit shot:"]')).not.toBeNull();

    // Clean close on canvas background click clears editingFrameId + selection
    act(() => {
      clickCanvasBackground();
    });
    expect(testDom.container.querySelector('aside[aria-label^="Edit shot:"]')).toBeNull();

    // Re-open edit cleanly -> clean Escape closes edit panel cleanly
    act(() => {
      findOptionByText(testDom.container, firstShot.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    expect(testDom.container.querySelector('aside[aria-label^="Edit shot:"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector('aside[aria-label^="Edit shot:"]')).toBeNull();

    // Verify Reel drawer opens as a modal dialog, then close it before editing a shot
    act(() => {
      findButton(testDom.container, /Reel \(2\)/).click();
    });
    const reelDialog = testDom.container.querySelector('aside[aria-label="Custom Reel & Sequences"]');
    expect(reelDialog).not.toBeNull();
    expect(reelDialog?.getAttribute('role')).toBe('dialog');
    expect(reelDialog?.getAttribute('aria-modal')).toBe('true');
    act(() => {
      findButton(testDom.container, 'Close reel drawer').click();
    });
    expect(testDom.container.querySelector('aside[aria-label="Custom Reel & Sequences"]')).toBeNull();

    act(() => {
      findOptionByText(testDom.container, firstShot.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    // Escape from a field closes a clean editor without clearing the selection.
    const cleanTitle = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      cleanTitle.dispatchEvent(new MiniEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(testDom.container.querySelector('input[aria-label="Title"]') === null).toBe(true);
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    const titleInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    expect(titleInput).not.toBeNull();

    act(() => {
      setControlValue(titleInput, 'Dirty Harbor Draft');
    });

    // Board shortcuts skip editable targets. The panel owns Escape here.
    const fieldKey = (key: string) => {
      const event = new MiniEvent('keydown', { key, bubbles: true, cancelable: true });
      act(() => { titleInput.dispatchEvent(event); });
      return event;
    };
    expect(fieldKey('Delete').defaultPrevented).toBe(false);
    expect(fieldKey('Escape').defaultPrevented).toBe(true);
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    expect(fieldKey('Escape')._stopPropagation).toBe(true);
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();
    expect(titleInput.value).toBe('Dirty Harbor Draft');

    // 1. Canvas background click while dirty -> blocked, shows inline guard banner
    act(() => {
      clickCanvasBackground();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    expect(titleInput.value).toBe('Dirty Harbor Draft');

    // Keep Editing dismisses banner and preserves draft
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();
    expect(titleInput.value).toBe('Dirty Harbor Draft');

    // 2. Escape while dirty -> shows inline guard banner; second Escape dismisses banner
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();

    // 3. Signals toggle (P) & Reel drawer toggle while dirty -> blocked
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Toggle production signals',
    );
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });

    act(() => {
      findButton(testDom.container, /Reel \(2\)/).click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Open reel drawer',
    );
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });

    // 4. Open Reel drawer while dirty -> blocked; test validation failure then Save & Continue + sequence switch!
    act(() => {
      findButton(testDom.container, /Reel \(2\)/).click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Open reel drawer',
    );

    // Clear title to whitespace -> Save & Continue returns false, shows validation error & stays on seq1
    act(() => {
      setControlValue(titleInput, '   ');
    });
    act(() => {
      findButton(testDom.container, 'Save & Continue').click();
    });
    expect(testDom.container.textContent).toContain('Title is required.');
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();

    // Restore valid title -> Save & Continue saves shot to seq1, opens Reel drawer, then switch cleanly to seq2!
    act(() => {
      setControlValue(titleInput, 'Saved Before Switch');
    });
    act(() => {
      findButton(testDom.container, 'Save & Continue').click();
    });
    await flushAsync();

    expect(testDom.container.querySelector('aside[aria-label^="Edit shot:"]')).toBeNull();
    expect(testDom.container.querySelector('aside[role="dialog"][aria-modal="true"]')).not.toBeNull();
    act(() => {
      findButton(testDom.container, `2. ${seq2.title}`).click();
    });
    act(() => {
      findButton(testDom.container, 'Close reel drawer').click();
    });
    expect(testDom.win.location.search).toContain(encodeURIComponent(seq2.id));
    const storedAfterSave = getCinematicProject(project.id);
    expect(
      storedAfterSave?.storyboards.find((s) => s.id === seq1.id)?.frames[0].title,
    ).toBe('Saved Before Switch');

    // 5. Edit dirty on seq2, open Reel drawer -> Discard Changes discards edits & opens Reel drawer -> switch back to seq1!
    const seq2Shot = seq2.frames[0];
    act(() => {
      findOptionByText(testDom.container, seq2Shot.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    const seq2TitleInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(seq2TitleInput, 'Throwaway Edit');
    });
    act(() => {
      findButton(testDom.container, /Reel \(2\)/).click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    act(() => {
      findButton(testDom.container, 'Discard Changes').click();
    });
    expect(testDom.container.querySelector('aside[role="dialog"][aria-modal="true"]')).not.toBeNull();
    act(() => {
      findButton(testDom.container, `1. ${seq1.title}`).click();
    });
    act(() => {
      findButton(testDom.container, 'Close reel drawer').click();
    });
    expect(testDom.win.location.search).toContain(encodeURIComponent(seq1.id));
    const storedAfterDiscard = getCinematicProject(project.id);
    expect(
      storedAfterDiscard?.storyboards.find((s) => s.id === seq2.id)?.frames[0].title,
    ).toBe(seq2Shot.title);

    // 6. Deleting the currently edited shot via toolbar Delete clears active edit session (handleFrameDeleted)
    act(() => {
      findOptionByText(testDom.container, 'Saved Before Switch').click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    const dirtyBeforeDelete = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(dirtyBeforeDelete, 'About To Be Deleted');
    });
    act(() => {
      findButton(testDom.container, 'Delete').click();
    });
    await flushAsync();
    expect(testDom.container.querySelector('aside[aria-label^="Edit shot:"]')).toBeNull();
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();
    // Subsequent click works cleanly without lingering dirty state
    act(() => {
      findButton(testDom.container, 'Signals').click();
    });
    expect(testDom.container.querySelector('button[aria-label="Close production signals panel"]')).not.toBeNull();
  });

  it('auto-resyncs clean edit panel on Undo revision change and prompts on dirty revision conflict', async () => {
    const { seq1, dom: testDom } = await mountMultiSequenceBoard();
    const firstShot = seq1.frames[0];
    const originalTitle = firstShot.title;

    // Save an edit so Undo stack has a prior state
    act(() => {
      findOptionByText(testDom.container, originalTitle).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    const firstInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(firstInput, 'Shot Revision One');
    });
    act(() => {
      findButton(testDom.container, 'Save Shot').click();
    });
    await flushAsync();

    // Re-open edit panel CLEANLY -> press Ctrl+Z (Undo) -> input auto-resyncs to originalTitle!
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    const editInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    expect(editInput.value).toBe('Shot Revision One');

    act(() => {
      fireWindowKey(testDom.win, 'z', { ctrlKey: true });
    });
    expect(editInput.value).toBe(originalTitle);
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();

    // Now make the panel DIRTY -> press Ctrl+Shift+Z (Redo) -> preserves draft & shows conflict banner!
    act(() => {
      setControlValue(editInput, 'My Local Unsaved Draft');
    });
    act(() => {
      fireWindowKey(testDom.win, 'z', { ctrlKey: true, shiftKey: true });
    });
    expect(editInput.value).toBe('My Local Unsaved Draft');
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).not.toBeNull();

    // Keep Draft dismisses conflict and keeps local draft
    act(() => {
      findButton(testDom.container, 'Keep Draft').click();
    });
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();
    expect(editInput.value).toBe('My Local Unsaved Draft');

    // Another Undo triggers conflict again -> Reload Reverted Values replaces draft with originalTitle
    act(() => {
      fireWindowKey(testDom.win, 'z', { ctrlKey: true });
    });
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).not.toBeNull();
    act(() => {
      findButton(testDom.container, 'Reload Reverted Values').click();
    });
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();
    expect(editInput.value).toBe(originalTitle);
  });

  it('wires F/0/+/-/Delete/Escape/P/E shortcuts and blocks them when PatchReviewDrawer modal is open or editable input is focused', async () => {
    const { project, seq1, seq2, dom: testDom } = await mountMultiSequenceBoard();
    const initialCount = seq1.frames.length;

    // 1. Viewport shortcuts: 0 (reset to 1), + (zoom in), - (zoom out), F (fit)
    act(() => {
      fireWindowKey(testDom.win, '0');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1, 5);

    act(() => {
      fireWindowKey(testDom.win, '+');
    });
    const zoomedIn = konvaSpy.stageHandle!.scaleX();
    expect(zoomedIn).toBeGreaterThan(1);

    act(() => {
      fireWindowKey(testDom.win, '-');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1, 5);

    act(() => {
      fireWindowKey(testDom.win, 'f');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeGreaterThan(0);

    // 2. P toggles Production Signals panel on and off
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    expect(testDom.container.querySelector('button[aria-label="Close production signals panel"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    expect(testDom.container.querySelector('button[aria-label="Close production signals panel"]')).toBeNull();

    // 3. E unconditionally expands & collapses nested reaction child on cutscene_sequence (seq2)
    act(() => {
      findButton(testDom.container, /Reel \(2\)/).click();
    });
    act(() => {
      findButton(testDom.container, `2. ${seq2.title}`).click();
    });
    act(() => {
      findButton(testDom.container, 'Close reel drawer').click();
    });
    const fanParent = seq2.frames.find((f) =>
      seq2.connections.some((c) => c.fromFrameId === f.id && (c.type === 'reaction' || c.type === 'cutaway')),
    )!;
    expect(fanParent).toBeDefined();
    act(() => {
      findOptionByText(testDom.container, fanParent.title).click();
    });
    const nestedBtnBefore = testDom.container.querySelector('button[aria-expanded]');
    expect(nestedBtnBefore?.getAttribute('aria-expanded')).toBe('false');
    act(() => {
      fireWindowKey(testDom.win, 'e');
    });
    expect(testDom.container.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true');
    act(() => {
      fireWindowKey(testDom.win, 'E');
    });
    expect(testDom.container.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe('false');

    // AccessibleFrameList Expand/Collapse fan button is wired to the same state
    act(() => {
      findButton(testDom.container, 'Expand fan').click();
    });
    expect(findButton(testDom.container, 'Collapse fan').getAttribute('aria-expanded')).toBe('true');
    act(() => {
      findButton(testDom.container, 'Collapse fan').click();
    });
    expect(findButton(testDom.container, 'Expand fan').getAttribute('aria-expanded')).toBe('false');

    // Switch back to seq1 for connect, editable, modal, and delete checks
    act(() => {
      findButton(testDom.container, /Reel \(2\)/).click();
    });
    act(() => {
      findButton(testDom.container, `1. ${seq1.title}`).click();
    });
    act(() => {
      findButton(testDom.container, 'Close reel drawer').click();
    });

    // 4. Escape cancels connect mode & clears selection
    act(() => {
      findButton(testDom.container, /^Connect/).click();
    });
    expect(testDom.container.textContent).toContain('Cancel wire');
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.textContent).not.toContain('Cancel wire');
    expect(testDom.container.querySelector('button[aria-label="Close inspector"]')).toBeNull();

    // 5. Modal Reel drawer guard: blocks P, +, and Delete even without input focus, cancels inline rename on Escape, closes on Escape, and restores focus!
    const reelBtn = findButton(testDom.container, /Reel \(2\)/);
    reelBtn.focus();
    act(() => {
      reelBtn.click();
    });
    const openReelDialog = testDom.doc.querySelector('aside[role="dialog"][aria-modal="true"]');
    expect(openReelDialog).not.toBeNull();
    expect(openReelDialog?.contains(testDom.doc.activeElement)).toBe(true);

    const scaleBeforeReel = konvaSpy.stageHandle!.scaleX();
    act(() => {
      fireWindowKey(testDom.win, 'p');
      fireWindowKey(testDom.win, '+');
      fireWindowKey(testDom.win, 'Delete');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(scaleBeforeReel, 5);
    expect(testDom.container.querySelector('button[aria-label="Close production signals panel"]')).toBeNull();
    expect(testDom.container.textContent).toContain(`of ${initialCount} shots`);

    // Rename Escape cancels rename WITHOUT closing the drawer
    const renameBtn = testDom.container.querySelector(`button[aria-label="Rename ${seq1.title}"]`);
    expect(renameBtn).not.toBeNull();
    act(() => {
      renameBtn!.click();
    });
    expect(testDom.container.querySelector(`input[aria-label="Rename ${seq1.title}"]`)).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector(`input[aria-label="Rename ${seq1.title}"]`)).toBeNull();
    expect(testDom.doc.querySelector('aside[role="dialog"][aria-modal="true"]')).not.toBeNull();

    // Next Escape closes the drawer and restores focus to the Reel button
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.doc.querySelector('aside[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(testDom.doc.activeElement).toBe(reelBtn);

    // 6. Modal PatchReviewDrawer open -> blocks P, +, Delete, and board Escape!
    const deletableShot = seq1.frames[seq1.frames.length - 1];
    act(() => {
      findOptionByText(testDom.container, deletableShot.title).click();
    });
    act(() => {
      findButton(testDom.container, /Review Patch/).click();
    });
    expect(testDom.doc.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();

    const scaleBeforeModal = konvaSpy.stageHandle!.scaleX();
    act(() => {
      fireWindowKey(testDom.win, '+');
      fireWindowKey(testDom.win, 'p');
      fireWindowKey(testDom.win, 'Delete');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(scaleBeforeModal, 5);
    expect(testDom.container.querySelector('button[aria-label="Close production signals panel"]')).toBeNull();
    expect(testDom.container.textContent).toContain(`of ${initialCount} shots`);

    // Close modal via Escape -> PatchReviewDrawer closes, shot STILL selected
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.doc.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(testDom.container.querySelector('button[aria-label="Close inspector"]')).not.toBeNull();

    // 7. Delete key is blocked while editing, then deletes selected shot once inspector is active
    act(() => {
      findButton(testDom.container, 'Edit Shot').click();
    });
    act(() => {
      fireWindowKey(testDom.win, 'Delete');
    });
    expect(testDom.container.textContent).toContain(`of ${initialCount} shots`);

    // Cancel edit cleanly -> Delete removes selected shot!
    act(() => {
      findButton(testDom.container, 'Cancel').click();
    });
    act(() => {
      fireWindowKey(testDom.win, 'Delete');
    });
    await flushAsync();
    expect(testDom.container.textContent).toContain(`of ${initialCount - 1} shots`);

    // 8. Selecting a connection and pressing Delete removes that connection
    const connOption = testDom.container.querySelectorAll('[role="option"]').find((o) =>
      o.textContent.includes('→'),
    );
    expect(connOption).toBeDefined();
    const connCountBefore = getCinematicProject(project.id)!.storyboards[0].connections.length;
    act(() => {
      connOption!.click();
    });
    expect(testDom.container.querySelector('button[aria-label="Close connection panel"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'Delete');
    });
    await flushAsync();
    expect(getCinematicProject(project.id)!.storyboards[0].connections).toHaveLength(connCountBefore - 1);
  });

  it('restores persisted viewport on mount and reloads per-sequence saved viewport when switching Reel sequences in place', async () => {
    await hydrateCinematicStore();
    const base = createCinematicProject({ title: 'Viewport Reel', templateId: 'trailer_flow' });
    const { project, sequence: seq2 } = addSequenceToProject(base, {
      templateId: 'cutscene_sequence',
      title: 'Sequence Two',
    });
    const seq1 = project.storyboards[0];
    await saveCinematicProjectAsync(project);

    const key1 = `${project.id}:${seq1.id}`;
    const key2 = `${project.id}:${seq2.id}`;

    dom = installTestDom(`?id=${encodeURIComponent(project.id)}&seq=${encodeURIComponent(seq1.id)}`);
    dom.win.sessionStorage.setItem(
      `cinematic-sb:view:${key1}`,
      JSON.stringify({ scale: 1.55, x: -110, y: 42 }),
    );
    dom.win.sessionStorage.setItem(
      `cinematic-sb:view:${key2}`,
      JSON.stringify({ scale: 0.78, x: 84, y: -26 }),
    );

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(CinematicProjectBoard));
    });
    await waitForBoardReady(dom.container);

    // 1. Mount restores seq1 persisted viewport without autoFit overwriting it
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1.55, 5);
    expect(konvaSpy.stageHandle!.x()).toBeCloseTo(-110, 5);
    expect(konvaSpy.stageHandle!.y()).toBeCloseTo(42, 5);

    // 2. Open Reel drawer and switch to seq2 in place -> reloads seq2 persisted viewport!
    act(() => {
      findButton(dom!.container, /Reel \(2\)/).click();
    });
    act(() => {
      findButton(dom!.container, `2. ${seq2.title}`).click();
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(0.78, 5);
    expect(konvaSpy.stageHandle!.x()).toBeCloseTo(84, 5);
    expect(konvaSpy.stageHandle!.y()).toBeCloseTo(-26, 5);

    // 3. Close Reel drawer, zoom in on seq2 -> persists new scale for seq2 when switching back to seq1 -> reloads seq1 -> switch back to seq2 reloads updated view!
    act(() => {
      findButton(dom!.container, 'Close reel drawer').click();
    });
    act(() => {
      fireWindowKey(dom!.win, '+');
    });
    const seq2UpdatedScale = konvaSpy.stageHandle!.scaleX();
    expect(seq2UpdatedScale).toBeGreaterThan(0.78);

    act(() => {
      findButton(dom!.container, /Reel \(2\)/).click();
    });
    act(() => {
      findButton(dom!.container, `1. ${seq1.title}`).click();
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1.55, 5);

    act(() => {
      findButton(dom!.container, `2. ${seq2.title}`).click();
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(seq2UpdatedScale, 5);
  });
});
