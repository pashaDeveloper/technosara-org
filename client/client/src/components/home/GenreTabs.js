"use client";

import Link from "next/link";
import { useGetGenresQuery } from "@/services/genre/genreApi";
import Container from "../shared/Container";
import GameCatalog from "./GameCatalog";
import HorizontalScroll from "../shared/HorizontalScroll";

export default function GenreTabs() {
  const { data, isLoading, isError, refetch } = useGetGenresQuery();
  const genres = (data?.data || []).slice(0, 10);

  return (
    <Container className="-mt-12">
      <div className="-mx-4 border-y border-[#d5bed2] bg-[#f2eaf1] py-3 transition-colors duration-100 hover:border-[#7a316f] hover:bg-[#eee0ec] focus-within:border-[#7a316f] focus-within:bg-[#eee0ec] md:mx-0 md:rounded-2xl md:border md:p-5">
      <section dir="rtl" aria-label="ژانر بازی‌ها" className="relative border-y border-[#d5bed2] bg-white md:rounded-2xl md:border">
        <HorizontalScroll label="ژانر بازی‌ها" showScrollbar={false} className="flex h-16 items-center gap-3 overflow-x-auto overscroll-x-contain px-4 md:h-[72px] md:justify-between md:px-6">
          {isLoading || (!isError && !genres.length) ? Array.from({ length: 10 }, (_, index) => (
            <div key={index} aria-hidden="true" className="h-4 w-20 shrink-0 animate-pulse rounded bg-gray-200" />
          )) : genres.map((genre) => (
            <Link key={genre._id} href={`/games?genre=${encodeURIComponent(genre._id)}`} title={genre.description}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap px-[7px] py-1 text-base font-bold text-[#7a316f] transition-colors duration-300 hover:text-[#5a2969] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7a316f] md:text-lg">
              {genre.name_fa || genre.name}
            </Link>
          ))}
          {isError && <button type="button" onClick={refetch} className="shrink-0 text-sm text-gray-500">دریافت ژانرها؛ تلاش دوباره</button>}
        </HorizontalScroll>
      </section>
      <GameCatalog />
      </div>
    </Container>
  );
}
