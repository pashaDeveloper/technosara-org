"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { HiOutlineChevronLeft } from "react-icons/hi";
import { FiChevronDown } from "react-icons/fi";
import Main from "@/components/shared/layouts/Main";
import GameCard from "@/components/shared/GameCard";
import HorizontalScroll from "@/components/shared/HorizontalScroll";
import GameHero, { GameHeading } from "@/components/games/details/GameHero";
import GameGallery from "@/components/games/details/GameGallery";
import GameDescription from "@/components/games/details/GameDescription";
import GameRatings from "@/components/games/details/GameRatings";
import GameComments from "@/components/games/details/GameComments";
import GameInfoSheet, { DesktopGameInfo } from "@/components/games/details/GameInfoSheet";
import ProgressiveGameImage from "@/components/games/details/ProgressiveGameImage";
import { imageUrl } from "@/components/games/details/gameDetailMedia";
import { useGetGameQuery } from "@/services/genre/genreApi";
import { gameUrl } from "@/libs/gameUrl";
import "./game-detail.css";

const characterRoles = { protagonist: 'قهرمان', antagonist: 'شخصیت مقابل', supporting: 'شخصیت فرعی', character: 'شخصیت بازی' };

function storyImagePreview(src) {
  const upload = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;
  return upload.test(src) ? src.replace(upload, '$&c_limit,w_64,q_auto:low,e_blur:220/') : undefined;
}

function missionImageUrl(value) {
  if (typeof value !== 'string') return '';
  if (/^https:\/\/static\.wikia\.nocookie\.net\/(?:ghostoftsushima|reddead|witcher)\/images\//.test(value)) {
    return (process.env.NEXT_PUBLIC_BASE_URL || '/api').replace(/\/$/, '') +
      '/games/missions/source/image?url=' + encodeURIComponent(value);
  }
  return /^https:\/\/www\.powerpyx\.com\/wp-content\/uploads\//.test(value) ||
    /^https:\/\/gta\.wiki\/images\//.test(value) ||
    /^https:\/\/outlawdb\.com\/i\/1920\/img\/rdr2\/mission\/[a-z0-9-]+\/1\.webp$/.test(value) ||
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(value) ? value : '';
}

