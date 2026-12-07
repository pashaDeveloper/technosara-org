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
      <section dir="rtl" aria-label="ژانر بازی‌ها" className="relative rounded-[28px] border border-[#76ccb4] bg-[#eafff9]">
        <HorizontalScroll label="ژانر بازی‌ها" showScrollbar={false} className="flex h-16 items-center gap-3 overflow-x-auto overscroll-x-contain px-4 md:h-[72px] md:justify-between md:px-6">
          {isLoading || (!isError && !genres.length) ? Array.from({ length: 10 }, (_, index) => (
            <div key={index} aria-hidden="true" className="h-4 w-20 shrink-0 animate-pulse rounded bg-gray-200" />
          )) : genres.map((genre) => (
            <Link key={genre._id} href={`/games?genre=${encodeURIComponent(genre._id)}`} title={genre.description}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap px-[7px] py-1 text-base font-bold text-[#199270] transition-colors duration-300 hover:text-[#195141] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#199270] md:text-lg">
              {genre.name_fa || genre.name}
            </Link>
          ))}
          {isError && <button type="button" onClick={refetch} className="shrink-0 text-sm text-gray-500">دریافت ژانرها؛ تلاش دوباره</button>}
        </HorizontalScroll>
      </section>
      <GameCatalog />
    </Container>
  );
}
