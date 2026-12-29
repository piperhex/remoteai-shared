import { invoke } from '../platform/localBackend';
import type { AntigravityTransport } from './antigravityAccounts';

export const localAntigravityAccounts: AntigravityTransport = {
  request: request => invoke('antigravity_account_request', { request }),
};
