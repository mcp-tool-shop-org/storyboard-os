// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// Full-page recovery for STORE_UNREADABLE / STORE_CORRUPT on RPG board and handoff.

import { CorruptStoreRecovery as SharedCorruptStoreRecovery } from '@storyboard-os/app-shell';
import { downloadRawStoreBlobAsync } from '../../lib/storyboard/projectStorage';
import { CORRUPT_STORE } from '../../lib/storyboard/projectListEmpty';

export default function CorruptStoreRecovery() {
  return (
    <SharedCorruptStoreRecovery
      onDownloadRawBlob={downloadRawStoreBlobAsync}
      title={CORRUPT_STORE.title}
      body={CORRUPT_STORE.body}
      backHref="/projects"
      backLabel="← Back to Projects"
    />
  );
}
