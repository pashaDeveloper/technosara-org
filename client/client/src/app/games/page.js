"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useGetGamesQuery, useGetGameFiltersQuery } from "@/services/genre/genreApi";
import Main from "@/components/shared/layouts/Main";
import Container from "@/components/shared/Container";
import GameCard from "@/components/shared/GameCard";
import GameFilters from "@/components/games/GameFilters";
import PlatformBadges from "@/components/games/PlatformBadges";
import { gameCapabilityOptions } from "@/components/games/gameCapabilityOptions";

export default function Games() {
  const router = useRouter();
  const params = useSearchParams();
  const filters = Object.fromEntries(["genre", "theme", "platform", "search"]
    .map((key) => [key, params.get(key) || ""]).filter(([, value]) => value));
  const capabilities = gameCapabilityOptions.map(([key]) => key).filter(key => params.get(key) === "true");
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const limit = 24;
  const games = useGetGamesQuery({ ...filters, ...(capabilities.length && { capability: capabilities.join(",") }), page, limit });
  const total = games.currentData?.total || 0;
  const pageCount = Math.ceil(total / limit);
  const options = useGetGameFiltersQuery();

  const searchInput = useRef(null);
  useEffect(() => {
    searchInput.current.value = filters.search || "";
  }, [filters.search]);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (key, value) => {
    const next = new URLSearchParams(params.toString());
    next.delete("developer");
    next.delete("age");
    if (key !== "page") next.delete("page");
    if (value && ["genre", "theme", "platform"].includes(key)) {
      const selected = new Set(next.get(key)?.split(","));
      if (selected.has(value)) selected.delete(value);
      else selected.add(value);
      value = [...selected].join(",");
    }
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/games${next.size ? `?${next}` : ""}`, { scroll: key === "page" });
  };
  const reset = () => {
    clearTimeout(timer.current);
    router.replace(filters.search ? "/games?search=" + encodeURIComponent(filters.search) : "/games", { scroll: false });
  };

  return (
    <Main>
      <Container className="pt-3 pb-28 md:pb-8">
        <h1 className="sr-only">بازی‌ها</h1>
        <section dir="rtl" className="grid grid-cols-12 gap-6 pb-12 md:gap-8">
          <GameFilters options={options.data?.data} filter={filters} capabilities={capabilities} onChange={change} reset={reset} isLoading={options.isLoading} isError={options.isError} refetch={options.refetch} resultCount={total} resultsLoading={games.isFetching} />
          <div aria-busy={games.isFetching} className="col-span-12 min-w-0 md:col-span-8 lg:col-span-9">
            <form role="search" className="mb-4" onSubmit={event => {
              event.preventDefault();
              clearTimeout(timer.current);
              change("search", event.currentTarget.elements.namedItem("search").value.trim());
            }}>
              <input type="search" name="search" aria-label="جست‌وجوی بازی‌ها"
                ref={searchInput} defaultValue={filters.search || ""}
                placeholder="نام بازی یا کلمه کلیدی را بنویسید…"
                className="!rounded w-full text-center"
                onChange={event => {
                  const value = event.target.value.trim();
                  clearTimeout(timer.current);
                  timer.current = setTimeout(() => change("search", value), 350);
                }} />
            </form>
            <PlatformBadges platforms={options.data?.data?.platforms} value={filters.platform || ""}
              onChange={value => change("platform", value)} separate showAll={false} />
            {games.isFetching ? (
              <div aria-hidden="true" className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-3 motion-reduce:[&>*]:animate-none">
                {Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-square animate-pulse rounded-lg bg-gray-100" />)}
              </div>
            ) : games.isError ? (
              <div role="alert" className="rounded-xl border p-8 text-center text-sm">
                <p>دریافت بازی‌ها انجام نشد.</p>
                <button type="button" onClick={games.refetch} className="mt-4 text-pink-600">تلاش دوباره</button>
              </div>
            ) : !games.currentData?.data?.length ? (
              <p role="status" className="rounded-xl border p-8 text-center text-sm">بازی‌ای پیدا نشد.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-3">
                {games.currentData.data.map((game, index) => <GameCard priority={index < 4} key={game._id} game={game} />)}
              </div>
            )}
            {!games.isFetching && pageCount > 1 && (
              <nav aria-label="صفحه‌های بازی‌ها" className="mt-6 flex items-center justify-center gap-2 md:gap-3">
                {Array.from({ length: Math.min(5, pageCount) }, (_, index) =>
                  Math.max(1, Math.min(page - 2, pageCount - 4)) + index
                ).map(number => (
                  <button key={number} type="button" aria-current={page === number ? "page" : undefined}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-pink-200 bg-pink-50 text-sm font-bold text-pink-700 transition-colors hover:bg-pink-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-600 aria-[current=page]:border-pink-600 aria-[current=page]:bg-pink-600 aria-[current=page]:text-white"
                    onClick={() => change("page", number)}>{number.toLocaleString("fa-IR")}</button>
                ))}
              </nav>
            )}
          </div>
        </section>
      </Container>
    </Main>
  );
}
