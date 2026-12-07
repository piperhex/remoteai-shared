import { useMemo, type ReactNode } from 'react';
import type { ChatController } from '../client/controller';
import { remoteBrowserClient } from '../../browser/remoteClient';
import { BrowserClientContext } from '../../file-preview/workspace/browserClient';

export function ChatBrowserProvider({ controller, children }: { controller: ChatController; children: ReactNode }) {
  const client = useMemo(() => remoteBrowserClient(controller), [controller]);
  return <BrowserClientContext.Provider value={client}>{children}</BrowserClientContext.Provider>;
}
