// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplayUxHooks.dom.test.tsx ──────────────────────────────────────────
//
// Mounted React 19 DOM integration tests (zero extra test dependencies) proving
// all three UX hook integrations across ScreenplayProjectBoard,
// ScreenplayStoryboardCanvas, and ScreenplayBeatEditPanel:
//   1. [P1] 5333d419 — Shared `useEditPanelSession` dirty guard across canvas
//      clicks, Escape, Table-Read Signals & PatchReview drawer toggles + clean
//      close + frame deletion + `useRevisionResync` on Undo/Redo.
//   2. [P2] 65bd859e & [P2] 0cc0f7b7 — Shared `useBoardShortcuts` (F/0/+/-/
//      Delete/Escape/P) guarded by `isEditableKeyboardTarget` and open modal
//      `PatchReviewDrawer` (`isModalDialogOpen`).
//   3. [P2] 65bd859e — Shared `usePersistedBoardView` restoring saved viewport
//      on mount and persisting subsequent user viewport changes.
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
import { createScreenplayProject } from '@storyboard-os/screenplay-domain';
import {
  getScreenplayProject,
  hydrateScreenplayStore,
  resetScreenplayStoreCache,
  saveScreenplayProjectAsync,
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

  const Leaf = () => null;
  return { Stage, Layer, Group, Rect: Leaf, Text: Leaf, Arrow: Leaf };
});

import ScreenplayProjectBoard from './projects/ScreenplayProjectBoard';
import ScreenplayBeatEditPanel from './projects/ScreenplayBeatEditPanel';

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

