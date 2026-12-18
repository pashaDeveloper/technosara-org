"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useState, useTransition } from "react";

const Navigation = createContext(null);

export function CardProgress() {
  const { setLoaders } = useContext(Navigation);
  useEffect(() => {
    setLoaders(count => count + 1);
    return () => setLoaders(count => count - 1);
  }, [setLoaders]);
  return null;
}

function ProgressBar({ loading }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (loading) {
      setProgress(value => value && value < 100 ? value : 10);
      const timer = setInterval(() => {
        setProgress(value => Math.min(95, value + Math.ceil((95 - value) * 0.13)));
      }, 220);
      return () => clearInterval(timer);
    }
    // Allow the route and its data request to hand off without restarting the bar.
    let hide;
    const finish = setTimeout(() => {
      setProgress(value => value ? 100 : 0);
      hide = setTimeout(() => setProgress(0), 280);
    }, 80);
    return () => { clearTimeout(finish); clearTimeout(hide); };
  }, [loading]);

  if (!progress) return null;
  return (
    <div role="progressbar" aria-label="در حال بارگذاری صفحه" className="pointer-events-none fixed inset-x-0 top-0 z-[9999] h-[3px] overflow-hidden bg-pink-100">
      <div className="h-full w-full origin-left bg-pink-600 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-linear"
        style={{ transform: `scaleX(${progress / 100})` }} />
    </div>
  );
}

export function CardNavigation({ children }) {
  const router = useRouter();
  const [selected, setSelected] = useState(null);
  const [loaders, setLoaders] = useState(0);
  const [pending, startTransition] = useTransition();

  function navigate(event, id, href) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (pending && selected === id) return;
    setSelected(id);
    startTransition(() => router.push(href));
  }

  return (
    <Navigation.Provider value={{ navigate, active: pending ? selected : null, setLoaders }}>
      <ProgressBar loading={pending || loaders > 0} />
      {children}
    </Navigation.Provider>
  );
}

export default function CardLink({ href, children, className = "" }) {
  const id = useId();
  const { navigate, active } = useContext(Navigation);
  const busy = active === id;
  return (
    <Link href={href} className={className} aria-busy={busy} onClick={event => navigate(event, id, href)}>
      {children}
      {busy && (
        <span role="status" className="pointer-events-none absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/95 shadow-md">
          <span className="h-5 w-5 rounded-full border-[3px] border-pink-200 border-t-pink-600 motion-safe:animate-spin" />
          <span className="sr-only">در حال بارگذاری</span>
        </span>
      )}
    </Link>
  );
}
