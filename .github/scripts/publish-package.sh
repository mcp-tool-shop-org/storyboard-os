#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "Usage: $0 <package-name> <package-dir>" >&2
  exit 2
fi

PKG_NAME="$1"
PKG_DIR="$2"
PKG_VERSION="$(jq -r .version "${PKG_DIR}/package.json")"

write_status() {
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    echo "status=$1" >> "$GITHUB_OUTPUT"
  fi
}

is_live_on_npm() {
  local live
  live="$(pnpm view "${PKG_NAME}@${PKG_VERSION}" version 2>/dev/null || true)"
  [ "$live" = "$PKG_VERSION" ]
}

if is_live_on_npm; then
  echo "${PKG_NAME}@${PKG_VERSION} already published — skipping"
  write_status "skipped"
  exit 0
fi

if pnpm publish --filter "${PKG_NAME}" --no-git-checks --access public --provenance; then
  write_status "published"
  exit 0
fi

echo "::warning::pnpm publish failed for ${PKG_NAME}@${PKG_VERSION}; sleeping 15s to check npm propagation..."
sleep 15

if is_live_on_npm; then
  echo "${PKG_NAME}@${PKG_VERSION} is already live on npm after E409/propagation lag — treating as published"
  write_status "published"
  exit 0
fi

echo "Retrying pnpm publish for ${PKG_NAME}@${PKG_VERSION}..."
if pnpm publish --filter "${PKG_NAME}" --no-git-checks --access public --provenance; then
  write_status "published"
  exit 0
fi

sleep 15
if is_live_on_npm; then
  echo "${PKG_NAME}@${PKG_VERSION} is live on npm after retry — treating as published"
  write_status "published"
  exit 0
fi

echo "ERROR: failed to publish ${PKG_NAME}@${PKG_VERSION}" >&2
exit 1
