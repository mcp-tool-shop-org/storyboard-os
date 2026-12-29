// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketingBoardUxHooks.test.tsx ──────────────────────────────────────────
//
// Real React 19 mounted DOM proof for Marketing Storyboard UX hooks:
//   1. Dirty edit guard (`useEditPanelSession`) blocks canvas click, Escape,
//      and Patch Review drawer toggle, supporting Keep Editing, Discard Changes,
//      and Save & Continue flows.
//   2. Clean close & Escape clear `editingFrameId` (unblocking `Delete` key).
//   3. External `revision` bump (Undo/Redo) auto-resyncs clean
//      `MarketingBeatEditPanel` fields and prompts (`Reload Reverted Values` /
//      `Keep Draft`) on dirty edits.
//   4. Marketing `Delete` key removes selected frame/connection (blocked while
//      editing), `Escape` cancels connect mode, and modal `PatchReviewDrawer`
//      blocks board shortcuts.
//   5. `usePersistedBoardView` restores saved viewport on mount via
//      `initialViewState` (`autoFit={false}`) without `autoFit` clobbering it!
//
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Ensure React 19 initializes with `canUseDOM === true` so `ChangeEventPlugin`
// binds native `input`/`change` listeners instead of falling back to IE8 mode.
vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.window === 'undefined') {
    const stubDoc = {
      oninput: null,
      onchange: null,
      createElement: () => ({ oninput: null, onchange: null, style: {} }),
    };
    g.document = stubDoc;
    g.window = { document: stubDoc };
  }
});

import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type {
  FrameBasicsPatch,
  MarketingFrameContent,
  Storyboard,
} from '@storyboard-os/marketing-domain';
import {
  PatchReviewDrawer,
  useEditPanelSession,
  useProjectHistory,
} from '@storyboard-os/app-shell';
import { marketingBoardViewStorage } from '../lib/boardViewStorage';

// ── Mock react-konva so the REAL @storyboard-os/canvas StoryboardCanvas mounts ──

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

const stageSpy = vi.hoisted(() => ({
  stageHandle: null as FakeStageHandle | null,
  onStageClick: null as ((e: unknown) => void) | null,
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
        scale(pt) { h._scale = pt.x; },
        scaleX() { return h._scale; },
        position(pt) { h._x = pt.x; h._y = pt.y; },
        x() { return h._x; },
        y() { return h._y; },
        batchDraw() {},
        getPointerPosition() { return { x: 400, y: 300 }; },
        container() { return { style: { cursor: '' } }; },
        getStage() { return h; },
      };
      handleRef.current = h;
    }
    stageSpy.stageHandle = handleRef.current;
    stageSpy.onStageClick = (props.onClick as ((e: unknown) => void) | undefined) ?? null;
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

import MarketingStoryboardCanvas from './MarketingStoryboardCanvas';

// ── Lightweight DOM harness supporting React 19 events, inputs, focus & selectors ──

interface ListenerRecord {
  fn: EventListenerOrEventListenerObject;
  capture: boolean;
}

class MiniEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  propagationStopped = false;
  target: unknown = null;
  currentTarget: unknown = null;

  constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
    this.type = type;
    this.bubbles = Boolean(init?.bubbles);
    this.cancelable = Boolean(init?.cancelable);
  }
  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopPropagation() {
    this.propagationStopped = true;
  }
}

class MiniKeyboardEvent extends MiniEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  constructor(
    type: string,
    init: {
      key: string;
      ctrlKey?: boolean;
      metaKey?: boolean;
      shiftKey?: boolean;
      altKey?: boolean;
      bubbles?: boolean;
      cancelable?: boolean;
    },
  ) {
    super(type, init);
    this.key = init.key;
    this.ctrlKey = Boolean(init.ctrlKey);
    this.metaKey = Boolean(init.metaKey);
    this.shiftKey = Boolean(init.shiftKey);
    this.altKey = Boolean(init.altKey);
  }
}

