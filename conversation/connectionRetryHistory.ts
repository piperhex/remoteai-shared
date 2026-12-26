import type { GuiEvent, Thread, Turn } from './types';

/** Countdown ownership never transfers to an offline copy or an older history response. */
export function withoutConnectionRetries(thread: Thread, cleared?: Map<string, string>): Thread {
  const matches = (turn: Turn) => turn.connectionRetry
    && (!cleared || cleared.get(turn.id) === turn.connectionRetry.errorId);
  if (!thread.turns?.some(matches)) return thread;
  const turns = thread.turns.map(turn => {
    if (!matches(turn)) return turn;
    const { connectionRetry: _retry, ...rest } = turn;
    return rest;
  });
  return { ...thread, turns };
}

/** A clear can arrive before the corresponding turn has even loaded into a viewer. */
export class ConnectionRetryHistory {
  private pending = new Set<{ id: string; cleared: Map<string, string> }>();

  receive({ method, params }: GuiEvent) {
    if (method !== 'turn/connectionRetry/cleared' || !params.turnId || !params.errorId) return;
    for (const read of this.pending) {
      if (read.id === params.threadId) read.cleared.set(params.turnId, params.errorId);
    }
  }

  async read<T extends { thread: Thread }>(id: string, request: () => Promise<T>): Promise<T> {
    const read = { id, cleared: new Map<string, string>() };
    this.pending.add(read);
    try {
      const result = await request();
      if (!read.cleared.size || result.thread.id !== id) return result;
      return { ...result, thread: withoutConnectionRetries(result.thread, read.cleared) };
    } finally {
      this.pending.delete(read);
    }
  }
}
