// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

export { VERSION } from './version';

export {
  createStoryboardRoutes,
} from './routes';

export type {
  StoryboardRouteConfig,
  StoryboardRoutes,
} from './routes';

export {
  parseBoardRoute,
  parseProjectRoute,
} from './parseBoardRoute';

export type {
  ParsedBoardRoute,
  ParsedProjectRoute,
  ParseBoardRouteOptions,
  ParseProjectRouteOptions,
} from './parseBoardRoute';
