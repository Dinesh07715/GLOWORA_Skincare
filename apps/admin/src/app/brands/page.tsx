'use client';
import { ResourcePage } from '@/components/resource';
import { SEO } from '@/components/seo-fields';
import { OnOff, Thumb } from '@/components/ui';
import { num } from '@/lib/format';
export default function Brands() { return <ResourcePage title="Brands" one="Brand" module="categories" path="/brands" intro="Needed only if you sell more than one brand." search="Brand name" blank={{ active: true, seo: {} }} cols={[{ label: 'Brand', cell: (b) => <span className="flex items-center gap-3"><Thumb src={b.logo} /><span className="font-semibold">{b.name}</span></span> }, { label: 'Products', right: true, cell: (b) => num(b.products) }, { label: 'Status', cell: (b) => <OnOff on={b.active} /> }]} fields={[{ k: 'name', label: 'Name', required: true }, { k: 'logo', label: 'Logo', type: 'image' }, { k: 'description', label: 'Description', type: 'area' }, { k: 'active', label: 'On the website', type: 'switch' }, ...SEO]} />; }
