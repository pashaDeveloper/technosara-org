"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TbDeviceGamepad2, TbRobot, TbShoppingBag, TbTool } from "react-icons/tb";
import Container from "../shared/Container";

const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");
const fallback = [
  { title: "نصب بازی", Icon: TbDeviceGamepad2 },
  { title: "اکشن فیگور", Icon: TbRobot },
  { title: "محصولات", Icon: TbShoppingBag, link: "/products" },
  { title: "تعمیرات", Icon: TbTool },
];

export default function HomeServices() {
  const [items, setItems] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(api + "/home-services", { signal: controller.signal, cache: "no-store" })
      .then(response => response.json())
      .then(data => setItems(Array.isArray(data?.items) ? data.items : fallback))
      .catch(() => { if (!controller.signal.aborted) setItems(fallback); });
    return () => controller.abort();
  }, []);

  if (!items?.length) return null;
  return (
    <Container dir="rtl" aria-label="خدمات فروشگاه">
      <ul className={"grid grid-cols-2 gap-2 md:gap-3 " + (items.length === 5 ? "md:grid-cols-3 lg:grid-cols-5" : "md:grid-cols-4")}>
        {items.map(({ title, image, link, Icon, banner }, i) => {
          const Tag = link ? Link : "div";
          const src = image?.startsWith("/api/") ? api + image.slice(4) : image;
          if (banner) return (
            <li key={i} className={i === 0 && items.length === 5 ? "col-span-2 md:col-span-1" : ""}>
              <Tag {...(link ? { href: link } : {})}
                className="block focus-visible:outline-2 [-webkit-tap-highlight-color:transparent]">
                <img alt={title} src={src} width={1629} height={543} className="block h-auto w-full rounded-[4px]" />
              </Tag>
            </li>
          );
          return (
            <li key={i}>
              <Tag {...(link ? { href: link } : {})}
                className="flex h-full items-center justify-center gap-2 rounded-2xl border border-[var(--line)] bg-white px-2 py-3 text-sm font-bold text-[var(--ink)] focus-visible:outline-2 [-webkit-tap-highlight-color:transparent] md:gap-4 md:py-5 md:text-base">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[var(--bg-1)] text-[var(--accent)] md:h-16 md:w-16">
                  {Icon ? <Icon aria-hidden="true" size={32} /> :
                    <img alt="" className="h-full w-full object-contain p-1" src={src} />}
                </span>
                <span className="break-words min-w-0">{title}</span>
              </Tag>
            </li>
          );
        })}
      </ul>
    </Container>
  );
}
