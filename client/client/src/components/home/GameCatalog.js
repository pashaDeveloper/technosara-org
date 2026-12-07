"use client";

import Link from "next/link";
import { useGetGamesQuery, useGetGameFiltersQuery } from "@/services/genre/genreApi";
import { useRef, useState } from "react";
import PlatformBadges from "../games/PlatformBadges";
import GameCard from "../shared/GameCard";
import HorizontalScroll from "../shared/HorizontalScroll";
import { HiOutlineChevronLeft } from "react-icons/hi";

export default function GameCatalog() {
  const [platform, setPlatform] = useState("");
  const { currentData, isFetching, isError, refetch } = useGetGamesQuery({ limit: 12, ...(platform ? { platform } : {}) });
  const options = useGetGameFiltersQuery();
  const games = currentData?.data || [];
  const rail = useRef(null);

  const advance = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const element = rail.current;
    if (!element) return;
    const remaining = element.scrollWidth - element.clientWidth - Math.abs(element.scrollLeft);
    if (remaining <= 2) return;
    event.preventDefault();
    element.scrollBy({
      left: -Math.min(remaining, element.clientWidth * 0.85),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <section dir="rtl" aria-label="بازی‌ها" aria-busy={isFetching || options.isLoading} className="mt-3 flex min-w-0 max-w-full flex-col gap-5">
      <PlatformBadges platforms={options.data?.data?.platforms} value={platform}
        onChange={id => setPlatform(current => current === id ? "" : id)} className="max-md:rounded-none max-md:border-x-0" showAll={false} loading={options.isLoading} />
      {isFetching ? (
        <div aria-hidden="true" className="flex gap-3 overflow-hidden px-4 pb-3 motion-safe:animate-pulse md:-mx-5">
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className="flex w-44 shrink-0 flex-col gap-2 md:w-56">
              <div className="relative aspect-square rounded-lg bg-[var(--bg-3)]">
                <div className="absolute bottom-2 left-2 h-5 w-20 rounded bg-[var(--ring)]" />
              </div>
              <div className="h-5 w-3/4 self-end rounded bg-[var(--bg-3)]" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div role="status" className="rounded-xl border p-8 text-center text-sm text-gray-500">
          <p>دریافت بازی‌ها انجام نشد.</p>
          <button type="button" onClick={refetch} className="mt-3 text-sky-600">تلاش دوباره</button>
        </div>
      ) : !games.length ? <p role="status" className="rounded-xl border p-8 text-center text-sm">بازی‌ای پیدا نشد.</p> : (
        <div className="relative min-w-0 md:-mx-5">
          <HorizontalScroll railRef={rail} label="فهرست بازی‌ها؛ برای دیدن موارد بیشتر افقی پیمایش کنید" className="games-scroll flex w-full min-w-0 snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500">
            {games.map((game) => <GameCard key={game._id} game={game} compact />)}
          </HorizontalScroll>
          <Link href={platform ? `/games?platform=${encodeURIComponent(platform)}` : "/games"} onClick={advance}
            aria-label="بازی‌های بعدی یا نمایش همه در انتهای ردیف"
            className="absolute left-0 top-[88px] z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border bg-white text-gray-600 shadow-sm transition-colors hover:bg-pink-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 md:top-28 md:-translate-x-1/2">
            <HiOutlineChevronLeft aria-hidden="true" className="h-5 w-5" />
          </Link>
        </div>
      )}
    </section>
  );
}