describe('Screenplay UX hooks integration (ScreenplayProjectBoard + Canvas + BeatEditPanel)', () => {
  let dom: ReturnType<typeof installTestDom> | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).indexedDB = new IDBFactory();
    resetScreenplayStoreCache();
    konvaSpy.stageHandle = null;
    konvaSpy.stageClick = null;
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
      const frame = createScreenplayProject({ title: 'Ferry', templateId: 'three_act_feature' }).storyboard.frames[0];
      act(() => {
        root!.render(React.createElement(ScreenplayBeatEditPanel, {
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

  async function mountScreenplayBoard(seedView?: { scale: number; x: number; y: number }) {
    await hydrateScreenplayStore();
    const project = createScreenplayProject({
      title: 'Midnight Ferry',
      templateId: 'three_act_feature',
    });
    await saveScreenplayProjectAsync(project);

    dom = installTestDom(`?id=${encodeURIComponent(project.id)}`);
    if (seedView) {
      const boardKey = `${project.id}:${project.storyboard.id}`;
      dom.win.sessionStorage.setItem(`screenplay-sb:view:${boardKey}`, JSON.stringify(seedView));
    }

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(ScreenplayProjectBoard));
    });
    await waitForBoardReady(dom.container);

    return { project, dom };
  }

  it('guards dirty edits across canvas click, Escape, frame switch, and drawer toggles; supports Keep Editing, Discard, Save & validation, and clean close', async () => {
    const { project, dom: testDom } = await mountScreenplayBoard();
    const beat1 = project.storyboard.frames[0];
    const beat2 = project.storyboard.frames[1];

    // Select beat1 -> Edit Scene -> clean background click closes editor
    act(() => {
      findOptionByText(testDom.container, beat1.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    expect(testDom.container.querySelector('aside[aria-label="Edit scene"]')).not.toBeNull();

    act(() => {
      clickCanvasBackground();
    });
    expect(testDom.container.querySelector('aside[aria-label="Edit scene"]')).toBeNull();

    // Clean Escape closes edit panel cleanly
    act(() => {
      findOptionByText(testDom.container, beat1.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector('aside[aria-label="Edit scene"]')).toBeNull();

    // Open beat1 and mark DIRTY
    act(() => {
      findOptionByText(testDom.container, beat1.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    // Escape from a field closes a clean editor without clearing the selection.
    const cleanTitle = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      cleanTitle.dispatchEvent(new MiniEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(testDom.container.querySelector('input[aria-label="Title"]') === null).toBe(true);
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    const titleInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(titleInput, 'Unsaved Scene Title');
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
    expect(titleInput.value).toBe('Unsaved Scene Title');

    // 1. Canvas background click while dirty -> blocked
    act(() => {
      clickCanvasBackground();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();
    expect(titleInput.value).toBe('Unsaved Scene Title');

    // 2. Escape while dirty -> blocked; second Escape dismisses prompt
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();

    // 3. Table-Read Signals toggle (P) while dirty -> blocked
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Toggle table-read signals',
    );
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });

    // 4. Open Patch Review while dirty -> blocked
    act(() => {
      findButton(testDom.container, /Review Patch/).click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Open patch review',
    );
    expect(testDom.doc.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });

    // 5. Select beat2 while dirty -> blocked; empty title blocks Save & Continue, valid title saves beat1 & selects beat2!
    act(() => {
      findOptionByText(testDom.container, beat2.title).click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Select another scene',
    );
    act(() => {
      setControlValue(titleInput, '   ');
    });
    act(() => {
      findButton(testDom.container, 'Save & Continue').click();
    });
    expect(testDom.container.textContent).toContain('Title is required.');
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();

    act(() => {
      setControlValue(titleInput, 'Committed Beat One');
    });
    act(() => {
      findButton(testDom.container, 'Save & Continue').click();
    });
    await flushAsync();

    expect(testDom.container.querySelector('aside[aria-label="Edit scene"]')).toBeNull();
    expect(testDom.container.querySelector('aside[aria-label="Scene inspector"]')?.textContent).toContain(
      beat2.title,
    );
    expect(getScreenplayProject(project.id)?.storyboard.frames[0].title).toBe('Committed Beat One');

    // 6. Edit beat2 dirty -> Discard Changes discards draft & opens Table-Read drawer
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    const beat2Input = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(beat2Input, 'Discarded Beat Two');
    });
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    act(() => {
      findButton(testDom.container, 'Discard Changes').click();
    });
    expect(testDom.container.querySelector('aside[aria-label="Table-Read Signals"]')).not.toBeNull();
    expect(getScreenplayProject(project.id)?.storyboard.frames[1].title).toBe(beat2.title);

    // 7. Selecting a connection while dirty prompts, and toolbar Delete clears active edit session (handleFrameDeleted)
    act(() => {
      findOptionByText(testDom.container, beat2.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    const dirtyBeforeConn = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(dirtyBeforeConn, 'Dirty Before Connection Click');
    });
    const connOpt = testDom.container.querySelectorAll('[role="option"]').find((o) =>
      o.textContent.includes('→'),
    );
    expect(connOpt).toBeDefined();
    act(() => {
      connOpt!.click();
    });
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')?.textContent).toContain(
      'Select connection',
    );
    act(() => {
      findButton(testDom.container, 'Keep Editing').click();
    });
    act(() => {
      findButton(testDom.container, 'Delete').click();
    });
    await flushAsync();
    expect(testDom.container.querySelector('aside[aria-label="Edit scene"]')).toBeNull();
    expect(testDom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();
  });

  it('auto-resyncs clean edit panel on Undo revision bump and prompts on dirty external revision conflict', async () => {
    const { project, dom: testDom } = await mountScreenplayBoard();
    const beat1 = project.storyboard.frames[0];
    const originalTitle = beat1.title;

    // Commit an edit so Undo stack has a prior revision
    act(() => {
      findOptionByText(testDom.container, originalTitle).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    const firstInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    act(() => {
      setControlValue(firstInput, 'Scene V2');
    });
    act(() => {
      findButton(testDom.container, 'Save Scene').click();
    });
    await flushAsync();

    // Re-open edit panel cleanly -> Ctrl+Z Undo auto-resyncs to originalTitle
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    const editInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    expect(editInput.value).toBe('Scene V2');

    act(() => {
      fireWindowKey(testDom.win, 'z', { ctrlKey: true });
    });
    expect(editInput.value).toBe(originalTitle);
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();

    // Dirty draft + Redo -> conflict banner preserves local draft
    act(() => {
      setControlValue(editInput, 'Local Draft Line');
    });
    act(() => {
      fireWindowKey(testDom.win, 'z', { ctrlKey: true, shiftKey: true });
    });
    expect(editInput.value).toBe('Local Draft Line');
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).not.toBeNull();

    act(() => {
      findButton(testDom.container, 'Keep Draft').click();
    });
    expect(testDom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();
    expect(editInput.value).toBe('Local Draft Line');

    // Undo again -> conflict re-appears -> Reload Reverted Values reloads originalTitle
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

  it('wires F/0/+/-/Delete/Escape/P shortcuts and blocks them when PatchReviewDrawer modal is open or editable input is focused', async () => {
    const { project, dom: testDom } = await mountScreenplayBoard();
    const initialCount = project.storyboard.frames.length;

    // 1. Viewport shortcuts: 0, +, -, F
    act(() => {
      fireWindowKey(testDom.win, '0');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1, 5);

    act(() => {
      fireWindowKey(testDom.win, '=');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeGreaterThan(1);

    act(() => {
      fireWindowKey(testDom.win, '-');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1, 5);

    act(() => {
      fireWindowKey(testDom.win, 'F');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeGreaterThan(0);

    // 2. P toggles Table-Read Signals drawer
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    expect(testDom.container.querySelector('aside[aria-label="Table-Read Signals"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'p');
    });
    expect(testDom.container.querySelector('aside[aria-label="Table-Read Signals"]')).toBeNull();

    // 3. Escape cancels connect mode & clears selection
    act(() => {
      findButton(testDom.container, /^Connect/).click();
    });
    expect(testDom.container.textContent).toContain('Cancel wire');
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.container.textContent).not.toContain('Cancel wire');

    // 4. Editable target guard blocks shortcuts while typing inside edit panel
    const lastBeat = project.storyboard.frames[project.storyboard.frames.length - 1];
    act(() => {
      findOptionByText(testDom.container, lastBeat.title).click();
    });
    act(() => {
      findButton(testDom.container, 'Edit Scene').click();
    });
    const titleInput = testDom.container.querySelector('input[aria-label="Title"]') as MiniInputElement;
    titleInput.focus();
    const scaleWhileTyping = konvaSpy.stageHandle!.scaleX();
    act(() => {
      fireWindowKey(testDom.win, 'p');
      fireWindowKey(testDom.win, '+');
      fireWindowKey(testDom.win, 'Delete');
    });
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(scaleWhileTyping, 5);
    expect(testDom.container.querySelector('aside[aria-label="Table-Read Signals"]')).toBeNull();
    expect(getScreenplayProject(project.id)?.storyboard.frames).toHaveLength(initialCount);
    titleInput.blur();

    // Close clean edit panel -> inspector active
    act(() => {
      findButton(testDom.container, 'Cancel').click();
    });

    // 5. Modal PatchReviewDrawer open blocks P, +, Delete, and board Escape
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
    expect(testDom.container.querySelector('aside[aria-label="Table-Read Signals"]')).toBeNull();
    expect(getScreenplayProject(project.id)?.storyboard.frames).toHaveLength(initialCount);

    // Escape closes PatchReviewDrawer modal without deselecting beat
    act(() => {
      fireWindowKey(testDom.win, 'Escape');
    });
    expect(testDom.doc.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(testDom.container.querySelector('aside[aria-label="Scene inspector"]')).not.toBeNull();

    // 6. Delete removes selected scene once modal is closed and not editing
    act(() => {
      fireWindowKey(testDom.win, 'Delete');
    });
    await flushAsync();
    expect(getScreenplayProject(project.id)?.storyboard.frames).toHaveLength(initialCount - 1);

    // 7. Selecting a connection and pressing Delete removes that connection
    const connOption = testDom.container.querySelectorAll('[role="option"]').find((o) =>
      o.textContent.includes('→'),
    );
    expect(connOption).toBeDefined();
    const connCountBefore = getScreenplayProject(project.id)!.storyboard.connections.length;
    act(() => {
      connOption!.click();
    });
    expect(testDom.container.querySelector('aside[aria-label="Connection details"]')).not.toBeNull();
    act(() => {
      fireWindowKey(testDom.win, 'Delete');
    });
    await flushAsync();
    expect(getScreenplayProject(project.id)!.storyboard.connections).toHaveLength(connCountBefore - 1);
  });

  it('restores persisted viewport on mount and persists subsequent viewport changes across remount', async () => {
    const { project, dom: testDom } = await mountScreenplayBoard({
      scale: 1.42,
      x: -88,
      y: 36,
    });

    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(1.42, 5);
    expect(konvaSpy.stageHandle!.x()).toBeCloseTo(-88, 5);
    expect(konvaSpy.stageHandle!.y()).toBeCloseTo(36, 5);

    // Zoom in -> triggers deferred save, then unmount flushes to sessionStorage!
    act(() => {
      fireWindowKey(testDom.win, '+');
    });
    const nextScale = konvaSpy.stageHandle!.scaleX();
    expect(nextScale).toBeGreaterThan(1.42);

    act(() => {
      root!.unmount();
      root = null;
    });

    const boardKey = `${project.id}:${project.storyboard.id}`;
    const rawSaved = testDom.win.sessionStorage.getItem(`screenplay-sb:view:${boardKey}`);
    expect(rawSaved).not.toBeNull();
    expect(JSON.parse(rawSaved!).scale).toBeCloseTo(nextScale, 5);

    // Remount -> restores the newly persisted viewport!
    konvaSpy.stageHandle = null;
    root = createRoot(testDom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(ScreenplayProjectBoard));
    });
    await waitForBoardReady(testDom.container);
    expect(konvaSpy.stageHandle!.scaleX()).toBeCloseTo(nextScale, 5);
  });
});
