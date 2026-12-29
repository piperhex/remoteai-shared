import { ClientUpdatesConnection } from './clientUpdates';

export interface AuthorizationResult { status: 'complete' | 'failed'; message?: string }
interface Options {
  baseUrl: string;
  sessionId: string;
  embedded: boolean;
  expiresIn: number;
  accessToken: () => string | undefined;
  recoverAuthentication: (token?: string) => Promise<void>;
}

/** A private, short-lived subscription; never replay an authorization result in the global topic store. */
export function watchAccountAuthorization(options: Options, finish: (result: AuthorizationResult) => void) {
  let active = true;
  const connection = new ClientUpdatesConnection({
    baseUrl: options.baseUrl,
    topics: ['oauth'],
    credentials: () => {
      const accessToken = options.accessToken();
      return accessToken ? { accessToken, sessionId: options.sessionId, embedded: options.embedded } : undefined;
    },
    recoverAuthentication: options.recoverAuthentication,
    snapshot: (_, data) => {
      if (!data || typeof data !== 'object' || !('status' in data)) return;
      if (data.status === 'complete' || data.status === 'failed') {
        complete({ status: data.status,
          message: 'message' in data && typeof data.message === 'string' ? data.message : undefined });
      }
    },
    error: (_, code) => {
      if (code === 'expired' || code === 'forbidden') complete({ status: 'failed' });
    },
  });
  const timer = setTimeout(() => complete({ status: 'failed' }), Math.max(1, options.expiresIn) * 1000);
  function stop() {
    active = false;
    clearTimeout(timer);
    connection.stop();
  }
  function complete(result: AuthorizationResult) {
    if (!active) return;
    stop();
    if (options.accessToken()) finish(result);
  }
  connection.start();
  return stop;
}
