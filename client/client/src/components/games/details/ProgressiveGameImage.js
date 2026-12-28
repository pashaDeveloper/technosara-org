"use client";

import { displayImage } from "@/libs/displayImage";
import { smallImage } from "./gameDetailMedia";
import { useState } from "react";
import { FiRefreshCw } from "react-icons/fi";

export default function ProgressiveGameImage({ src, preview, alt, className = "", loading, skeleton = false, fill = false, priority = false, card = false, retryable = false }) {
  const [retry, setRetry] = useState(null);
  const [fallback, setFallback] = useState(null);
  const target = card && fallback !== src ? displayImage(src) : src;
  const url = retry && retry.src === src ? src + (src.includes("?") ? "&" : "?") + "retry=" + retry.time : target;
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [failedPreview, setFailedPreview] = useState(null);
  const [failedSrc, setFailedSrc] = useState(null);
  const thumb = card && !preview?.startsWith("data:") ? "" : preview && preview !== src ? preview : smallImage(src);
  const loaded = loadedSrc === src;
  const failed = failedSrc === src;
  const showPreview = thumb && thumb !== src && failedPreview !== thumb;
  const missing = failed && !showPreview;

  return (
    <span className={`edge-progressive-image relative block overflow-hidden ${fill ? "h-full w-full" : ""} ${className}`} data-loaded={loaded}>
      {skeleton && !loaded && !failed && <span aria-hidden="true" className="edge-loading-block absolute inset-0" />}
      {!loaded && showPreview && (
        <img className={`edge-image-preview absolute inset-0 h-full w-full object-cover ${failed ? "" : "scale-110 blur-md"}`} src={thumb} alt="" loading={loading}
          aria-hidden="true" onError={() => setFailedPreview(thumb)} />
      )}
      {retryable && failed && <button type="button" aria-label={`بارگذاری دوباره ${alt}`} title="بارگذاری دوباره"
        className="absolute inset-0 z-10 grid place-items-center bg-slate-900/70 text-white"
        onClick={() => { setFailedSrc(null); setRetry({ src, time: Date.now() }); }}>
        <FiRefreshCw aria-hidden="true" size={18} />
      </button>}
      {missing && !retryable && <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-gray-200 text-gray-500">◇</span>}
      <img key={url} className={`edge-image-full motion-safe:transition-opacity ${fill ? "absolute inset-0 h-full w-full object-cover" : ""} ${loaded ? "opacity-100" : "opacity-0"}`} src={url} alt={alt} loading={loading}
        fetchpriority={priority ? "high" : "auto"} decoding="async" onLoad={() => setLoadedSrc(src)} onError={() => target !== src ? setFallback(src) : setFailedSrc(src)} />
    </span>
  );
}
