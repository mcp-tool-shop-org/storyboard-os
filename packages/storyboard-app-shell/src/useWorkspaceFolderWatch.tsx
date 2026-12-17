// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / useWorkspaceFolderWatch.ts ───────────────────────
//
// React hook binding `createWorkspaceFolderWatcher` to any vertical ProjectBoard.
// Preserves `connect-src 'none'` CSP (zero sockets, zero network calls) while:
//   - Letting Chromium users click "Link Folder" once via `showDirectoryPicker`.
//   - Polling single-flight every 1500 ms (pausing immediately on hidden tabs)
//     to discover incoming `.storyboard-patch.json` proposals matching the
//     active project & `canonicalBoardDigest`.
//   - Auto-saving the updated `.storyboard.json` Project Pack to the linked
//     folder whenever the canonical board digest advances (Accept, Edit, Undo, Redo).
//
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createWorkspaceFolderWatcher,
  isDirectoryAccessSupported,
  type DiscoveredPatchProposal,
  type WorkspaceFolderWatcher,
  type WorkspaceWatchSnapshot,
} from './fsaBridge';

export interface UseWorkspaceFolderWatchOptions {
  readonly domain: string;
  readonly projectId: string | null;
  readonly activeBoardDigest: string | null;
  readonly packFilename: string | null;
  readonly serializePack: () => string | null;
}

export interface WorkspaceWatchControls {
  readonly supported: boolean;
  readonly snapshot: WorkspaceWatchSnapshot;
  readonly activeProposalIndex: number;
  readonly setActiveProposalIndex: (index: number) => void;
  readonly linkFolder: () => Promise<boolean>;
  readonly unlinkFolder: () => void;
  readonly reauthorizeFolder: () => Promise<boolean>;
  readonly markConsumed: (proposalId: string) => void;
}

const INITIAL_SNAPSHOT: WorkspaceWatchSnapshot = {
  state: 'UNLINKED',
  folderName: null,
  pendingProposals: [],
  staleDigestCount: 0,
  wrongProjectCount: 0,
  lastError: null,
};

export function useWorkspaceFolderWatch({
  domain,
  projectId,
  activeBoardDigest,
  packFilename,
  serializePack,
}: UseWorkspaceFolderWatchOptions): WorkspaceWatchControls {
  const [supported, setSupported] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkspaceWatchSnapshot>(INITIAL_SNAPSHOT);
  const [activeProposalIndex, setActiveProposalIndex] = useState(0);
  const watcherRef = useRef<WorkspaceFolderWatcher | null>(null);
  const lastSavedDigestRef = useRef<string | null>(null);
  const serializeRef = useRef(serializePack);
  serializeRef.current = serializePack;

  useEffect(() => {
    setSupported(isDirectoryAccessSupported());
  }, []);

  useEffect(() => {
    if (!projectId || !activeBoardDigest) return;
    if (!watcherRef.current) {
      watcherRef.current = createWorkspaceFolderWatcher({
        domain,
        projectId,
        activeBoardDigest,
        onSnapshotChange: next => {
          setSnapshot(next);
          setActiveProposalIndex(prev =>
            next.pendingProposals.length === 0
              ? 0
              : Math.min(prev, next.pendingProposals.length - 1),
          );
        },
      });
    } else {
      watcherRef.current.setActiveBoard(projectId, activeBoardDigest);
    }
  }, [domain, projectId, activeBoardDigest]);

  useEffect(() => {
    return () => {
      watcherRef.current?.dispose();
      watcherRef.current = null;
    };
  }, []);

  // Auto-write canonical `.storyboard.json` to the linked workspace folder whenever the board digest changes
  useEffect(() => {
    const watcher = watcherRef.current;
    if (!watcher || !activeBoardDigest || !packFilename) return;
    const snap = watcher.getSnapshot();
    if (snap.state !== 'WATCHING' && snap.state !== 'PAUSED_HIDDEN') return;
    if (lastSavedDigestRef.current === activeBoardDigest) return;

    const jsonText = serializeRef.current();
    if (!jsonText) return;
    lastSavedDigestRef.current = activeBoardDigest;
    void watcher.saveBoardToWorkspace(packFilename, jsonText, activeBoardDigest);
  }, [activeBoardDigest, packFilename, snapshot.state]);

  const linkFolder = useCallback(async () => {
    const watcher = watcherRef.current;
    if (!watcher) return false;
    const ok = await watcher.linkDirectory();
    if (ok && activeBoardDigest && packFilename) {
      const jsonText = serializeRef.current();
      if (jsonText) {
        lastSavedDigestRef.current = activeBoardDigest;
        await watcher.saveBoardToWorkspace(packFilename, jsonText, activeBoardDigest);
      }
    }
    return ok;
  }, [activeBoardDigest, packFilename]);

  const unlinkFolder = useCallback(() => {
    lastSavedDigestRef.current = null;
    watcherRef.current?.unlink();
  }, []);

  const reauthorizeFolder = useCallback(async () => {
    return (await watcherRef.current?.reauthorize()) ?? false;
  }, []);

  const markConsumed = useCallback((proposalId: string) => {
    watcherRef.current?.markProposalConsumed(proposalId);
  }, []);

  return {
    supported,
    snapshot,
    activeProposalIndex,
    setActiveProposalIndex,
    linkFolder,
    unlinkFolder,
    reauthorizeFolder,
    markConsumed,
  };
}

export type { DiscoveredPatchProposal };
