"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FiShoppingCart, FiChevronLeft, FiChevronRight, FiPause, FiPlay } from "react-icons/fi";
import Container from "../shared/Container";
import css from "./Slider.module.css";

const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");
const fallback = { seconds: 0, slides: [{
  title: "پلی‌استیشن ۵ اسلیم", label: "نسل پنجم، در ابعادی کوچک‌تر", image: "/assets/products/gaming/ps5-slim.png",
  link: "/products", button: "مشاهده محصولات", color: "#f5c5df", fit: "contain",
}] };

export default function Banner1() {
  const [config, setConfig] = useState(null);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const touch = useRef(null);
  const { slides, seconds } = config || fallback;
  const count = slides.length;
  const slide = slides[index];

  useEffect(() => {
    const controller = new AbortController();
    setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    fetch(api + "/slider", { signal: controller.signal })
      .then(response => response.json())
      .then(data => setConfig(Array.isArray(data?.slides) ? data : fallback))
      .catch(() => { if (!controller.signal.aborted) setConfig(fallback); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!seconds || count < 2 || paused || hover || focus) return;
    const timer = setTimeout(() => {
      setDirection(1);
      setIndex((index + 1) % count);
    }, seconds * 1000);
    return () => clearTimeout(timer);
  }, [count, seconds, index, paused, hover, focus]);

  if (!config) return <Container><div className={css.loading} /></Container>;
  if (!slide) return null;
  const move = step => {
    if (!step || count < 2) return;
    setDirection(Math.sign(step));
    setIndex(current => (current + step + count) % count);
  };

  return (
    <Container>
      <section dir="rtl" className={css.hero} style={{ "--tone": slide.color }}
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
        <div className={css.track} style={{ "--direction": direction }}>
          {slides.map((item, i) => (
            <article key={i} className={css.panel} data-current={i === index} aria-hidden={i !== index}>
              <div className={css.copy} data-pink={item.color === "#f5c5df"}>
                <h2 dir="auto">{item.title}</h2>
                {item.label && <strong>{item.label}</strong>}
                {item.description && <p>{item.description}</p>}
                <Link tabIndex={i === index ? 0 : -1} className={css.cta} href={item.link}>
                  {item.button}<FiShoppingCart size={19} />
                </Link>
              </div>
              <img alt="" draggable={false} loading={i < 2 ? "eager" : "lazy"}
                className={css.art} data-fit={item.fit}
                src={item.image.startsWith("/api/") ? api + item.image.slice(4) : item.image} />
            </article>
          ))}
        </div>
        {count > 1 && <>
          <button className={css.prev} aria-label="اسلاید قبلی" onClick={() => move(-1)}><FiChevronRight /></button>
          <button className={css.next} aria-label="اسلاید بعدی" onClick={() => move(1)}><FiChevronLeft /></button>
          <div className={css.dots}>
            {slides.map((item, i) => (
              <button key={i} aria-label={item.title} aria-current={index === i} onClick={() => move(i - index)} />
            ))}
          </div>
          {seconds > 0 && <button className={css.pause} aria-label={paused ? "پخش" : "توقف"} onClick={() => setPaused(!paused)}>
            {paused ? <FiPlay /> : <FiPause />}
          </button>}
        </>}
      </section>
    </Container>
  );
}
