"use client";

import { useId, useState } from "react";
import { FiMinus, FiPlus } from "react-icons/fi";
import GameDownloadBadges from "./GameDownloadBadges";
import ProgressiveGameImage from "./ProgressiveGameImage";
import { imageUrl } from "./gameDetailMedia";

const stores = { xbox: "Xbox", sony: "PlayStation", steam: "Steam", other: "سایر" };
const normalize = text => String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const standard = e => e.is_base_edition || /^standard( edition)?$/i.test(e.edition_type);
const provider = e => e.provider || "other";

function contentRows(editions, dlc) {
  const base = editions.find(standard)?.name?.replace(/[™®©]/g, "").replace(/\s*[-:–]?\s*standard edition$/i, "").trim();
  function short(text) {
    const title = text.replace(/[™®©]/g, "").trim();
    if (!base || !title.toLowerCase().startsWith(base.toLowerCase())) return title;
    return title.slice(base.length).replace(/^[\s:–-]+/, "") || title;
  }
  const details = new Map();
  for (const item of dlc || []) {
    for (const title of [item.title_en, item.title]) {
      if (title) details.set(normalize(short(title)), item);
    }
  }
  const rows = new Map();
  for (const edition of editions) {
    for (const item of edition.included || []) {
      const title = short(item);
      const id = normalize(title);
      if (!id || id === normalize(base)) continue;
      if (!rows.has(id)) rows.set(id, { id, title, detail: details.get(id), members: new Set() });
      rows.get(id).members.add(edition);
    }
  }
  return [...rows.values()];
}

function ContentRow({ row, group }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const item = row.detail;
  const title = item?.title_fa || row.title;
  const src = imageUrl(item?.image || item?.source_image_url);
  const description = item?.short_description || item?.description;
  const links = item?.download_links;
  return <li className="py-2">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}
      className="flex min-h-10 w-full items-center gap-2 rounded-lg px-1 text-right hover:bg-slate-50">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-slate-300 bg-white text-slate-700">
        {open ? <FiMinus aria-hidden="true" /> : <FiPlus aria-hidden="true" />}
      </span>
      <span className="min-w-0 flex-1 break-words"><bdi>{title}</bdi></span>
      <span className="shrink-0 text-xs leading-6"><Availability group={group} row={row} /></span>
    </button>
    <div id={id} hidden={!open}>
      {open && <div className="mt-2 space-y-2 rounded-[10px] border border-slate-200 bg-slate-50 p-2 text-sm leading-6">
        {title !== row.title && <bdi className="block text-xs text-slate-600">{row.title}</bdi>}
        {src && <div className="relative h-36 overflow-hidden rounded-lg"><ProgressiveGameImage fill src={src} alt={title} loading="lazy" retryable className="[&_img]:object-contain" /></div>}
        {description && <p dir="auto" className="whitespace-pre-line break-words">{description.replace(/<[^>]*>/g, " ")}</p>}
        {group.products.map(p => <div key={p._id} className="flex items-center justify-between gap-2 text-xs">
          <bdi>{storeName(p)}</bdi>
          {row.members.has(p) ? <span className="text-emerald-800">✓ دارد</span> : <span>نامشخص</span>}
        </div>)}
        {links?.length > 0 && <GameDownloadBadges links={links} light collapsible dlc />}
      </div>}
    </div>
  </li>;
}

const storeName = e => stores[provider(e)] || provider(e);

function groupEditions(items) {
  const groups = new Map();
  for (const e of items) {
    const title = standard(e) ? "Standard" : e.edition_type || e.name;
    const id = normalize(title.replace(/\s+edition$/i, "")) || e._id;
    if (!groups.has(id)) groups.set(id, { id, title, products: [] });
    groups.get(id).products.push(e);
  }
  return [...groups.values()].map(group => ({
    ...group, cover: group.products.find(e => e.cover)?.cover,
  }));
}

function Availability({ group, row }) {
  const matches = group.products.filter(e => row.members.has(e));
  if (!matches.length) return <span className="rounded-lg bg-slate-100 px-2 text-slate-600">نامشخص</span>;
  return <span className="inline-block rounded-lg bg-emerald-50 px-2 font-semibold text-emerald-800">
    {matches.length === group.products.length ? "✓ دارد" : matches.map(e =>
      <span className="block" key={e._id}>✓ دارد · <bdi>{storeName(e)}{group.products.filter(x => provider(x) === provider(e)).length > 1 && " · " + e.product_id}</bdi></span>)}
  </span>;
}

