import { Link } from '@tanstack/react-router';

// Unknown URLs, prototypes, and views.
export function NotFound() {
  return (
    <main className='flex min-h-[70svh] w-full flex-col items-center justify-center gap-2 p-8 text-center'>
      <h1 className='text-xl font-semibold tracking-tight text-foreground'>Page not found</h1>
      <p className='text-sm text-balance text-muted-foreground'>
        There's nothing at this address.
        {/* Archived work isn't on the deployed site (src/platform/core/archive.ts), and nothing there says which address it was. */}
        {!import.meta.env.DEV && ' If it was archived, open the studio locally to see it.'}
      </p>
      <Link to='/' className='mt-2 rounded-sm text-sm font-medium text-foreground underline underline-offset-4'>
        Go to Home
      </Link>
    </main>
  );
}
