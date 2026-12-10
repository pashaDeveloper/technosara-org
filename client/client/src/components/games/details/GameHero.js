import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FiBriefcase, FiChevronLeft, FiHardDrive, FiSun, FiUsers } from "react-icons/fi";
import StarRating from "@/components/shared/StarRating";
import { asArray, formatNumber, gameImage, imageUrl } from "./gameDetailMedia";
import ProgressiveGameImage from "./ProgressiveGameImage";
import GameDownloadBadges from "./GameDownloadBadges";

function PortraitCovers({ game }) {
  const [selected, setSelected] = useState(0);
  const platforms = new Map(asArray(game.platform_ids).map(platform => [String(platform?._id ?? platform), platform]));
  const platformCovers = asArray(game.platform_covers)
    .filter(cover => cover && cover.show_in_portrait !== false && (!platforms.size || platforms.has(String(cover.platform_id))))
    .map(cover => {
      const platform = platforms.get(String(cover.platform_id));
      const platformName = platform?.name || platform?.name_en || platform?.code;
      const image = gameImage(imageUrl(cover.high_quality) || cover.low_quality, cover.low_quality);
      return { ...image, id: cover.platform_id, thumbnail: imageUrl(cover.low_quality) || image.src,
        alt: `کاور بازی ${game.title}${platformName ? ` برای پلتفرم ${platformName}` : ""}` };
    })
    .filter(cover => cover.src);
  const original = gameImage(imageUrl(game.detail_poster) ? game.detail_poster : game.image, game.image);
  const covers = [
    ...(original.src ? [{ ...original, id: "original", thumbnail: original.src, alt: `کاور اصلی بازی ${game.title}` }] : []),
    ...platformCovers,
  ];
  const index = selected < covers.length ? selected : 0;
  const poster = covers[index];
  if (!poster) return null;
  const score = typeof game.rating === "number" ? game.rating : game.rating?.mean;

  return (
    <div className="edge-detail-poster edge-portrait-covers">
      {Number.isFinite(score) && score > 0 && <div className="mb-1 flex justify-center"><StarRating rating={score * 5} /></div>}
      <div className="edge-portrait-artwork">
        <ProgressiveGameImage className="edge-portrait-main" src={poster.src} preview={poster.preview} alt={poster.alt || game.title} />
        {platformCovers.length > 0 && <div className="edge-portrait-controls" role="group" aria-label="کاور بازی و پلتفرم‌ها">
          {covers.map((cover, position) => (
            <button key={cover.id} type="button" aria-label={cover.alt} aria-pressed={position === index}
              onClick={() => setSelected(position)}>
              <ProgressiveGameImage src={cover.thumbnail} alt="" />
            </button>
          ))}
        </div>}
      </div>
    </div>
  );
}

export function GameHeading({ game }) {
  const metaFrameRef = useRef(null);
  const developers = game.developerNames?.join("، ");
  const date = game.release_date && Number.isFinite(new Date(game.release_date).getTime())
    ? new Date(game.release_date).toLocaleDateString("fa-IR", { dateStyle: "long", timeZone: "UTC" })
    : "";
  const sizes = asArray(game.storage_sizes).map((row) => Number(row?.bytes)).filter((bytes) => Number.isFinite(bytes) && bytes > 0);
  const storage = sizes.length
    ? [...new Set([Math.min(...sizes), Math.max(...sizes)])].map((bytes) => formatNumber.format(bytes / 1e9)).join(" تا ")
    : "";
  const mode = game.modeNames?.[0];
  const hasMeta = Boolean(date || storage || developers || mode);

  useEffect(() => {
    const frame = metaFrameRef.current;
    if (!frame) return;
    const row = frame.firstElementChild;
    const fit = () => {
      if (frame.clientWidth && row.offsetWidth) {
        frame.style.setProperty("--edge-meta-scale", Math.min(1, frame.clientWidth / row.offsetWidth));
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    observer.observe(row);
    return () => observer.disconnect();
  }, [hasMeta]);

  return (
    <div className="edge-heading edge-heading-with-poster">
      <div className="edge-heading-copy">
        <nav className="edge-breadcrumb" aria-label="مسیر صفحه">
          <Link href="/games">بازی‌ها</Link>
          {game.genreNames?.[0] && <><FiChevronLeft /><span>{game.genreNames[0]}</span></>}
          <FiChevronLeft /><span>{game.title}</span>
        </nav>
        <div className="edge-heading-info">
          <h1 dir="auto">{game.title}</h1>
          {hasMeta && <div className="edge-meta-frame" ref={metaFrameRef}><div className="edge-meta">
            {date && <span><FiSun aria-hidden="true" /><span className="sr-only">تاریخ انتشار</span><b>{date}</b></span>}
            {sizes.length > 0 && <span><FiHardDrive aria-hidden="true" /><span className="sr-only">حجم بازی</span><b>{storage} گیگابایت</b></span>}
            {developers && <span><FiBriefcase aria-hidden="true" /><span className="sr-only">شرکت سازنده</span><bdi className="edge-developer-names">{developers}</bdi></span>}
            {mode && <span><FiUsers aria-hidden="true" /><span className="sr-only">حالت بازی</span>{mode}</span>}
          </div></div>}
          <GameDownloadBadges links={game.download_links} />

        </div>
      </div>
      <PortraitCovers key={game._id || game.title} game={game} />
    </div>
  );
}

export default function GameHero({ game, children }) {
  const { src: banner, preview } = gameImage([game.detail_banner, game.detail_gif, ...asArray(game.screenshots)].find(imageUrl));
  const artworkRef = useRef(null);

  useEffect(() => {
    const artwork = artworkRef.current;
    const viewport = artwork?.parentElement;
    if (!viewport) return;
    const motion = window.matchMedia("(max-width: 600px), (prefers-reduced-motion: reduce)");
    let frame;
    const update = () => {
      frame = undefined;
      if (motion.matches) {
        artwork.style.removeProperty("transform");
        return;
      }
      const { top, height } = viewport.getBoundingClientRect();
      const scrolled = Math.max(0, viewport.offsetTop - top);
      const offset = Math.min(scrolled * 0.6, height * 0.12);
      artwork.style.transform = offset ? `translateY(${-offset}px)` : "";
    };
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    return () => {
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
      artwork.style.removeProperty("transform");
    };
  }, [banner]);

  return (
    <div className="edge-game-body">
      <div aria-hidden="true" className={`edge-hero-art ${banner ? "" : "edge-empty-banner"}`}>
        {banner && <div ref={artworkRef} className="edge-hero-image">
          <ProgressiveGameImage src={banner} preview={preview} alt="" />
        </div>}
      </div>
      {children}
    </div>
  );
}

