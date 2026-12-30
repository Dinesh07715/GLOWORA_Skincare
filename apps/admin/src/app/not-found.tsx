import Link from 'next/link';
export default function NotFound() { return <div className="card px-6 py-16 text-center"><h1 className="text-xl font-bold">This page does not exist</h1><p className="mt-1 text-mute">It may have been moved or deleted.</p><Link href="/" className="btn-primary mt-4">Go to home</Link></div>; }
