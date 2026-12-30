'use client';
import { useEffect, useRef } from 'react';
import { api } from '@/lib/api';
import { Loading } from './ui';
export function CampaignLink({ id }: { id: string }) {
  const once = useRef(false);
  useEffect(() => { if (once.current) return; once.current = true; api(`/campaigns/${id}/click`, { method: 'POST' }).then((r) => { try { sessionStorage.setItem('gw_campaign', id); } catch { /* blocked */ } location.replace(r.link); }, () => location.replace('/')); }, [id]);
  return <div className="wrap py-10"><Loading rows={2} /></div>;
}
