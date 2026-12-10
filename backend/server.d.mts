import type { IncomingMessage, ServerResponse } from 'node:http';

export interface FoundlyHandlerOptions {
  dbPath?: string;
  googleOidc?: { clientId?: string; clientSecret?: string; redirectUri?: string };
  cookieSecure?: boolean;
  allowedOrigins?: string[];
  staticDir?: string | null;
  authRateLimit?: { windowMs: number; maxRequests: number };
  mutationRateLimit?: { windowMs: number; maxRequests: number };
}

export interface FoundlyHandlerInstance {
  handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
  db: unknown;
  close: () => void;
}

export function createFoundlyHandler(
  options?: FoundlyHandlerOptions
): FoundlyHandlerInstance;