function SimilarGames({ games }) {
  const rail = useRef(null);
  if (!games?.length) return null;

  const advance = () => {
    const element = rail.current;
    element.scrollBy({
      left: -element.clientWidth * 0.85,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  return (
    <section dir="rtl" aria-labelledby="similar-games-title" className="my-6 min-w-0">
      <h2 id="similar-games-title" className="mb-3 text-base font-semibold">بازی‌های مشابه</h2>
      <div className="relative min-w-0">
        <HorizontalScroll railRef={rail} label="بازی‌های مشابه" className="games-scroll w-full min-w-0 snap-x snap-mandatory gap-3 pb-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500">
          {games.map(game => <GameCard key={game.id} game={{ ...game, title: game.name_fa || game.title, image: imageUrl(game.image) }} compact />)}
        </HorizontalScroll>
        {games.length > 1 && <button type="button" onClick={advance} aria-label="بازی‌های مشابه بعدی"
          className="absolute left-0 top-[88px] z-10 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[var(--line-2)] bg-[var(--bg)] text-[var(--accent)] shadow-sm hover:bg-[var(--accent-dim)] md:top-28">
          <HiOutlineChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>}
      </div>
    </section>
  );
}

function MobileGameInfo({ game }) {
  const dialogRef = useRef(null);
  const animationRef = useRef(null);
  const swipeStart = useRef(null);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 600px)");
    const closeOnDesktop = () => {
      if (!mobile.matches && dialogRef.current?.open) dialogRef.current.close();
    };
    mobile.addEventListener("change", closeOnDesktop);
    return () => {
      mobile.removeEventListener("change", closeOnDesktop);
      animationRef.current?.cancel();
    };
  }, []);

  const open = () => {
    const dialog = dialogRef.current;
    dialog.showModal();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    animationRef.current = dialog.animate(
      [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }],
      { duration: 300, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)" },
    );
  };

  const close = () => {
    const dialog = dialogRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }
    const position = window.getComputedStyle(dialog).transform;
    animationRef.current?.cancel();
    const animation = dialog.animate(
      [{ transform: position }, { transform: "translateY(100%)" }],
      { duration: 240, easing: "ease-in", fill: "forwards" },
    );
    animationRef.current = animation;
    animation.onfinish = () => dialog.close();
  };

  return (
    <div className="edge-mobile-game-info">
      <button type="button" className="edge-mobile-info-trigger" aria-haspopup="dialog"
        onClick={open}>اطلاعات بازی</button>
      <dialog ref={dialogRef} dir="rtl" aria-label="اطلاعات بازی"
        className="edge-mobile-info-dialog fixed inset-x-0 bottom-0 top-auto m-0 h-[91dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-3xl border-0 bg-[var(--game-pink-surface)] p-0 text-neutral-900 shadow-2xl backdrop:bg-neutral-950/45"
        onCancel={(event) => { event.preventDefault(); close(); }}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        onClose={() => { animationRef.current?.cancel(); animationRef.current = null; }}>
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex h-8 shrink-0 touch-pan-x items-center justify-center"
            onTouchStart={(event) => { swipeStart.current = event.touches[0]?.clientY ?? null; }}
            onTouchEnd={(event) => {
              const end = event.changedTouches[0]?.clientY;
              if (swipeStart.current !== null && end - swipeStart.current > 65) close();
              swipeStart.current = null;
            }}
            onTouchCancel={() => { swipeStart.current = null; }}>
            <button type="button" aria-label="بستن اطلاعات بازی" onClick={close}
              className="grid h-full w-16 place-items-center">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-pink-300" />
            </button>
          </div>
          <GameInfoSheet game={game} />
        </div>
      </dialog>
    </div>
  );
}

function GameDetailSkeleton({ loading }) {
  return (
    <main className="game-detail" aria-busy={loading} aria-label="جزئیات بازی" dir="rtl">
      <div className="edge-game-body" aria-hidden="true">
        <div className="edge-hero-art edge-loading-block" />
        <div className="edge-heading edge-heading-with-poster">
          <div className="edge-heading-copy">
            <div className="edge-breadcrumb edge-loading-block h-7 w-36" />
            <div className="edge-heading-info grid w-full max-w-sm gap-3 py-3">
              <div className="edge-loading-block h-10 w-full rounded-lg" />
              <div className="edge-loading-block h-5 w-2/3 rounded" />
            </div>
          </div>
          <div className="edge-detail-poster edge-loading-block" />
        </div>
        <div className="edge-slideshow">
          {[0, 1, 2].map((index) => <div key={index} className="edge-slide edge-loading-block" />)}
        </div>
        <div className="grid gap-3 py-6">
          <div className="edge-loading-block h-8 w-1/3 rounded" />
          <div className="edge-loading-block h-4 w-full rounded" />
          <div className="edge-loading-block h-4 w-3/4 rounded" />
        </div>
      </div>
    </main>
  );
}

