import type { Field } from './fields';
export const SEO: Field[] = [{ k: 'seo-part', label: 'Search engines', type: 'section', help: 'You can leave these empty' }, { k: 'slug', label: 'Web address', help: 'Made from the name if empty. Changing it breaks old links.' }, { k: 'seo.title', label: 'Title on Google' }, { k: 'seo.description', label: 'Description on Google', type: 'area', rows: 2 }];
export const DATES: Field[] = [{ k: 'startsAt', label: 'Starts', type: 'date', half: true }, { k: 'endsAt', label: 'Ends', type: 'date', half: true }];
