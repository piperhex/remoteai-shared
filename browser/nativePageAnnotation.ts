import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { randomUUID } from '../crypto/randomUUID';

interface Registration { id: string; kind: 'provider' | 'conversation'; label: string; enabled: boolean;
  referenceLabel?: string; canReference?: boolean }
interface Selection { label: string; token: string; action?: 'reference' | 'annotate' | 'close' }
let pending: Promise<unknown> = Promise.resolve();

function update(request: Registration & { token: string }, remove = false) {
  const { id, kind, token, label, enabled, referenceLabel, canReference } = request;
  // Serialize registrations and cleanup across React remounts, without blocking the native UI.
  pending = pending.catch(() => {}).then(() => invoke('browser_annotation_menu', {
    request: { id, kind, token, binding: remove ? null : { token, label, enabled, referenceLabel, canReference } },
  }));
  return pending;
}

export function registerPageAnnotation(options: Registration, capture: (action?: Selection['action']) => void) {
  const request = { ...options, token: randomUUID() };
  const label = `${options.kind}-browser-${options.id}`;
  let disposed = false;
  const listener = listen<Selection>('browser-annotation-requested', event => {
    if (disposed || event.payload.label !== label || event.payload.token !== request.token) return;
    if (event.payload.action === 'close' || (event.payload.action === 'reference' ? options.canReference : options.enabled)) {
      capture(event.payload.action);
    }
  });
  const registered = listener.then(() => { if (!disposed) return update(request); });
  void registered.catch(error => console.error('Browser annotation menu unavailable', error));
  return () => {
    if (disposed) return;
    disposed = true;
    void listener.then(stop => stop()).catch(() => {}); // Registration failure was reported above.
    void registered.then(() => update(request, true)).catch(error => {
      console.debug('Browser annotation menu cleanup unavailable', error);
    });
  };
}
