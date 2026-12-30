'use client';
export default function Problem({ reset }: { reset: () => void }) { return <div className="card px-6 py-16 text-center" role="alert"><h1 className="text-xl font-bold">Something went wrong on this page</h1><p className="mt-1 text-mute">Your saved work is safe. Try again, or reload the page.</p><button className="btn-primary mt-4" onClick={reset}>Try again</button></div>; }
