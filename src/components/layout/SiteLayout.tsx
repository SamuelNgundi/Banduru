import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

export function SiteLayout({ children }: { children: ReactNode }) {
  const location = useLocation();

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:border-[3px] focus:border-ink focus:bg-accent focus:px-4 focus:py-2 focus:font-display focus:text-sm focus:uppercase focus:tracking-[0.1em] focus:text-accent-foreground"
      >
        Skip to content
      </a>
      <div aria-hidden className="page-atmosphere" />
      <div className="relative z-10 flex min-h-screen w-full flex-col">
        <SiteHeader />
        <main id="main-content" tabIndex={-1} key={location.pathname} className="page-enter flex-1">
          {children}
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