export default function GameEditions({ editions, dlc }) {
  const [filter, setFilter] = useState("all");
  if (!editions?.length) return null;
  const providers = [...new Set(editions.map(provider))];
  const active = providers.includes(filter) ? filter : "all";
  const products = editions.filter(e => active === "all" || provider(e) === active)
    .sort((a,b) => Number(standard(b)) - Number(standard(a)) || provider(a).localeCompare(provider(b)));
  const groups = groupEditions(products);
  const rows = contentRows(groups.flatMap(g => g.products), dlc);
  const fields = [
    ["پلتفرم", e => e.platforms?.join(" · ")],
    ["تاریخ انتشار", e => e.release_date && new Date(e.release_date).toLocaleDateString("fa-IR")],
    ["شناسه محصول", e => e.product_id],
    ["توضیحات", e => e.description]
  ];
  return <section dir="rtl" className="my-8 min-w-0 text-slate-900" aria-label="نسخه‌های بازی">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">{groups.length > 1 ? "مقایسه نسخه‌های بازی" : "نسخه بازی"}</h2>
      {providers.length > 1 && <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
        {["all", ...providers].map(id => <button key={id} type="button" aria-pressed={active === id}
          onClick={() => setFilter(id)}
          className={"rounded-lg px-3 py-2 text-xs font-semibold transition-colors " + (active === id ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:bg-white/60")}>
          {id === "all" ? "همه فروشگاه‌ها" : stores[id] || id}
        </button>)}
      </div>}
    </div>
    <div className={"grid items-start gap-4 " + (groups.length === 1 ? "max-w-lg" : groups.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
      {groups.map(g => {
        const gold = /gold|ultimate|premium/i.test(g.title);
        const artwork = g.products.find(p => p.cover && p.provider !== "steam")?.cover || g.cover;
        return <article key={g.id} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
          <div className="relative isolate flex min-h-40 items-center gap-4 overflow-hidden bg-slate-950 p-5 text-white sm:min-h-48">
            {artwork && <img alt="" src={artwork} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-50" />}
            <div className={"absolute inset-0 bg-gradient-to-l from-slate-950 via-slate-950/85 " + (gold ? "to-amber-900/50" : "to-slate-800/50")} />
            <div className="relative min-w-0 flex-1">
              <h3 dir="auto" className={"break-words text-right text-xl font-bold leading-tight sm:text-2xl " + (gold ? "text-amber-200" : "text-white")}>{g.title}</h3>
              <p dir="ltr" className="mt-2 text-right text-xs text-slate-200">{[...new Set(g.products.map(storeName))].join("  ·  ")}</p>
            </div>
            {artwork && <div className="relative h-32 w-24 shrink-0 overflow-hidden rounded-lg bg-black/40 shadow-xl ring-1 ring-white/20 sm:h-40 sm:w-28">
              <ProgressiveGameImage fill src={artwork} alt={g.title} loading="lazy" className={artwork.includes("steamstatic") ? "[&_img]:object-contain" : ""} />
            </div>}
          </div>
          <div className="px-4 py-3">
            {g.products.map(p => <div key={p._id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
              {p.store_url?.startsWith("https://") ? <a href={p.store_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 hover:underline"><bdi>{storeName(p)}</bdi> ↗</a> : <bdi>{storeName(p)}</bdi>}
              <span className="text-xs text-slate-600">{p.included?.length ? new Set(p.included).size.toLocaleString("fa-IR") + " محتوای همراه" : "محتوای همراه نامشخص"}</span>
            </div>)}
            <details className="group mt-2 min-w-0">
              <summary aria-label={"جزئیات نسخه " + g.title} className="mx-auto grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full text-slate-700 [&::-webkit-details-marker]:hidden">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-slate-300 bg-white text-slate-700">
                  <FiPlus aria-hidden="true" className="group-open:hidden" />
                  <FiMinus aria-hidden="true" className="hidden group-open:block" />
                </span>
              </summary>
              <div className="mb-3">
                <h4 className="mb-1 text-sm font-bold">محتوای نسخه</h4>
                <ul className="divide-y divide-slate-100 text-xs leading-6 sm:text-sm">
                  {g.products.every(p => p.edition_type || standard(p)) && <li className="flex items-center justify-between gap-2 py-2">
                    بازی اصلی
                    <span className="rounded-lg bg-emerald-50 px-2 font-semibold text-emerald-800">✓ دارد</span>
                  </li>}
                  {rows.map(row => <ContentRow key={row.id} row={row} group={g} />)}
                </ul>
                {!rows.length && <p className="py-2 text-xs text-slate-500">
                  فهرست محتوای همراه ثبت نشده است.
                </p>}
              </div>
              {g.products.map(p => <div key={p._id} className="mb-2 space-y-2 rounded-xl bg-slate-50 p-3 text-xs leading-6">
                <strong>{storeName(p)}</strong>
                {fields.map(([label,render]) => render(p) && <div key={label} className="break-words">
                  <span className="me-2 text-slate-500">{label}</span><bdi>{render(p)}</bdi>
                </div>)}

              </div>)}
            </details>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
