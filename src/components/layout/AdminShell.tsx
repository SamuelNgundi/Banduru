import {
  BarChart3,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  LockKeyhole,
  Menu,
  PackageCheck,
  PlusCircle,
  ShoppingBasket,
  Users,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { AdminGate } from '@/components/admin/AdminGate';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { adminLogout, fetchAdminSession, type OrganizerIdentity } from '@/lib/api';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { to: '/admin', label: 'Events', icon: CalendarDays, end: true },
  { to: '/admin/orders', label: 'Orders', icon: PackageCheck, end: false },
  { to: '/admin/products', label: 'Products', icon: ShoppingBasket, end: false },
  { to: '/admin/users', label: 'Users', icon: Users, end: false, adminOnly: true },
  { to: '/admin/sales', label: 'Sales', icon: BarChart3, end: false },
  { to: '/admin/countdown', label: 'Countdown', icon: CalendarClock, end: false },
  { to: '/admin/events/new', label: 'New event', icon: PlusCircle, end: false },
];

function AdminNavLinks({ onNavigate, isAdmin }: { onNavigate?: () => void; isAdmin: boolean }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Organizer">
      {ADMIN_NAV.map((item) => {
        if ('adminOnly' in item && item.adminOnly && !isAdmin) return null;
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex min-h-12 items-center gap-3 border-[3px] px-3 font-display text-xs uppercase tracking-[0.1em] transition-colors',
                isActive
                  ? 'border-ink bg-accent text-accent-foreground shadow-ink-sm'
                  : 'border-transparent text-muted-foreground hover:border-ink hover:bg-card hover:text-foreground',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {item.label}
          </NavLink>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState<'checking' | 'locked' | 'unlocked'>('checking');
  const [organizer, setOrganizer] = useState<OrganizerIdentity | null>(null);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    fetchAdminSession()
      .then(({ authenticated, user }) => {
        if (active) {
          setOrganizer(user);
          setAccess(authenticated ? 'unlocked' : 'locked');
        }
      })
      .catch(() => {
        if (active) setAccess('locked');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLock() {
    try {
      await adminLogout();
      setOpen(false);
      setOrganizer(null);
      setAccess('locked');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not lock the organizer console.');
    }
  }

  if (access === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <p role="status" className="font-display text-sm uppercase">Checking organizer access…</p>
      </div>
    );
  }

  if (access === 'locked') {
    return (
      <AdminGate onUnlock={(user) => {
        setOrganizer(user);
        setAccess('unlocked');
      }} />
    );
  }

  return (
    <div className="relative flex min-h-screen w-full bg-background">
      <div aria-hidden className="page-atmosphere" />
      <aside className="relative z-10 hidden w-64 shrink-0 flex-col border-r-[3px] border-ink bg-secondary/70 backdrop-blur-xl md:flex">
        <div className="border-b-[3px] border-ink p-4">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 rotate-[-3deg] items-center justify-center border-[3px] border-ink bg-primary font-display text-base text-primary-foreground">
              B
            </span>
            <span className="font-display text-lg leading-none">BANDURU</span>
          </Link>
          <p className="mt-2 font-comic text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Organizer console
          </p>
        </div>
        <div className="flex-1 p-3">
          <AdminNavLinks isAdmin={organizer?.role === 'admin'} />
        </div>
        <div className="border-t-[3px] border-ink p-3">
          <Link
            to="/"
            className="flex min-h-11 items-center gap-2 border-[3px] border-ink bg-card px-3 font-display text-[11px] uppercase tracking-[0.1em] shadow-ink-sm"
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
            View public site
          </Link>
          <button
            type="button"
            onClick={handleLock}
            className="mt-2 flex min-h-11 w-full items-center gap-2 border-[3px] border-ink bg-card px-3 font-display text-[11px] uppercase tracking-[0.1em] shadow-ink-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            <LockKeyhole className="h-4 w-4" aria-hidden />
            Lock console
          </button>
          <p className="mt-3 text-[11px] leading-snug text-muted-foreground">
            Organizer access is tied to your account. Lock the console when you leave the desk.
          </p>
        </div>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center gap-3 border-b-[3px] border-ink bg-background/75 px-4 backdrop-blur-xl md:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open organizer menu"
                className="flex h-11 w-11 shrink-0 items-center justify-center border-[3px] border-ink bg-card shadow-ink-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 md:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden />
              </button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="w-[86vw] max-w-xs border-r-[3px] border-ink bg-background/95 p-0 backdrop-blur-xl"
            >
              <SheetHeader className="border-b-[3px] border-ink p-4 text-left">
                <SheetTitle className="font-display text-lg">Organizer</SheetTitle>
              </SheetHeader>
              <div className="p-3">
                <AdminNavLinks onNavigate={() => setOpen(false)} isAdmin={organizer?.role === 'admin'} />
                <Link
                  to="/"
                  onClick={() => setOpen(false)}
                  className="mt-4 flex min-h-11 items-center gap-2 border-[3px] border-ink bg-card px-3 font-display text-[11px] uppercase tracking-[0.1em] shadow-ink-sm"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden />
                  View public site
                </Link>
                <button
                  type="button"
                  onClick={handleLock}
                  className="mt-2 flex min-h-11 w-full items-center gap-2 border-[3px] border-ink bg-card px-3 font-display text-[11px] uppercase tracking-[0.1em] shadow-ink-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                >
                  <LockKeyhole className="h-4 w-4" aria-hidden />
                  Lock console
                </button>
              </div>
            </SheetContent>
          </Sheet>

          <h1 className="min-w-0 flex-1 truncate font-display text-base uppercase tracking-[0.08em] md:text-lg">
            Organizer console
          </h1>
        </header>

        <main key={location.pathname} className="page-enter min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
