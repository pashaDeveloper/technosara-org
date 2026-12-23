import React, { useLayoutEffect, useRef } from "react";
import { FiChevronLeft, FiChevronRight, FiShoppingCart } from "react-icons/fi";
import css from "../../../../client/client/src/components/home/Slider.module.css";
import "./SlidePreview.css";

export default function SlidePreview({ slides, item, imageUrl }) {
  const frame = useRef(null);
  const stage = useRef(null);
  const visible = slides.filter(slide => slide.active || slide === item);

  useLayoutEffect(() => {
    const box = frame.current;
    const hero = stage.current;
    const resize = () => {
      const scale = Math.min(1, box.clientWidth / hero.offsetWidth);
      hero.style.transform = `scale(${scale})`;
      box.style.height = Math.ceil(hero.offsetHeight * scale) + "px";
    };
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    observer.observe(hero);
    resize();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frame} className="relative overflow-hidden" aria-label="پیش‌نمایش اسلاید">
      <div ref={stage} className={css.hero} data-slide-preview="" aria-hidden="true"
        style={{ "--tone": item.color, "--direction": 1 }}>
        <div className={css.track}>
          {/* All visible slides contribute to the storefront's grid height. */}
          {visible.map((slide, i) => (
            <article key={i} className={css.panel} data-current={slide === item}>
              <div className={css.copy} data-pink={slide.color === "#f5c5df"}>
                <h2 dir="auto">{slide.title}</h2>
                {slide.label && <strong>{slide.label}</strong>}
                {slide.description && <p>{slide.description}</p>}
                <span className={css.cta}>{slide.button}
                  {slide.link.startsWith("/games") ? <FiChevronLeft size={19} /> : <FiShoppingCart size={19} />}
                </span>
              </div>
              <div className={css.art} data-fit={slide.fit} data-zoomed={slide.zoom > 1} style={{ "--zoom": slide.zoom ?? 1 }}>
                {slide === item && imageUrl && <img alt="" src={imageUrl} />}
              </div>
            </article>
          ))}
        </div>
        {visible.length > 1 && <>
          <div className={css.prev}><FiChevronRight /></div>
          <div className={css.next}><FiChevronLeft /></div>
          <div className={css.dots}>
            {visible.map((slide, i) => <button type="button" disabled key={i} aria-current={slide === item} />)}
          </div>
        </>}
      </div>
    </div>
  );
}
