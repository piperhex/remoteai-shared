import { useEffect, useRef, useState } from 'react';
import { Dropdown, theme } from 'antd';
import { ChevronDown, MonitorSmartphone } from 'lucide-react';
import type { MarketText } from '../provider-market/i18n';
import type { BrowserAgentCatalog, BrowserClient } from './automation';

export function BrowserAgentSetting({ client, reload, t }: { client: BrowserClient; reload: () => void; t: MarketText }) {
  const { token } = theme.useToken();
  const [catalog, setCatalog] = useState<BrowserAgentCatalog>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const requestId = useRef(0);
  const changing = useRef(false);
  const request = async (selected?: string) => {
    const id = ++requestId.current;
    setFailed(false);
    try {
      const reply = await client.request({ threadId: 'browser-settings', command: { action: 'userAgents', selected } });
      if (!reply.userAgents) throw new Error('Missing User-Agent profiles');
      if (id === requestId.current) setCatalog(reply.userAgents);
      return !!reply.userAgents;
    } catch { if (id === requestId.current) setFailed(true); return false; }
  };
  useEffect(() => {
    changing.current = false; setCatalog(undefined); setSaving(false); setOpen(false);
    void request();
    return () => { requestId.current++; };
  }, [client]);
  const options = [{ key: 'chrome', label: 'Chrome' }, { key: 'system', label: t('market.browserAgentSystem') },
    ...(catalog?.profiles.map(p => ({ key: p.id, label: p.name })) ?? [])];
  const choose = async (id: string) => {
    setOpen(false);
    if (changing.current || id === catalog?.selected) return;
    changing.current = true; setSaving(true);
    const operation = request(id);
    const generation = requestId.current;
    const saved = await operation;
    if (requestId.current !== generation) return;
    changing.current = false; setSaving(false);
    if (saved) reload();
  };
  return <>
    <Dropdown trigger={['click']} placement="bottomRight" open={open} onOpenChange={setOpen}
      getPopupContainer={trigger => trigger.parentElement!} overlayClassName="browser-search-dropdown"
      menu={{ selectable: true, selectedKeys: catalog ? [catalog.selected] : [], items: options,
        onClick: ({ key }) => void choose(key) }}>
      <button type="button" className="browser-settings-action browser-search-trigger" aria-haspopup="menu"
        aria-expanded={open} disabled={!catalog || saving} title={t('market.browserAgentHelp')}>
        <MonitorSmartphone size="1.25em" /><span>{t('market.browserAgentProfile')}</span>
        <span className="browser-search-value">{options.find(item => item.key === catalog?.selected)?.label}</span>
        <ChevronDown size="1em" />
      </button>
    </Dropdown>
    {(failed || catalog?.offline) && <span role="status" style={{ color: failed ? token.colorError : token.colorTextSecondary }}>
      {t(failed ? 'market.browserFailed' : 'market.browserAgentOffline')}</span>}
  </>;
}