function matchesSingleSelector(el: MiniNode, selector: string): boolean {
  if (el.nodeType !== 1) return false;
  let rest = selector.trim();
  if (!rest) return false;

  const notMatches: string[] = [];
  rest = rest.replace(/:not\(([^)]+)\)/g, (_m, inner: string) => {
    notMatches.push(inner.trim());
    return '';
  });

  const attrChecks: Array<{ name: string; val?: string }> = [];
  rest = rest.replace(/\[([^\]]+)\]/g, (_m, body: string) => {
    const eq = body.indexOf('=');
    if (eq === -1) {
      attrChecks.push({ name: body.trim() });
    } else {
      const name = body.slice(0, eq).trim();
      const val = body.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      attrChecks.push({ name, val });
    }
    return '';
  });

  const tag = rest.trim().toUpperCase();
  if (tag && tag !== '*' && el.tagName !== tag) return false;

  for (const check of attrChecks) {
    const actual = el.getAttribute(check.name);
    if (check.val === undefined) {
      if (actual === null) return false;
    } else if (actual !== check.val) {
      return false;
    }
  }

  for (const neg of notMatches) {
    if (matchesSingleSelector(el, neg)) return false;
  }
  return true;
}

function matchesSelectorList(el: MiniNode, selectorList: string): boolean {
  return selectorList.split(',').some((part) => matchesSingleSelector(el, part));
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
  listeners = new Map<string, ListenerRecord[]>();
  tabIndex = -1;
  hidden = false;
  disabled = false;
  oninput: unknown = null;
  onchange: unknown = null;
  _value = '';

  constructor(nodeType: number, name: string, doc: MiniDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = name;
    this.tagName = name;
    this.ownerDocument = doc;
  }

  get value(): string { return this._value; }
  set value(v: string) { this._value = String(v ?? ''); }
  get defaultValue(): string { return this._value; }
  set defaultValue(v: string) { this._value = String(v ?? ''); }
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
  get firstChild(): MiniNode | null { return this.childNodes[0] ?? null; }
  get lastChild(): MiniNode | null { return this.childNodes[this.childNodes.length - 1] ?? null; }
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
      const t = new MiniNode(3, '#text', this.ownerDocument);
      t.nodeValue = v;
      this.appendChild(t);
    }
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
    if (k === 'disabled') this.disabled = true;
    if (k === 'value') this._value = String(v);
  }
  getAttribute(k: string): string | null {
    if (k === 'disabled') return this.disabled ? '' : (this.attrs.get(k) ?? null);
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
    if (k === 'disabled') this.disabled = false;
  }
  addEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    let list = this.listeners.get(type);
    if (!list) { list = []; this.listeners.set(type, list); }
    if (!list.some((r) => r.fn === fn && r.capture === capture)) {
      list.push({ fn, capture });
    }
  }
  removeEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const list = this.listeners.get(type);
    if (!list) return;
    const idx = list.findIndex((r) => r.fn === fn && r.capture === capture);
    if (idx >= 0) list.splice(idx, 1);
  }
  dispatchEvent(evt: MiniEvent): boolean {
    if (!evt.target) evt.target = this;
    const path: Array<MiniNode | MiniWindow> = [];
    let cur: MiniNode | null = this;
    while (cur) {
      path.push(cur);
      cur = cur.parentNode;
    }
    const win = this.ownerDocument?.defaultView as MiniWindow | undefined;
    if (win) path.push(win);

    for (let i = path.length - 1; i >= 0; i--) {
      const target = path[i];
      evt.currentTarget = target;
      const list = target.listeners.get(evt.type)?.slice() ?? [];
      for (const rec of list) {
        if (rec.capture) invokeListener(rec.fn, evt);
      }
      if (evt.propagationStopped) return !evt.defaultPrevented;
    }

    for (let i = 0; i < path.length; i++) {
      if (i > 0 && !evt.bubbles) break;
      const target = path[i];
      evt.currentTarget = target;
      const list = target.listeners.get(evt.type)?.slice() ?? [];
      for (const rec of list) {
        if (!rec.capture) invokeListener(rec.fn, evt);
      }
      if (evt.propagationStopped) return !evt.defaultPrevented;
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
  querySelectorAll(selector: string): MiniNode[] {
    const out: MiniNode[] = [];
    const visit = (node: MiniNode) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1 && matchesSelectorList(child, selector)) {
          out.push(child);
        }
        visit(child);
      }
    };
    visit(this);
    return out;
  }
  querySelector(selector: string): MiniNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  closest(selector: string): MiniNode | null {
    let cur: MiniNode | null = this;
    while (cur) {
      if (cur.nodeType === 1 && matchesSelectorList(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  focus(): void {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }
  blur(): void {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }
  click(): void {
    const wasSubmit =
      this.tagName === 'BUTTON' &&
      (this.getAttribute('type') === 'submit' || this.getAttribute('type') === null);
    this.dispatchEvent(new MiniEvent('click', { bubbles: true, cancelable: true }));
    if (wasSubmit) {
      const form = this.closest('form');
      if (form) {
        form.dispatchEvent(new MiniEvent('submit', { bubbles: true, cancelable: true }));
      }
    }
  }
}

class MiniInputNode extends MiniNode {
  type = 'text';
  get value(): string { return this._value; }
  set value(v: string) { this._value = String(v ?? ''); }
}
class MiniTextAreaNode extends MiniNode {
  get value(): string { return this._value; }
  set value(v: string) { this._value = String(v ?? ''); }
}
class MiniOptionNode extends MiniNode {
  selected = false;
  defaultSelected = false;
}
class MiniSelectNode extends MiniNode {
  get options(): MiniOptionNode[] {
    return this.querySelectorAll('option') as MiniOptionNode[];
  }
}
class MiniIFrameNode extends MiniNode {}

function invokeListener(fn: EventListenerOrEventListenerObject, evt: MiniEvent) {
  if (typeof fn === 'function') fn(evt as unknown as Event);
  else fn.handleEvent(evt as unknown as Event);
}

interface MiniWindow {
  listeners: Map<string, ListenerRecord[]>;
  document: MiniDocument;
  addEventListener: (
    type: string,
    fn: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) => void;
  removeEventListener: (
    type: string,
    fn: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ) => void;
  dispatchEvent: (evt: MiniEvent) => boolean;
  getComputedStyle: () => { display: string; visibility: string };
  requestAnimationFrame: (cb: FrameRequestCallback) => number;
  cancelAnimationFrame: (id: number) => void;
  Node: typeof MiniNode;
  Element: typeof MiniNode;
  HTMLElement: typeof MiniNode;
  HTMLInputElement: typeof MiniInputNode;
  HTMLTextAreaElement: typeof MiniTextAreaNode;
  HTMLSelectElement: typeof MiniSelectNode;
  HTMLIFrameElement: typeof MiniIFrameNode;
  Event: typeof MiniEvent;
  KeyboardEvent: typeof MiniKeyboardEvent;
}

class MiniDocument extends MiniNode {
  defaultView: MiniWindow;
  documentElement: MiniNode;
  body: MiniNode;
  activeElement: MiniNode | null = null;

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
    if (upper === 'INPUT') return new MiniInputNode(1, upper, this);
    if (upper === 'TEXTAREA') return new MiniTextAreaNode(1, upper, this);
    if (upper === 'SELECT') return new MiniSelectNode(1, upper, this);
    if (upper === 'OPTION') return new MiniOptionNode(1, upper, this);
    if (upper === 'IFRAME') return new MiniIFrameNode(1, upper, this);
    return new MiniNode(1, upper, this);
  }
  createElementNS(_ns: string, tag: string): MiniNode {
    return this.createElement(tag);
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

function installMiniDom() {
  const g = globalThis as Record<string, unknown>;
  const saved = {
    window: g.window,
    document: g.document,
    Node: g.Node,
    Element: g.Element,
    HTMLElement: g.HTMLElement,
    HTMLInputElement: g.HTMLInputElement,
    HTMLTextAreaElement: g.HTMLTextAreaElement,
    HTMLSelectElement: g.HTMLSelectElement,
    HTMLIFrameElement: g.HTMLIFrameElement,
    Event: g.Event,
    KeyboardEvent: g.KeyboardEvent,
    ResizeObserver: g.ResizeObserver,
    sessionStorage: g.sessionStorage,
    requestAnimationFrame: g.requestAnimationFrame,
    cancelAnimationFrame: g.cancelAnimationFrame,
    IS_REACT_ACT_ENVIRONMENT: g.IS_REACT_ACT_ENVIRONMENT,
  };

  const sessionBacking = new Map<string, string>();
  const fakeSessionStorage = {
    getItem: (k: string) => (sessionBacking.has(k) ? sessionBacking.get(k)! : null),
    setItem: (k: string, v: string) => { sessionBacking.set(k, String(v)); },
    removeItem: (k: string) => { sessionBacking.delete(k); },
    clear: () => { sessionBacking.clear(); },
    key: (i: number) => [...sessionBacking.keys()][i] ?? null,
    get length() { return sessionBacking.size; },
  };

  const winListeners = new Map<string, ListenerRecord[]>();
  const win: MiniWindow = {
    listeners: winListeners,
    document: null as unknown as MiniDocument,
    addEventListener(type, fn, options) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      let list = winListeners.get(type);
      if (!list) { list = []; winListeners.set(type, list); }
      if (!list.some((r) => r.fn === fn && r.capture === capture)) {
        list.push({ fn, capture });
      }
    },
    removeEventListener(type, fn, options) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const list = winListeners.get(type);
      if (!list) return;
      const idx = list.findIndex((r) => r.fn === fn && r.capture === capture);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(evt) {
      if (!evt.target) evt.target = win;
      evt.currentTarget = win;
      const list = winListeners.get(evt.type)?.slice() ?? [];
      for (const rec of list) {
        if (rec.capture) invokeListener(rec.fn, evt);
        if (evt.propagationStopped) return !evt.defaultPrevented;
      }
      for (const rec of list) {
        if (!rec.capture) invokeListener(rec.fn, evt);
        if (evt.propagationStopped) return !evt.defaultPrevented;
      }
      return !evt.defaultPrevented;
    },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
    requestAnimationFrame: (cb) => { cb(16.67); return 1; },
    cancelAnimationFrame: () => {},
    Node: MiniNode,
    Element: MiniNode,
    HTMLElement: MiniNode,
    HTMLInputElement: MiniInputNode,
    HTMLTextAreaElement: MiniTextAreaNode,
    HTMLSelectElement: MiniSelectNode,
    HTMLIFrameElement: MiniIFrameNode,
    Event: MiniEvent,
    KeyboardEvent: MiniKeyboardEvent,
  };

  const doc = new MiniDocument(win);
  win.document = doc;

  class MockResizeObserver {
    private cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) { this.cb = cb; }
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
  g.Node = MiniNode;
  g.Element = MiniNode;
  g.HTMLElement = MiniNode;
  g.HTMLInputElement = MiniInputNode;
  g.HTMLTextAreaElement = MiniTextAreaNode;
  g.HTMLSelectElement = MiniSelectNode;
  g.HTMLIFrameElement = MiniIFrameNode;
  g.Event = MiniEvent;
  g.KeyboardEvent = MiniKeyboardEvent;
  g.ResizeObserver = MockResizeObserver;
  g.sessionStorage = fakeSessionStorage;
  g.requestAnimationFrame = win.requestAnimationFrame;
  g.cancelAnimationFrame = win.cancelAnimationFrame;
  g.IS_REACT_ACT_ENVIRONMENT = true;

  const container = doc.createElement('div');
  doc.body.appendChild(container);

  return {
    win,
    doc,
    container,
    sessionBacking,
    setInputValue(el: MiniNode, nextValue: string) {
      const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
      if (desc?.set) desc.set.call(el, nextValue);
      else (el as unknown as { value: string }).value = nextValue;
      el.dispatchEvent(new MiniEvent('input', { bubbles: true, cancelable: true }));
    },
    findButtonByText(label: string): MiniNode | null {
      return (
        container
          .querySelectorAll('button')
          .find((b) => b.textContent.trim().includes(label)) ?? null
      );
    },
    teardown() {
      g.window = saved.window;
      g.document = saved.document;
      g.Node = saved.Node;
      g.Element = saved.Element;
      g.HTMLElement = saved.HTMLElement;
      g.HTMLInputElement = saved.HTMLInputElement;
      g.HTMLTextAreaElement = saved.HTMLTextAreaElement;
      g.HTMLSelectElement = saved.HTMLSelectElement;
      g.HTMLIFrameElement = saved.HTMLIFrameElement;
      g.Event = saved.Event;
      g.KeyboardEvent = saved.KeyboardEvent;
      g.ResizeObserver = saved.ResizeObserver;
      g.sessionStorage = saved.sessionStorage;
      g.requestAnimationFrame = saved.requestAnimationFrame;
      g.cancelAnimationFrame = saved.cancelAnimationFrame;
      g.IS_REACT_ACT_ENVIRONMENT = saved.IS_REACT_ACT_ENVIRONMENT;
    },
  };
}

function makeCampaign(id = 'mkt-test-board'): Storyboard {
  return {
    id,
    title: 'Launch Campaign Test',
    frames: [
      {
        id: 'm-1',
        type: 'message',
        title: 'Hero Claim',
        summary: 'Local-first storyboard positioning.',
        position: { x: 0, y: 0 },
        size: { width: 220, height: 140 },
        content: {
          objective: 'Drive awareness',
          channel: 'Landing page',
          messageClaim: 'Zero cloud lock-in',
        },
        annotations: [],
      },
      {
        id: 'm-2',
        type: 'conversion',
        title: 'Download CTA',
        summary: 'Install release package.',
        position: { x: 340, y: 0 },
        size: { width: 220, height: 140 },
        content: {
          conversionGoal: 'Install package',
          metrics: ['Install count'],
        },
        annotations: [],
      },
    ],
    connections: [
      { id: 'mc-1', fromFrameId: 'm-1', toFrameId: 'm-2', type: 'sequence' },
    ],
  };
}

function MarketingBoardHarness({
  initialBoard,
  viewStorageKey,
  onRemovedFrame,
  onRemovedConnection,
}: {
  initialBoard: Storyboard;
  viewStorageKey?: string;
  onRemovedFrame?: (id: string) => void;
  onRemovedConnection?: (id: string) => void;
}) {
  const history = useProjectHistory<Storyboard>(initialBoard);
  const editSession = useEditPanelSession();
  const [showPatchDrawer, setShowPatchDrawer] = useState(false);

  const handleBeatChange = (
    frameId: string,
    basics: FrameBasicsPatch,
    content: Partial<MarketingFrameContent>,
  ) => {
    const cur = history.projectRef.current;
    history.commit({
      ...cur,
      frames: cur.frames.map((f) =>
        f.id === frameId
          ? {
              ...f,
              ...(basics.title !== undefined ? { title: basics.title } : {}),
              ...(basics.summary !== undefined ? { summary: basics.summary } : {}),
              content: { ...(f.content ?? {}), ...content },
            }
          : f,
      ),
    });
  };

  return (
    <>
      <MarketingStoryboardCanvas
        storyboard={history.project}
        viewStorageKey={viewStorageKey}
        editSession={editSession}
        boardRevision={history.revision}
        onBeatChange={handleBeatChange}
        topology={{
          undo: {
            canUndo: history.canUndo,
            canRedo: history.canRedo,
            undoDepth: history.undoDepth,
            redoDepth: history.redoDepth,
            onUndo: () => { history.undo(); },
            onRedo: () => { history.redo(); },
          },
          onAddFrame: () => true,
          onRemoveFrame: (id) => {
            onRemovedFrame?.(id);
            const cur = history.projectRef.current;
            history.commit({
              ...cur,
              frames: cur.frames.filter((f) => f.id !== id),
              connections: cur.connections.filter(
                (c) => c.fromFrameId !== id && c.toFrameId !== id,
              ),
            });
            editSession.handleFrameDeleted(id);
            return true;
          },
          onAddConnection: () => true,
          onUpdateConnection: () => true,
          onRemoveConnection: (id) => {
            onRemovedConnection?.(id);
            const cur = history.projectRef.current;
            history.commit({
              ...cur,
              connections: cur.connections.filter((c) => c.id !== id),
            });
            return true;
          },
          onOpenPatchReview: () => {
            editSession.requestCloseOrAction(
              () => setShowPatchDrawer(true),
              'Open patch review',
            );
          },
        }}
      />
      {showPatchDrawer && (
        <PatchReviewDrawer
          domain="marketing"
          currentBoard={history.project}
          onAcceptVariant={() => {}}
          onClose={() => setShowPatchDrawer(false)}
        />
      )}
    </>
  );
}

describe('Marketing Storyboard UX Hooks (mounted React 19)', () => {
  let dom: ReturnType<typeof installMiniDom>;
  let root: Root | null = null;

  beforeEach(() => {
    stageSpy.stageHandle = null;
    stageSpy.onStageClick = null;
    dom = installMiniDom();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    dom.teardown();
  });

  function selectFirstFrame() {
    const options = dom.container.querySelectorAll('[role="option"]');
    expect(options.length).toBeGreaterThan(0);
    act(() => {
      options[0].click();
    });
  }

  function clickEditBeat() {
    const btn = dom.findButtonByText('Edit Beat');
    expect(btn).not.toBeNull();
    act(() => {
      btn!.click();
    });
  }

  function clickCanvasBackground() {
    expect(stageSpy.onStageClick).not.toBeNull();
    expect(stageSpy.stageHandle).not.toBeNull();
    act(() => {
      stageSpy.onStageClick!({ target: stageSpy.stageHandle });
    });
  }

  it('guards dirty edits on canvas click, Escape, and Patch Review toggle with Keep Editing, Discard Changes, and Save & Continue', () => {
    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(MarketingBoardHarness, { initialBoard: makeCampaign() }));
    });

    selectFirstFrame();
    clickEditBeat();

    const titleInput = dom.container.querySelector('input[aria-label="Title"]');
    expect(titleInput).not.toBeNull();
    expect(titleInput!.value).toBe('Hero Claim');

    act(() => {
      dom.setInputValue(titleInput!, 'Hero Claim (Draft)');
    });

    // 1. Canvas click blocked while dirty
    clickCanvasBackground();
    expect(dom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();

    // Keep Editing preserves draft
    act(() => {
      dom.findButtonByText('Keep Editing')!.click();
    });
    expect(dom.container.querySelector('[data-testid="unsaved-edit-guard"]')).toBeNull();
    expect(dom.container.querySelector('input[aria-label="Title"]')?.value).toBe('Hero Claim (Draft)');

    // 2. Escape blocked while dirty -> Discard Changes closes without saving
    act(() => {
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    });
    expect(dom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();

    act(() => {
      dom.findButtonByText('Discard Changes')!.click();
    });
    expect(dom.container.querySelector('input[aria-label="Title"]')).toBeNull();

    // Re-open -> original title intact
    selectFirstFrame();
    clickEditBeat();
    const titleInput2 = dom.container.querySelector('input[aria-label="Title"]')!;
    expect(titleInput2.value).toBe('Hero Claim');

    // 3. Patch Review toggle blocked while dirty -> Save & Continue saves and opens drawer
    act(() => {
      dom.setInputValue(titleInput2, 'Hero Claim (Saved)');
    });
    act(() => {
      dom.findButtonByText('Review Patch')!.click();
    });
    expect(dom.container.querySelector('[data-testid="unsaved-edit-guard"]')).not.toBeNull();
    expect(dom.doc.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();

    act(() => {
      dom.findButtonByText('Save & Continue')!.click();
    });
    expect(dom.container.querySelector('input[aria-label="Title"]')).toBeNull();
    expect(dom.doc.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();

    act(() => {
      dom.container.querySelector('button[aria-label="Close patch review drawer"]')!.click();
    });
    expect(dom.container.textContent).toContain('Hero Claim (Saved)');
  });

  it('supports Marketing Delete key, Escape connect-mode cancel, clean Escape unblocking Delete, and modal PatchReviewDrawer shortcut guard', () => {
    const removedFrames: string[] = [];
    const removedConnections: string[] = [];

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(
        React.createElement(MarketingBoardHarness, {
          initialBoard: makeCampaign(),
          onRemovedFrame: (id) => removedFrames.push(id),
          onRemovedConnection: (id) => removedConnections.push(id),
        }),
      );
    });

    // 1. Arm Connect mode, verify connect UI is shown, press Escape -> cancels connect mode!
    act(() => {
      dom.findButtonByText('Connect')!.click();
    });
    expect(dom.container.querySelector('select[aria-label="Connection source"]')).not.toBeNull();

    act(() => {
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    });
    expect(dom.container.querySelector('select[aria-label="Connection source"]')).toBeNull();

    // 2. Open edit mode cleanly -> Delete MUST be blocked while editing, and input focus guards viewport keys
    selectFirstFrame();
    clickEditBeat();
    const input = dom.container.querySelector('input[aria-label="Title"]')!;
    input.focus();
    const scaleWhileFocused = stageSpy.stageHandle!.scaleX();
    act(() => {
      input.dispatchEvent(new MiniKeyboardEvent('keydown', { key: '+', bubbles: true, cancelable: true }));
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
    });
    expect(stageSpy.stageHandle!.scaleX()).toBe(scaleWhileFocused);
    expect(removedFrames).toEqual([]);
    input.blur();

    // Clean canvas click clears editingFrameId
    clickCanvasBackground();
    expect(dom.container.querySelector('input[aria-label="Title"]')).toBeNull();

    // Re-open edit mode cleanly -> clean Escape clears editingFrameId (and selection)
    selectFirstFrame();
    clickEditBeat();
    expect(dom.container.querySelector('input[aria-label="Title"]')).not.toBeNull();
    act(() => {
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    });
    expect(dom.container.querySelector('input[aria-label="Title"]')).toBeNull();

    // 3. Select connection (3rd option in AccessibleFrameList) and verify modal blocks Delete
    const options = dom.container.querySelectorAll('[role="option"]');
    expect(options.length).toBe(3); // 2 frames + 1 connection
    act(() => {
      options[2].click();
    });

    act(() => {
      dom.findButtonByText('Review Patch')!.click();
    });
    expect(dom.doc.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();

    const scaleBefore = stageSpy.stageHandle!.scaleX();
    act(() => {
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: '+', cancelable: true }));
    });
    expect(removedConnections).toEqual([]);
    expect(stageSpy.stageHandle!.scaleX()).toBe(scaleBefore);

    // Close modal -> Delete removes selected connection, then select frame & Delete removes frame!
    act(() => {
      dom.container.querySelector('button[aria-label="Close patch review drawer"]')!.click();
    });
    act(() => {
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
    });
    expect(removedConnections).toEqual(['mc-1']);

    selectFirstFrame();
    act(() => {
      dom.win.dispatchEvent(new MiniKeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
    });
    expect(removedFrames).toEqual(['m-1']);
  });

  it('auto-resyncs clean MarketingBeatEditPanel on Undo revision bump and prompts Reload Reverted Values / Keep Draft when dirty', () => {
    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(React.createElement(MarketingBoardHarness, { initialBoard: makeCampaign() }));
    });

    // Save an edit so Undo stack has prior title ("Hero Claim" -> "Hero Claim v2")
    selectFirstFrame();
    clickEditBeat();
    act(() => {
      dom.setInputValue(dom.container.querySelector('input[aria-label="Title"]')!, 'Hero Claim v2');
    });
    act(() => {
      dom.findButtonByText('Save Beat')!.click();
    });

    // Re-open cleanly -> shows "Hero Claim v2"
    clickEditBeat();
    expect(dom.container.querySelector('input[aria-label="Title"]')!.value).toBe('Hero Claim v2');

    // Clean Undo -> auto-resyncs to "Hero Claim" without conflict banner
    act(() => {
      dom.container.querySelector('button[aria-label="Undo"]')!.click();
    });
    expect(dom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();
    expect(dom.container.querySelector('input[aria-label="Title"]')!.value).toBe('Hero Claim');

    // Dirty edit + Redo -> conflict banner appears, draft preserved
    act(() => {
      dom.setInputValue(dom.container.querySelector('input[aria-label="Title"]')!, 'Local Marketing Draft');
    });
    act(() => {
      dom.container.querySelector('button[aria-label="Redo"]')!.click();
    });
    expect(dom.container.querySelector('[data-testid="revision-conflict-banner"]')).not.toBeNull();
    expect(dom.container.querySelector('input[aria-label="Title"]')!.value).toBe('Local Marketing Draft');

    // Keep Draft dismisses conflict and preserves draft
    act(() => {
      dom.findButtonByText('Keep Draft')!.click();
    });
    expect(dom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();
    expect(dom.container.querySelector('input[aria-label="Title"]')!.value).toBe('Local Marketing Draft');

    // Undo again -> conflict reappears; Reload Reverted Values reloads "Hero Claim"
    act(() => {
      dom.container.querySelector('button[aria-label="Undo"]')!.click();
    });
    expect(dom.container.querySelector('[data-testid="revision-conflict-banner"]')).not.toBeNull();
    act(() => {
      dom.findButtonByText('Reload Reverted Values')!.click();
    });
    expect(dom.container.querySelector('[data-testid="revision-conflict-banner"]')).toBeNull();
    expect(dom.container.querySelector('input[aria-label="Title"]')!.value).toBe('Hero Claim');
  });

  it('restores persisted Marketing viewport on mount via usePersistedBoardView + initialViewState without autoFit clobbering it', () => {
    marketingBoardViewStorage.save('mkt-persisted-board', { scale: 1.85, x: -210, y: 72 });

    root = createRoot(dom.container as unknown as Element);
    act(() => {
      root!.render(
        React.createElement(MarketingBoardHarness, {
          initialBoard: makeCampaign('mkt-persisted-board'),
        }),
      );
    });

    expect(stageSpy.stageHandle).not.toBeNull();
    expect(stageSpy.stageHandle!.scaleX()).toBeCloseTo(1.85, 5);
    expect(stageSpy.stageHandle!.x()).toBe(-210);
    expect(stageSpy.stageHandle!.y()).toBe(72);
  });
});
