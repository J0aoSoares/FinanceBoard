export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface SessionLocks {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

export interface SessionChannel {
  post(accessToken: string): void;
  subscribe(listener: (accessToken: string) => void): () => void;
}

export interface SessionSyncDeps {
  locks: SessionLocks | null;
  channel: SessionChannel | null;
  getVersion(): number;
  readRefreshToken(): string | null;
  storeSession(pair: TokenPair): void;
  adoptAccessToken(accessToken: string): void;
  rotate(refreshToken: string): Promise<TokenPair>;
}

export const REFRESH_LOCK_NAME = 'financeboard.refresh';

export class MissingRefreshTokenError extends Error {
  constructor() {
    super('Sessão expirada');
    this.name = 'MissingRefreshTokenError';
  }
}

export function createSessionSync(deps: SessionSyncDeps) {
  let inFlight: Promise<void> | null = null;

  const unsubscribe =
    deps.channel?.subscribe((accessToken) =>
      deps.adoptAccessToken(accessToken),
    ) ?? (() => undefined);

  const rotateNow = async () => {
    const refreshToken = deps.readRefreshToken();
    if (!refreshToken) {
      throw new MissingRefreshTokenError();
    }
    const pair = await deps.rotate(refreshToken);
    deps.storeSession(pair);
    deps.channel?.post(pair.accessToken);
  };

  const coordinated = (versionAtStart: number) => () =>
    (deps.locks as SessionLocks).request(REFRESH_LOCK_NAME, async () => {
      if (deps.getVersion() !== versionAtStart) {
        return;
      }
      await rotateNow();
    });

  const refresh = (): Promise<void> => {
    if (!inFlight) {
      const run = deps.locks ? coordinated(deps.getVersion()) : rotateNow;
      inFlight = run().finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  };

  return { refresh, close: unsubscribe };
}

export function browserLocks(): SessionLocks | null {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    return null;
  }
  return {
    request: (name, callback) => navigator.locks.request(name, callback),
  };
}

export function browserChannel(name: string): SessionChannel | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  const channel = new BroadcastChannel(name);
  return {
    post: (accessToken) => channel.postMessage({ accessToken }),
    subscribe: (listener) => {
      const handler = (event: MessageEvent<{ accessToken?: unknown }>) => {
        if (typeof event.data?.accessToken === 'string') {
          listener(event.data.accessToken);
        }
      };
      channel.addEventListener('message', handler);
      return () => channel.removeEventListener('message', handler);
    },
  };
}
