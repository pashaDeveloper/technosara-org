import { useEffect, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";
import { asArray, formatNumber, gameImage, imageUrl } from "./gameDetailMedia";
import GameSlideshow from "./GameSlideshow";
import ProgressiveGameImage from "./ProgressiveGameImage";

const sampleNews = [
  "رویداد آخر هفته با چالش‌های تازه در راه است",
  "جزئیات فصل بعد به‌زودی منتشر می‌شود",
  "بستهٔ محتوایی تازه در دست ساخت است",
  "نقشهٔ تازه‌ای برای بخش چندنفره معرفی شد",
  "چالش‌های روزانه با پاداش‌های تازه بازمی‌گردند",
  "حالت تمرینی در به‌روزرسانی بعدی گسترش می‌یابد",
  "مرحلهٔ آزمایشی فصل جدید به‌زودی آغاز می‌شود",
  "فهرست مأموریت‌های هفتگی به‌روز شد",
  "مسابقات دوستانهٔ آخر هفته در راه‌اند",
  "تصاویر تازه‌ای از محیط‌های بازی منتشر شد",
  "جوایز رویداد بعدی به‌زودی معرفی می‌شوند",
  "مسیرهای تازه‌ای به بخش مسابقه اضافه می‌شوند",
];

function uploadedVideoUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !/\.(mp4|webm|ogg|ogv)$/i.test(url.pathname)) return null;
    const stored = url.hostname === 'res.cloudinary.com'
      ? /^\/[^/]+\/video\/upload\//.test(url.pathname)
      : /\.arvanstorage\.(ir|com)$/.test(url.hostname)
        || /\/game\/[^/]+\/[^/]+-[\w-]{12}\.mp4$/i.test(url.pathname);
    return stored ? url.href : null;
  } catch {
    return null;
  }
}

export default function GameGallery({ game }) {
  const videos = [...new Set([game.trailer, game.gameplay, ...asArray(game.trailers), ...asArray(game.gameplay_videos), ...asArray(game.videos)]
    .map(item => uploadedVideoUrl(typeof item === 'string' ? item : item?.url || item?.secure_url)).filter(Boolean))];
  const thumbnails = new Map(asArray(game.video_source_keys)
    .map(source => [uploadedVideoUrl(source?.url), imageUrl(source?.thumbnail)])
    .filter(([url, thumbnail]) => url && thumbnail));
  const videoPosters = new Set(videos.map(url => thumbnails.get(url)).filter(Boolean));
  const images = asArray(game.screenshots).map(shot => gameImage(shot))
    .filter(({ src, preview }) => src && !videoPosters.has(src) && !videoPosters.has(preview));
  const shots = [
    ...videos.map((videoUrl, index) => ({ videoUrl, src: thumbnails.get(videoUrl) || images[index]?.src })),
    ...images,
  ];
  const [selected, setSelected] = useState(0);
  const [opened, setOpened] = useState(false);
  const dialog = useRef(null);
  const trigger = useRef(null);
  const index = Math.min(selected, shots.length - 1);
  const alt = (position) => shots[position]?.videoUrl ? 'پخش ویدیوی بازی' : `تصویر ${formatNumber.format(position + 1)} از ${game.title}`;

  useEffect(() => {
    if (opened && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [opened]);

  if (!shots.length) {
    return (
      <div aria-hidden="true" className="edge-slideshow">
        {[0, 1, 2].map((index) => <div key={index} className="edge-slide edge-loading-block" />)}
      </div>
    );
  }

  const open = (position, event) => {
    trigger.current = event.currentTarget;
    setSelected(position);
    setOpened(true);
  };
  const move = (offset) => setSelected((index + offset + shots.length) % shots.length);

  return (
    <>
      <section className="edge-panel edge-gallery-panel" aria-label="تصاویر بازی">
        <GameSlideshow shots={shots} alt={alt} onOpen={open} paused={opened} />
        <div className="edge-news-ticker" aria-label="خبرهای نمونه">
          <div className="edge-news-track">
            {[false, true].map((duplicate) => (
              <div className="edge-news-items" dir="rtl" key={String(duplicate)} aria-hidden={duplicate || undefined}>
                <strong>خبرهای نمونه</strong>
                {sampleNews.map((headline) => <span key={headline}>{headline}</span>)}
              </div>
            ))}
          </div>
        </div>
      </section>
      <dialog ref={dialog} className="game-gallery-dialog" aria-label="تصاویر بازی"
        onClose={() => { setOpened(false); trigger.current?.focus(); }}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current.close(); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") move(1);
          if (event.key === "ArrowRight") move(-1);
        }}>
        {opened && <div>
          {shots[index].videoUrl ? <video key={shots[index].videoUrl} className="edge-dialog-image" src={shots[index].videoUrl} poster={shots[index].src} controls autoPlay playsInline />
          : <ProgressiveGameImage className="edge-dialog-image" {...shots[index]} alt={alt(index)} />}
          <button type="button" className="game-gallery-close" aria-label="بستن تصویر" onClick={() => dialog.current.close()}><FiX /></button>
          {shots.length > 1 && <>
            <button type="button" className="game-gallery-next" aria-label="تصویر بعدی" onClick={() => move(1)}><FiChevronLeft /></button>
            <button type="button" className="game-gallery-prev" aria-label="تصویر قبلی" onClick={() => move(-1)}><FiChevronRight /></button>
          </>}
        </div>}
      </dialog>
    </>
  );
}
