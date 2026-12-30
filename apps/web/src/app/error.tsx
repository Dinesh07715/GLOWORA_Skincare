'use client';
export default function ErrorPage({ reset }: { reset: () => void }) { return <div className="wrap py-20 text-center"><h1 className="text-4xl">Something went wrong</h1><p className="mt-3 text-mute">Please try again. If it keeps happening, contact us.</p><button type="button" onClick={reset} className="btn-primary mt-6">Try again</button></div>; }
