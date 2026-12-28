"use client";

import Image from "next/image";
import styles from "./PageLoader.module.css";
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

function PageLoader({ loading }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (loading) {
      setVisible(true);
      return;
    }
    // Keep the overlay mounted between navigation and the page's data request.
    const timer = setTimeout(() => {
      setVisible(false);
    }, 100);
    return () => clearTimeout(timer);
  }, [loading]);

  if (!visible && !loading) return null;
  return (
    <div className={styles.overlay} role="status">
      <div className={styles.panel}>
        <Image src="/logo_2.png" width={100} height={100} priority unoptimized alt="تکنوسرا" />
        <div className={styles.dots} aria-hidden="true"><span /><span /><span /><span /></div>
        <span className="sr-only">در حال بارگذاری صفحه</span>
      </div>
      <noscript><style>{`.${styles.overlay} { display: none }`}</style></noscript>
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
      <PageLoader loading={pending || loaders > 0} />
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
