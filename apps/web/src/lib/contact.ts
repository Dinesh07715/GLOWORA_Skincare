export const wa = (n: string) => { const d = n.replace(/\D/g, ''); return `https://wa.me/${d.length === 10 ? `91${d}` : d}`; };
