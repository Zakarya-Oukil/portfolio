import React, { useCallback, useEffect, useState } from 'react';

/** Minimal pathname router: no dependency, works on static hosts with an SPA rewrite. */
export function usePath(): string {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  return path;
}

/** A design may hold a page change for a moment, to close its curtain first. */
let curtain: (() => Promise<void>) | null = null, waiting = false;
export const setCurtain = (close: typeof curtain) => { curtain = close; };

export function navigate(to: string) {
  if (to === window.location.pathname + window.location.hash) {
    // Asked for the section the address already names: go there again.
    document.getElementById(to.split('#')[1] || '')?.scrollIntoView();
    return;
  }
  if (new URL(to, window.location.href).pathname === window.location.pathname || !curtain) { go(to); return; }
  if (waiting) return;
  waiting = true;
  curtain().finally(() => { waiting = false; go(to); });
}

function go(to: string) {
  const [page, hash] = to.split('#'), moved = !!page && page !== window.location.pathname;
  window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  // A new page starts at its top at once; within a page the browser glides to the section.
  if (moved || !hash) window.scrollTo({ top: 0, behavior: moved ? 'instant' : 'auto' });
  if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: moved ? 'instant' : 'auto' }));
}

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> { to: string }

/** Real anchor (opens in new tab, copy link, SEO) that navigates client-side on plain clicks. */
export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const handle = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }, [to, onClick]);
  return <a href={to} onClick={handle} {...rest}>{children}</a>;
}