export default function GameDetail() {
  const { id: routeId, slug: routeSlug } = useParams();
  const router = useRouter();
  const legacyId = useSearchParams().get("game_id");
  const id = routeId || legacyId;
  const { currentData, isFetching, error, refetch } = useGetGameQuery(id, { skip: !id, refetchOnMountOrArgChange: true });
  const game = currentData?.data;
  const missing = !id || error?.status === 404;

  useEffect(() => {
    if (!game || !routeSlug || !Number.isSafeInteger(game.id) || game.id <= 0 ||
      !routeSlug.endsWith(`-${game.id}`)) return;
    const target = gameUrl(game);
    if (window.location.pathname !== target) {
      router.replace(target + window.location.search + window.location.hash, { scroll: false });
    }
  }, [game, routeSlug, router]);

  return (
    <Main>
      {game ? (
        <main key={id} className="game-detail" dir="rtl">
          <GameHero game={game}>
            <div className="edge-detail-layout">
              <section className="edge-main">
                <GameHeading game={game} />
              </section>
              <GameGallery game={game} />
              <section className="edge-main edge-game-introduction">
                <GameDescription game={game}>
                  <SimilarGames games={game.similar_games} />
                  {game.missions?.length > 0 && <section className="mt-4 mb-2" aria-label="مراحل داستانی">
                    <h2 className="mb-3 text-base font-normal">مراحل داستانی</h2>
                    <ol className="space-y-2">
                      {game.missions.map(mission => <li key={mission.sourcePage || mission.order} className="edge-mission-card flex items-start gap-3 rounded-[10px] border bg-red-50 px-4 py-2.5">
                        {missionImageUrl(mission.imageUrl) &&
                          <ProgressiveGameImage src={missionImageUrl(mission.imageUrl)} preview={storyImagePreview(mission.imageUrl)}
                            alt={`تصویر مرحلهٔ ${mission.title || mission.order || "داستانی"} از بازی ${game.title}`} loading="lazy" skeleton className="edge-story-image h-14 w-20 shrink-0 rounded-lg" />}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-[var(--ink-3)]">{[mission.chapter, mission.order].filter(value => value != null && value !== "").join(" · ")}</p>
                          {mission.description ? (
                            <details className="group">
                              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-normal [&::-webkit-details-marker]:hidden">
                                <bdi>{mission.title}</bdi>
                                <FiChevronDown aria-hidden="true" className="shrink-0 group-open:rotate-180 motion-safe:transition-transform" />
                              </summary>
                              <p dir="auto" className="mt-1 whitespace-pre-line break-words text-sm leading-6">{mission.description}</p>
                            </details>
                          ) : <h3 className="font-normal"><bdi>{mission.title}</bdi></h3>}
                        </div>
                      </li>)}
                    </ol>
                  </section>}
                  {game.protagonists?.length > 0 && <section className="mt-2 mb-4" aria-label="شخصیت‌های بازی">
                    <h2 className="mb-3 text-base font-semibold">شخصیت‌های بازی</h2>
                    <ul className="space-y-2">
                      {game.protagonists.map(character => <li key={character.id} className="flex min-h-[73px] items-center gap-3 rounded-[10px] border border-blue-300 bg-blue-50 px-4 py-2.5">
                        {character.imageUrl && <ProgressiveGameImage src={character.imageUrl} preview={storyImagePreview(character.imageUrl)}
                          alt={`تصویر ${character.name || "یکی از شخصیت‌ها"} در بازی ${game.title}`} loading="lazy" skeleton className="edge-story-image h-12 w-12 shrink-0 rounded-lg" />}
                        <div>
                          <bdi>{character.name}</bdi>
                          <p className="text-xs text-[var(--ink-3)]">{characterRoles[character.role || 'protagonist']}</p>
                          {(character.description_fa || character.description) && <p dir="auto" className="mt-1 break-words text-sm leading-6">{character.description_fa || character.description}</p>}
                        </div>
                      </li>)}
                    </ul>
                  </section>}
                  <div className="edge-game-feedback">
                    <GameRatings rating={game.rating} />
                    <GameComments reviews={game.reviews} />
                  </div>
                </GameDescription>
              </section>
              <DesktopGameInfo game={game} />
            </div>
          </GameHero>
          <MobileGameInfo game={game} />
        </main>
      ) : missing || isFetching ? <GameDetailSkeleton loading={isFetching} /> : (
        <main className="mx-auto max-w-3xl px-4 py-24 text-center">
          <p role="alert">دریافت جزئیات بازی انجام نشد.</p>
          <div className="mt-4 flex justify-center gap-4 text-pink-700">
            <Link href="/games">بازگشت به بازی‌ها</Link>
            <button type="button" onClick={refetch}>تلاش دوباره</button>
          </div>
        </main>
      )}
    </Main>
  );
}
