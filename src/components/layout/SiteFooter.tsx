import { Link } from 'react-router-dom';

export function SiteFooter() {
  return (
    <footer className="print-hide relative mt-16 overflow-hidden border-t-[3px] border-ink bg-ink text-paper">
      <div aria-hidden className="pointer-events-none absolute inset-0 halftone opacity-[0.08]" />
      <div className="relative mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 md:grid-cols-3 md:px-6">
        <div>
          <p className="font-display text-2xl">BANDURU</p>
          <p className="mt-2 max-w-prose text-sm text-pretty text-paper/70">
            Convention tickets, comic books and fandom gear, all from one colorful corner of the internet.
          </p>
        </div>
        <div>
          <p className="font-comic text-sm uppercase tracking-[0.2em] text-accent">Find your con</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link to="/" className="link-ink pb-0.5">
                All conventions
              </Link>
            </li>
            <li>
              <Link to="/shop" className="link-ink pb-0.5">
                The shop
              </Link>
            </li>
            <li>
              <Link to="/cart" className="link-ink pb-0.5">
                Your cart
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="font-comic text-sm uppercase tracking-[0.2em] text-accent">The fine print</p>
          <p className="mt-3 max-w-prose text-sm text-pretty text-paper/70">
            Online checkout is unavailable until secure payment processing is configured. The
            organizer console requires a server-verified password.
          </p>
        </div>
      </div>
      <div className="relative border-t border-paper/20 px-4 py-4 text-center text-xs text-paper/60">
        © 2026 Banduru.
      </div>
    </footer>
  );
}
