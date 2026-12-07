import { useContext, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { message } from 'antd';
import { useImageAnnotationTarget } from '../../chat/ImageAnnotations';
import { randomUUID } from '../../crypto/randomUUID';
import { BrowserClientContext } from '../../file-preview/workspace/browserClient';
import { uiText } from '../../localization/uiText';
import { pageUrl } from '../../provider-market/pageLink';
import type { BrowserTab } from '../../provider-market/browserState';
import { withFrameLayout } from './frameLayout';
import { interact } from './page';
import { pressKey } from './keyboard';
import { quoteBrowserPage, type PageCommand } from './session';

const noSubscription = () => () => {};
type Runner = (command: PageCommand) => Promise<unknown>;

function frameRunner(frame: HTMLIFrameElement): Runner {
  return command => withFrameLayout(frame, async () => {
    const view = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!frame.isConnected || !view || !doc) throw new Error('market.browserTabUnavailable');
    if (command.action === 'screenshot') {
      const { default: render } = await import('html2canvas');
      const canvas = await render(doc.documentElement, { windowWidth: view.innerWidth, windowHeight: view.innerHeight,
        width: view.innerWidth, height: view.innerHeight, x: view.scrollX, y: view.scrollY, logging: false, useCORS: true });
      return { image: { mimeType: 'image/jpeg', data: canvas.toDataURL('image/jpeg', .8).split(',')[1] } };
    }
    if (command.action === 'navigate') { view.location.assign(command.url); return { dispatched: true }; }
    if (command.action === 'reload') { view.location.reload(); return { dispatched: true }; }
    if (command.action === 'stop') { view.stop(); return { stopped: true }; }
    const result = interact(view, { ...command, snapshotId: randomUUID() }, pressKey, () => {});
    if (result.error) throw new Error(result.error === 'stale' ? 'market.browserStaleReference' : 'market.browserFailed');
    return result;
  });
}

export function useBrowserPageReference(options: {
  pages: RefObject<HTMLDivElement>; tabs: BrowserTab[]; enabled: boolean; referenced?: () => void;
}) {
  const target = useImageAnnotationTarget();
  const receiver = useSyncExternalStore(target?.subscribe ?? noSubscription, () => target?.current);
  const client = useContext(BrowserClientContext);
  const releases = useRef(new Map<string, Set<() => void>>()).current;
  useEffect(() => {
    for (const [id, callbacks] of releases) if (!options.tabs.some(tab => tab.id === id)) {
      callbacks.forEach(dispose => dispose()); releases.delete(id);
    }
  }, [options.tabs, releases]);
  useEffect(() => () => { releases.forEach(callbacks => callbacks.forEach(dispose => dispose())); releases.clear(); }, [releases]);
  return (tab: BrowserTab) => {
    if (!options.enabled || !receiver?.browser || tab.dataPage || tab.extensionOptions || tab.localFiles?.has(tab.url)
      || tab.automationThread && tab.automationThread !== receiver.browser.threadId
      || !pageUrl(tab.url) || Object.keys(tab.headers).length) return;
    return async () => {
      if (!target || target.current !== receiver) return;
      const container = options.pages.current?.querySelector<HTMLElement>(`[id="page-${CSS.escape(tab.id)}"]`);
      if (!container) return;
      const surface = container.querySelector<HTMLElement>('[data-page-capture]')?.dataset.pageCapture;
      const frame = container.querySelector<HTMLIFrameElement>('iframe[data-browser-frame]');
      let run: Runner | undefined;
      const owner = tab.automationClient ?? client;
      if (tab.automationThread) {
        const threadId = tab.automationThread;
        run = async command => (await owner.request({ threadId, tabId: tab.id, command })).result;
      } else if (surface === 'native' && isTauri()) {
        run = command => invoke('provider_browser_interact', { request: { threadId: 'viewer', tabId: tab.id, command } });
      } else if (frame?.contentDocument && frame.contentDocument.URL !== 'about:blank') run = frameRunner(frame);
      const dispose = (callback: () => void) => {
        const callbacks = releases.get(tab.id) ?? new Set();
        callbacks.add(callback); releases.set(tab.id, callbacks);
        return () => callbacks.delete(callback);
      };
      const doc = frame?.contentDocument;
      try {
        const added = await quoteBrowserPage({ receiver: receiver.browser!, current: () => target.current === receiver
          && container.isConnected, url: doc && pageUrl(doc.URL) ? doc.URL : tab.url,
          title: doc?.title || tab.title, page: run && { run, dispose }, uuid: randomUUID });
        if (added) { options.referenced?.(); requestAnimationFrame(() => receiver.focus()); }
      } catch { void message.error({ content: uiText('client.errors.theOperationFailedPleaseTryAgain'), style: { maxWidth: 400 } }); }
    };
  };
}
