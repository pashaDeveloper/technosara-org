"use client";

import HorizontalScroll from "../shared/HorizontalScroll";
import Image from "next/image";
import { imageUrl } from "./details/gameDetailMedia";

export default function PlatformBadges({ platforms = [], value = "", onChange, className = "mb-5", showAll = true }) {
  if (!platforms.length) return null;
  const options = showAll ? [{ id: "", title: "همه پلتفرم‌ها" }, ...platforms] : platforms;
  return (
    <div dir="rtl" className={`min-w-0 max-w-full rounded-[28px] border border-[#d5bed2] bg-[#f2eaf1] ${className}`}>
      <HorizontalScroll label="انتخاب پلتفرم" showScrollbar={false} className="h-16 items-center gap-3 px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7a316f] md:h-[72px] md:justify-between md:px-6">
        {options.map((platform) => (
          <button key={platform.id} type="button" aria-pressed={value === platform.id} onClick={() => onChange(platform.id)} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-[7px] py-1 text-base font-bold text-[#7a316f] transition-colors duration-300 hover:text-[#5a2969] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7a316f] md:text-lg">
            <PlatformImage platform={platform} />
            {platform.title}
          </button>
        ))}
      </HorizontalScroll>
    </div>
  );
}

function PlatformImage({ platform }) {
  const src = imageUrl(platform.image);
  if (src) return <Image src={src} width={32} height={32} alt="" unoptimized className="h-8 w-8 object-contain" />;
  return null;
}
