"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { decode } from "blurhash";
import previews from "./sliderPreviews.json";
import css from "./HomeImage.module.css";

const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");

export default function HomeImage({ image, alt = "", banner = false, priority = false,
  onPreview, onSettled, reveal = true }) {
  const preview = previews[image];
  const canvas = useRef(null);
  const [blurred, setBlurred] = useState(false);
  const [status, setStatus] = useState("loading");
  const [canReveal, setCanReveal] = useState(!preview);

  useEffect(() => {
    if (!preview) return;
    const { hash, alpha, width, height } = preview;
    const context = canvas.current?.getContext("2d");
    if (!context) {
      setCanReveal(true);
      return;
    }
    const pixels = decode(hash, width, height);
    if (alpha) {
      const mask = decode(alpha, width, height);
      for (let i = 0; i < pixels.length; i += 4) pixels[i + 3] = mask[i];
    }
    context.putImageData(new ImageData(pixels, width, height), 0, 0);
    setBlurred(true);
    onPreview?.(true);
    // Keep the preview visible briefly even on a warm cache.
    const timer = setTimeout(() => setCanReveal(true), 220);
    return () => clearTimeout(timer);
  }, [preview, onPreview]);

  // A stalled CDN request must not keep the entire services row hidden.
  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(() => setStatus("error"), 12000);
    return () => clearTimeout(timer);
  }, [status]);

  const settled = status !== "loading" && canReveal;
  useEffect(() => {
    if (settled) onSettled(image);
  }, [settled, image, onSettled]);

  const full = status === "loaded" && canReveal && reveal;
  return (
    <span className={banner ? css.banner : css.art}
      data-stage={full ? "full" : blurred ? "blurhash" : "skeleton"}>
      {preview && <canvas ref={canvas} aria-hidden="true" width={preview.width} height={preview.height} />}
      {banner && status === "error" && reveal && <span className={css.label}>{alt}</span>}
      <Image src={image.startsWith("/api/") ? api + image.slice(4) : image}
        alt={alt} draggable={false} unoptimized priority={priority} loading="eager"
        width={banner ? 1629 : preview?.width || 1} height={banner ? 543 : preview?.height || 1}
        onLoad={() => setStatus("loaded")} onError={() => setStatus("error")} />
    </span>
  );
}
