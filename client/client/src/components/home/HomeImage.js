"use client";

import { displayImage } from "@/libs/displayImage";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { decode } from "blurhash";
import previews from "./sliderPreviews.json";
import css from "./HomeImage.module.css";

const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");

export default function HomeImage({ image, alt = "", banner = false, priority = false,
  onSettled }) {
  const preview = previews[image];
  const [original, setOriginal] = useState(false);
  const source = image.startsWith("/api/") ? api + image.slice(4) : image;
  const url = original ? source : displayImage(source, banner ? 720 : 960);
  const canvas = useRef(null);
  const [blurred, setBlurred] = useState(false);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    if (!preview) return;
    const { hash, alpha, width, height } = preview;
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const pixels = decode(hash, width, height);
    if (alpha) {
      const mask = decode(alpha, width, height);
      for (let i = 0; i < pixels.length; i += 4) pixels[i + 3] = mask[i];
    }
    context.putImageData(new ImageData(pixels, width, height), 0, 0);
    setBlurred(true);
  }, [preview]);

  // Keep carousel controls available if an image stalls.
  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(() => setStatus("error"), 12000);
    return () => clearTimeout(timer);
  }, [status]);

  const settled = status !== "loading";
  useEffect(() => {
    if (settled) onSettled?.(image);
  }, [settled, image, onSettled]);

  const full = status === "loaded";
  return (
    <span className={banner ? css.banner : css.art}
      data-stage={full ? "full" : blurred ? "blurhash" : "skeleton"}>
      {preview && <canvas ref={canvas} aria-hidden="true" width={preview.width} height={preview.height} />}
      {banner && status === "error" && <span className={css.label}>{alt}</span>}
      <Image src={url}
        alt={alt} draggable={false} unoptimized priority={priority} loading={banner ? "lazy" : "eager"}
        width={banner ? 1629 : preview?.width || 1} height={banner ? 543 : preview?.height || 1}
        onLoad={() => setStatus("loaded")} onError={() => url !== source ? setOriginal(true) : setStatus("error")} />
    </span>
  );
}
