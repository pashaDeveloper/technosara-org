"use client";

import { displayImage } from "@/libs/displayImage";
import HorizontalScroll from "../shared/HorizontalScroll";
import Link from "next/link";
import Image from "next/image";
import { imageUrl } from "./details/gameDetailMedia";

export default function PlatformBadges({ platforms = [], value = "", onChange, hrefFor, className = "mb-5", showAll = true, loading = false, separate = false }) {
  const Badge = hrefFor ? Link : "button";
  const railClass = separate ? "h-16 items-center gap-2 px-1 md:h-[72px]" : "h-16 items-center gap-3 px-4 md:h-[72px] md:justify-between md:px-6";
  if (!loading && !platforms.length) return null;
  const options = showAll ? [{ id: "", title: "همه پلتفرم‌ها" }, ...platforms] : platforms;
  return (
    <div dir="rtl" className={`min-w-0 max-w-full ${separate ? "" : loading ? "border border-transparent" : "rounded-2xl border border-[#d5bed2] bg-white"} ${className}`}>
      {loading ? (
        <div aria-hidden="true" className={`flex overflow-hidden motion-safe:animate-pulse ${railClass}`}>
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className="flex shrink-0 items-center gap-2 px-[7px]">
              <div className="h-11 w-11 rounded-lg bg-gray-200" />
              <div className="h-4 w-10 rounded bg-gray-200 md:w-20" />
            </div>
          ))}
        </div>
      ) : <HorizontalScroll label="انتخاب پلتفرم" showScrollbar={separate} scrollbarClassName="md:hidden" className={`${railClass} focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7a316f]`}>
        {options.map((platform) => (
          <Badge key={platform.id}
            {...(hrefFor ? { href: hrefFor(platform.id) } : {
              type: "button", "aria-pressed": String(value).split(",").includes(platform.id), onClick: () => onChange(platform.id),
            })}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap py-1 text-base font-bold transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 md:text-lg ${separate
              ? "h-14 w-32 justify-center rounded-2xl border border-pink-200 bg-pink-50 px-2 text-pink-800 hover:bg-pink-100 focus-visible:outline-pink-700 aria-pressed:border-pink-600 aria-pressed:bg-pink-600 aria-pressed:text-white aria-pressed:hover:bg-pink-700 md:w-52"
              : "px-[7px] text-[#7a316f] hover:text-[#5a2969] focus-visible:outline-[#7a316f]"}`}>
            <PlatformImage platform={platform} />
            <bdi className="md:hidden">{platform.short_name?.trim() || platform.title}</bdi>
            <bdi className="hidden md:inline">{platform.title}</bdi>
          </Badge>
        ))}
      </HorizontalScroll>}
    </div>
  );
}

export function PlatformImage({ platform }) {
  const src = imageUrl(platform.image);
  if (src) return <Image src={displayImage(src, 96)} width={44} height={44} alt="" unoptimized className="h-11 w-11 object-contain" />;
  return null;
}
