import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createSessionSync,
  type SessionChannel,
  type SessionLocks,
  type TokenPair,
} from './session-sync.ts';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeBackend() {
  let counter = 0;
  const used = new Set<string>();
  let current = 'refresh-0';
  let familyRevoked = false;
  let rotations = 0;

  return {
    get familyRevoked() {
      return familyRevoked;
    },
    get rotations() {
      return rotations;
    },
    initial: current,
    async rotate(presented: string): Promise<TokenPair> {
      await tick(5);
      if (familyRevoked || used.has(presented)) {
        familyRevoked = true;
        throw new Error('Refresh token já utilizado');
      }
      if (presented !== current) {
        throw new Error('Refresh token inválido');
      }
      used.add(presented);
      rotations += 1;
      counter += 1;
      current = `refresh-${counter}`;
      return { accessToken: `access-${counter}`, refreshToken: current };
    },
  };
}

function fakeLocks(): SessionLocks {
  let queue: Promise<unknown> = Promise.resolve();
  return {
    request<T>(_name: string, callback: () => Promise<T>) {
      const run = queue.then(callback, callback);
      queue = run.catch(() => undefined);
      return run;
    },
  };
}

function fakeBus(delayMs: number) {
  const listeners = new Map<number, (token: string) => void>();
  let nextId = 0;
  return (): SessionChannel => {
    const id = nextId++;
    return {
      post: (accessToken) => {
        for (const [listenerId, listener] of listeners) {
          if (listenerId === id) {
            continue;
          }
          if (delayMs < 0) {
            listener(accessToken);
          } else {
            setTimeout(() => listener(accessToken), delayMs);
          }
        }
      },
      subscribe: (listener) => {
        listeners.set(id, listener);
        return () => listeners.delete(id);
      },
    };
  };
}

function createTab(
  storage: Map<string, string>,
  backend: ReturnType<typeof fakeBackend>,
  locks: SessionLocks | null,
  channel: SessionChannel | null,
) {
  const tab = { accessToken: 'access-expired', version: 0 };
  const sync = createSessionSync({
    locks,
    channel,
    getVersion: () => tab.version,
    readRefreshToken: () => storage.get('refresh') ?? null,
    storeSession: (pair) => {
      tab.accessToken = pair.accessToken;
      tab.version += 1;
      storage.set('refresh', pair.refreshToken);
    },
    adoptAccessToken: (accessToken) => {
      tab.accessToken = accessToken;
      tab.version += 1;
    },
    rotate: (refreshToken) => backend.rotate(refreshToken),
  });
  return { tab, sync };
}

describe('renovação de sessão entre abas', () => {
  for (const delayMs of [0, 50]) {
    it(`duas abas renovando juntas não revogam a sessão (aviso entre abas em ${delayMs} ms)`, async () => {
      const backend = fakeBackend();
      const storage = new Map([['refresh', backend.initial]]);
      const locks = fakeLocks();
      const bus = fakeBus(delayMs);
      const first = createTab(storage, backend, locks, bus());
      const second = createTab(storage, backend, locks, bus());

      const results = await Promise.allSettled([
        first.sync.refresh(),
        second.sync.refresh(),
      ]);
      await tick(delayMs + 10);

      assert.deepEqual(
        results.map((result) => result.status),
        ['fulfilled', 'fulfilled'],
      );
      assert.equal(backend.familyRevoked, false);
      assert.notEqual(first.tab.accessToken, 'access-expired');
      assert.notEqual(second.tab.accessToken, 'access-expired');
      assert.equal(storage.get('refresh')?.startsWith('refresh-'), true);
    });
  }

  it('a aba que espera usa o token entregue pela outra em vez de rotacionar de novo', async () => {
    const backend = fakeBackend();
    const storage = new Map([['refresh', backend.initial]]);
    const locks = fakeLocks();
    const bus = fakeBus(-1);
    const first = createTab(storage, backend, locks, bus());
    const second = createTab(storage, backend, locks, bus());

    await Promise.all([first.sync.refresh(), second.sync.refresh()]);

    assert.equal(backend.rotations, 1);
    assert.equal(second.tab.accessToken, first.tab.accessToken);
    assert.equal(backend.familyRevoked, false);
  });

  it('sem navigator.locks mantém o comportamento anterior: uma renovação por aba', async () => {
    const backend = fakeBackend();
    const storage = new Map([['refresh', backend.initial]]);
    const first = createTab(storage, backend, null, null);
    const second = createTab(storage, backend, null, null);

    await Promise.all([first.sync.refresh(), first.sync.refresh()]);
    assert.equal(backend.rotations, 1);

    const results = await Promise.allSettled([
      first.sync.refresh(),
      second.sync.refresh(),
    ]);
    assert.equal(
      results.some((result) => result.status === 'rejected'),
      true,
    );
    assert.equal(backend.familyRevoked, true);
  });
});
