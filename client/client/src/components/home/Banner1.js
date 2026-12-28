"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Spinner from "../shared/Spinner";
import Link from "next/link";
import { FiArrowRight, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import Container from "../shared/Container";
import css from "./Slider.module.css";
import gameSlides from "./gameSlides.json";
import HomeImage from "./HomeImage";

const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");
const fallback = { seconds: 5, slides: [gameSlides[0], {
  title: "پلی‌استیشن ۵ اسلیم", label: "نسل پنجم، در ابعادی کوچک‌تر", image: "/assets/products/gaming/ps5-slim.png",
  link: "/products", button: "مشاهده محصولات", color: "#f5c5df", fit: "contain",
}, gameSlides[1], {
  title: "ایکس‌باکس سری ایکس", label: "بازی روی صفحه بزرگ", image: "/assets/products/gaming/xbox-series-x.png",
  link: "/games", button: "مرور بازی‌ها", color: "#f5c5df", fit: "contain",
}, gameSlides[2]] };

function SlideImage({ image, active, priority, onReady }) {
  const [started, setStarted] = useState(active);
  useEffect(() => {
    if (active) setStarted(true);
  }, [active]);
  if (!active && !started) return null;
  return <HomeImage image={image} priority={priority} onSettled={onReady} />;
}

export default function Banner1({ initialConfig = null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [config, setConfig] = useState(initialConfig || fallback);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const touch = useRef(null);
  const { slides, seconds } = config;
  const count = slides.length;
  const slide = slides[index];

  useEffect(() => {
    const controller = new AbortController();
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (initialConfig) return;
    const timer = setTimeout(() => controller.abort(), 5000);
    fetch(api + "/slider", { signal: controller.signal, cache: "no-store" })
      .then(response => response.json())
      .then(data => {
        if (controller.signal.aborted || !Array.isArray(data?.slides)) return;
        setIndex(0);
        setReady(false);
        setConfig(data);
      })
      .catch(() => {}) // The local slides remain usable when the API is offline.
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [initialConfig]);

  useEffect(() => {
    if (!ready || !seconds || count < 2 || reducedMotion || hover || focus || pending) return;
    const timer = setTimeout(() => {
      setDirection(1);
      setIndex((index + 1) % count);
    }, seconds * 1000);
    return () => clearTimeout(timer);
  }, [ready, count, seconds, index, reducedMotion, hover, focus, pending]);

  if (!slide) return null;
  const move = step => {
    if (!step || count < 2) return;
    setDirection(Math.sign(step));
    setIndex(current => (current + step + count) % count);
  };

  return (
    <Container>
      <section dir="rtl" className={css.hero} aria-busy={!ready} style={{ "--tone": slide.color }}
        aria-label="پیشنهادهای تکنوسرا" aria-roledescription="اسلایدر"
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        onFocus={event => setFocus(event.target.matches(":focus-visible"))}
        onBlur={() => setFocus(false)}
        onTouchStart={event => { touch.current = event.touches[0]; }}
        onTouchEnd={event => {
          if (!touch.current) return;
          const dx = event.changedTouches[0].clientX - touch.current.clientX;
          const dy = event.changedTouches[0].clientY - touch.current.clientY;
          if (Math.abs(dx) > Math.max(50, Math.abs(dy))) move(dx > 0 ? 1 : -1);
          touch.current = null;
        }}>
        <div className={css.track} data-moving={direction !== 0} style={{ "--direction": direction || 1 }}>
          {slides.map((item, i) => (
            <article key={i} className={css.panel} data-current={i === index} aria-hidden={i !== index}>
              <div className={css.copy} data-pink={item.color === "#f5c5df"}>
                <h2 dir="auto">{item.title}</h2>
                {item.label && <strong>{item.label}</strong>}
                {item.description && <p>{item.description}</p>}
              </div>
              <div className={css.art} data-fit={item.fit} data-zoomed={item.zoom > 1} style={{ "--zoom": item.zoom ?? 1 }}>
                <SlideImage key={item.image} image={item.image} active={i === index} priority={i === 0} onReady={markReady} />
              </div>
            </article>
          ))}
        </div>
        <Link className={css.cta} href={slide.link} aria-busy={pending}
          onClick={event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!pending) startTransition(() => router.push(slide.link));
          }}
          aria-label={[slide.button, slide.title].filter(Boolean).join(" – ")}>
          {pending ? <Spinner aria-hidden="true" /> : <FiArrowRight size={24} aria-hidden="true" />}
        </Link>
        {count > 1 && <>
          <button className={css.prev} aria-label="اسلاید قبلی" onClick={() => move(-1)}><FiChevronRight /></button>
          <button className={css.next} aria-label="اسلاید بعدی" onClick={() => move(1)}><FiChevronLeft /></button>
          <div className={css.dots}>
            {slides.map((item, i) => (
              <button key={i} aria-label={item.title} aria-current={index === i} onClick={() => move(i - index)} />
            ))}
          </div>
        </>}
      </section>
    </Container>
  );
}
