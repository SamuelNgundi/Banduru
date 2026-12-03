import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, ShoppingBag } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ComicButton } from '@/components/comic/ComicButton';
import { useCart } from '@/contexts/CartContext';
import { useAsync } from '@/hooks/use-async';
import { fetchCurrentAccount } from '@/lib/api';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/', label: 'Conventions', end: true },
  { to: '/shop', label: 'Shop', end: false },
];

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    'border-b-[3px] px-2 py-1 font-display text-xs uppercase tracking-[0.12em] transition-colors',
    isActive
      ? 'border-primary text-foreground'
      : 'border-transparent text-muted-foreground hover:border-ink hover:text-foreground',
  );
}

function ScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(window.scrollY / max, 1) : 0);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] overflow-hidden">
      <div
        className="h-full origin-left bg-primary transition-transform duration-100 ease-out"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}

export function SiteHeader() {
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const account = useAsync(fetchCurrentAccount, [pathname]);
  const accountName = account.status === 'success' ? account.data.account.name : null;

  return (
    <header className="print-hide sticky top-0 z-40 border-b-[3px] border-ink bg-background/80 backdrop-blur-xl">
      <ScrollProgress />
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 md:h-20 md:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Banduru home">
          <span className="flex h-9 w-9 rotate-[-3deg] items-center justify-center border-[3px] border-ink bg-primary font-display text-lg text-primary-foreground shadow-ink-sm transition-transform duration-300 hover:rotate-0">
            B
          </span>
          <span className="font-display text-xl leading-none tracking-tight md:text-2xl">BANDURU</span>
        </Link>

        <nav className="ml-6 hidden items-center gap-4 md:flex" aria-label="Main">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ComicButton asChild tone="accent" size="md">
            <Link to="/cart" aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
              <ShoppingBag className="h-4 w-4" aria-hidden />
              <span className="hidden md:inline">Cart</span>
              <span
                key={count}
                className="flex h-5 min-w-5 animate-pop items-center justify-center border-2 border-ink bg-ink px-1 font-display text-[10px] leading-none text-paper"
              >
                {count}
              </span>
            </Link>
          </ComicButton>
          <Link
            to="/account"
            className="hidden min-h-11 items-center border-2 border-ink bg-card px-3 font-display text-[11px] uppercase tracking-[0.1em] shadow-ink-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 sm:inline-flex"
          >
            {accountName ?? 'My account'}
          </Link>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open menu"
                className="flex h-11 w-11 items-center justify-center border-[3px] border-ink bg-card shadow-ink-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 md:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden />
              </button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[86vw] max-w-sm border-l-[3px] border-ink bg-background/95 p-0 backdrop-blur-xl"
            >
              <SheetHeader className="border-b-[3px] border-ink p-4 text-left">
                <SheetTitle className="font-display text-xl">Menu</SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col p-4" aria-label="Mobile">
                <Link
                  to="/account"
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center border-b-2 border-ink/15 font-display text-sm uppercase tracking-[0.1em]"
                >
                  {accountName ?? 'My account'}
                </Link>
                {NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setOpen(false)}
                    className="flex min-h-12 items-center border-b-2 border-ink/15 font-display text-sm uppercase tracking-[0.1em] transition-colors hover:bg-secondary/60"
                  >
                    {item.label}
                  </NavLink>
                ))}
                <Link
                  to="/cart"
                  onClick={() => setOpen(false)}
                  className="mt-4 flex min-h-12 items-center justify-between border-[3px] border-ink bg-accent px-3 font-display text-sm uppercase tracking-[0.1em] text-accent-foreground shadow-ink-sm"
                >
                  Cart
                  <span className="flex h-6 min-w-6 items-center justify-center border-2 border-ink bg-ink px-1 text-[11px] text-paper">
                    {count}
                  </span>
                </Link>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
