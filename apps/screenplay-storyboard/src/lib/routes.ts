// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { createStoryboardRoutes } from '@storyboard-os/routing';

export const screenplayRoutes = createStoryboardRoutes({
  storyboardBasePath: '/scenes',
});

export function sceneBoardHref(sceneId: string): string {
  return screenplayRoutes.boardRoute(sceneId);
}

export function sceneHandoffHref(sceneId: string): string {
  return `${screenplayRoutes.boardRoute(sceneId)}/handoff`;
}

export function sceneFrameHref(sceneId: string, frameId: string): string {
  return screenplayRoutes.frameRoute(sceneId, frameId);
}
