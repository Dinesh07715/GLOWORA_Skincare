'use client';
import useSWR from 'swr';
import { ResourcePage } from '@/components/resource';
import { tree } from '@/components/shared-data';
import { SEO } from '@/components/seo-fields';
import { OnOff, Pick, Thumb } from '@/components/ui';
import { num } from '@/lib/format';
export default function Categories() {
  const { data } = useSWR('/categories?limit=200'), names = new Map(tree(data?.items ?? []).map((c) => [c.id, c.name]));
  return <ResourcePage title="Categories" one="Category" module="categories" path="/categories" intro="Groups in the website menu. Put a category inside another to make a submenu." reorder search="Category name" blank={{ active: true, showInMenu: true, featured: false, returnable: true, parent: null, promoLinks: [], featuredProducts: [], seo: {} }}
    filters={(l) => <Pick label="All levels" value={l.q.parent} onChange={(parent) => l.set({ parent })} options={[['none', 'Main categories'], ...(data?.items ?? []).filter((c: any) => !c.parent).map((c: any): [string, string] => [c._id, `Inside ${c.name}`])]} />}
    cols={[{ label: 'Category', cell: (c) => <span className="flex items-center gap-3"><Thumb src={c.image} /><span className="font-semibold">{names.get(c._id) ?? c.name}</span></span> }, { label: 'Products', right: true, cell: (c) => num(c.products) }, { label: 'In the menu', cell: (c) => <OnOff on={c.showInMenu} yes="Yes" no="No" /> }, { label: 'On homepage', cell: (c) => <OnOff on={c.featured} yes="Yes" no="No" /> }, { label: 'Status', cell: (c) => <OnOff on={c.active} /> }]} remove="Its products stay, but they leave this category. A category with subcategories cannot be deleted."
    fields={[{ k: 'name', label: 'Name', required: true }, { k: 'parent', label: 'Inside', type: 'ref', source: 'categories', empty: 'A main category' }, { k: 'description', label: 'Description', type: 'area' }, { k: 'image', label: 'Picture', type: 'image', help: 'Square. Used in lists of categories.' }, { k: 'banner', label: 'Wide banner', type: 'image', help: 'Shown on top of the category page' }, { k: 'active', label: 'On the website', type: 'switch' }, { k: 'showInMenu', label: 'Show in the menu', type: 'switch' }, { k: 'featured', label: 'Show on the homepage', type: 'switch' }, { k: 'returnable', label: 'Products can be returned', type: 'switch' }, { k: 'menu', label: 'Menu extras', type: 'section', help: 'Shown when the menu of a main category is open' }, { k: 'featuredProducts', label: 'Products in the menu', type: 'refs', source: 'products', max: 4 }, { k: 'promoLinks', label: 'Offers in the menu', type: 'list', max: 4, add: 'Add offer link', fields: [{ k: 'label', label: 'Text', half: true }, { k: 'link', label: 'Link', half: true, placeholder: '/offers' }, { k: 'image', label: 'Picture', type: 'image' }] }, ...SEO]} />;
}
