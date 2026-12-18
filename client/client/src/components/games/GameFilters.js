"use client";

import { useEffect, useRef, useState } from "react";
import Rows from "@/components/shared/skeletonLoading/Rows";
import { HiOutlineAdjustments, HiOutlineX } from "react-icons/hi";

import { gameCapabilityOptions } from "./gameCapabilityOptions";

const optionClass = "flex min-h-11 cursor-pointer items-center gap-x-3 text-sm text-gray-700 hover:text-gray-950";
const controlClass = "!h-6 !w-6 shrink-0 !rounded-full !border-2 !border-gray-400 !text-pink-600 accent-pink-600 checked:!border-pink-600 checked:!bg-pink-600 focus:!ring-pink-400";

function CapabilityFilters({ capabilities, onChange }) {
  return <fieldset className="flex flex-col gap-y-1">
    <legend className="sr-only">ویژگی‌ها</legend>
    {gameCapabilityOptions.map(([id, title]) => (
      <label key={id} className={optionClass}>
        <input type="checkbox" checked={capabilities.includes(id)} onChange={(event) => onChange(id, event.target.checked ? "true" : "")} className={controlClass} />
        {title}
      </label>
    ))}
  </fieldset>;
}

export default function GameFilters({ options, filter, capabilities, onChange, reset, isLoading, isError, refetch, resultCount = 0, resultsLoading = false }) {
  const [active, setActive] = useState(null);
  const dialog = useRef(null);
  const [tab, setTab] = useState("genre");
  const query = { isLoading, isError, refetch };
  const groups = [
    { key: "genre", title: "ژانر", options: options?.genres, query },
    { key: "theme", title: "پوسته", options: options?.themes, query },
    { key: "capabilities", title: "ویژگی‌ها" },
  ];
  const mobileGroups = [
    groups[0],
    { key: "platform", title: "پلتفرم", options: options?.platforms },
    ...groups.slice(1),
  ];


  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const close = () => { if (desktop.matches) setActive(null); };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  useEffect(() => {
    if (!active) return;
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, [active]);

  const choose = (group, value) => onChange(group.key, value);
  const selectedGroup = mobileGroups.find((group) => group.key === tab);
  const visibleOptions = selectedGroup.options || [];
  return (
    <aside className="col-span-12 min-w-0 h-0 md:h-auto md:col-span-4 lg:col-span-3" dir="rtl" aria-label="فیلتر بازی‌ها">
      <section className="hidden flex-col gap-y-4 md:sticky md:top-4 md:flex">
        <div className="flex items-center justify-between rounded border px-4 py-2">
          <h2 className="text-lg">فیلترها</h2>
          <button type="button" aria-label="پاک کردن فیلترها" onClick={() => { reset() }} className="rounded-secondary border p-1">
            <HiOutlineX className="h-5 w-5" />
          </button>
        </div>
        {groups.map((group) => (
          <section key={group.key} className="flex max-h-96 flex-col gap-y-4 overflow-y-auto rounded-xl border px-4 py-2 scrollbar-hide">
            <h2 className="text-lg">{group.key === "capabilities" ? group.title : `انتخاب ${group.title}`}</h2>
            {group.key === "capabilities" ? <CapabilityFilters capabilities={capabilities} onChange={onChange} /> : group.query.isLoading ? <Rows count={2} /> : group.query.isError ? (
              <button type="button" onClick={group.query.refetch} className="py-3 text-sm text-pink-600">تلاش دوباره</button>
            ) : !group.options?.length ? <Rows count={2} /> : (
              <fieldset className="flex flex-col gap-y-1">
                <legend className="sr-only">{group.title}</legend>
                {[{ id: "", title: "همه" }, ...(group.options || [])].map((item) => (
                  <label key={item.id} className={optionClass}>
                    <input type="checkbox" name={`desktop-filter-${group.key}`} value={item.id} checked={(filter[group.key] || "").split(",").includes(item.id)} onChange={() => choose(group, item.id)} className={controlClass} />
                    {item.title}
                  </label>
                ))}
              </fieldset>
            )}
          </section>
        ))}
      </section>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden">
        <button type="button" aria-haspopup="dialog" aria-expanded={Boolean(active)} onClick={() => setActive("all")} className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-pink-700">
          <HiOutlineAdjustments className="h-5 w-5" /> فیلتر
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="game-filter-title" onClose={() => setActive(null)} onClick={(event) => { if (event.target === event.currentTarget) setActive(null); }} className="filter-sheet fixed inset-x-0 bottom-0 top-auto m-0 h-[85dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-3xl border-0 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-2xl flex-col" dir="rtl">
          <div aria-hidden="true" className="mx-auto mb-2 mt-3 h-1 w-10 shrink-0 rounded-full bg-gray-200" />
          <header className="flex shrink-0 items-center justify-between border-b px-5 pb-4 pt-2">
            <h2 id="game-filter-title" className="text-lg font-bold">فیلتر بازی‌ها</h2>
            <button type="button" aria-label="پاک کردن فیلترها" title="پاک کردن فیلترها" onClick={reset} className="mr-auto ml-2 rounded-full p-2 text-gray-500 hover:bg-gray-100"><HiOutlineX className="h-5 w-5" /></button>
            <button type="button" aria-label="بستن فیلترها" onClick={() => setActive(null)} className="rounded-full bg-gray-100 p-2 hover:bg-gray-200"><HiOutlineX className="h-5 w-5" /></button>
          </header>
          <div role="tablist" aria-label="انواع فیلتر" className="relative isolate mx-3 mt-3 grid shrink-0 grid-cols-4 rounded-xl border-2 border-pink-50 bg-pink-50 ring-1 ring-pink-100">
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-1/4 rounded-lg bg-pink-600 shadow-md shadow-pink-600/20 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out"
              style={{ transform: `translateX(${-100 * mobileGroups.indexOf(selectedGroup)}%)` }} />
            {mobileGroups.map((group) => (
              <button key={group.key} id={`tab-${group.key}`} type="button" role="tab" aria-selected={tab === group.key} aria-controls={`panel-${group.key}`} tabIndex={tab === group.key ? 0 : -1}
                onClick={() => setTab(group.key)} onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const index = mobileGroups.findIndex((item) => item.key === tab);
                  const next = event.key === "Home" ? 0 : event.key === "End" ? mobileGroups.length - 1 : (index + (event.key === "ArrowLeft" ? 1 : -1) + mobileGroups.length) % mobileGroups.length;
                  setTab(mobileGroups[next].key);
                  document.getElementById(`tab-${mobileGroups[next].key}`)?.focus();
                }} className="relative flex min-w-0 items-center justify-center rounded-lg px-1 py-1 text-sm font-bold text-pink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-800 aria-selected:text-white motion-safe:transition-colors motion-safe:duration-150">
                {group.title}
              </button>
            ))}
          </div>
          <div key={tab} id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0} className="filter-panel min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
            {tab === "capabilities" ? <CapabilityFilters capabilities={capabilities} onChange={onChange} /> : isLoading ? <Rows count={2} /> : isError ? (
              <div role="status" className="py-6 text-center text-sm"><p>دریافت فیلترها انجام نشد.</p><button type="button" onClick={refetch} className="mt-3 text-pink-600">تلاش دوباره</button></div>
            ) : <>
              <fieldset className="flex flex-col gap-y-1">
                <legend className="sr-only">{selectedGroup.title}</legend>
                {[{ id: "", title: "همه" }, ...visibleOptions].map((item) => {
                  const checked = (filter[tab] || "").split(",").includes(item.id);
                  return <label key={item.id} className={optionClass}>
                    <input type="checkbox" name={`mobile-filter-${tab}`} value={item.id} checked={checked}
                      onChange={() => choose(selectedGroup, item.id)} className={controlClass} />
                    {tab === "platform" ? <bdi>{item.short_name?.trim() || item.title}</bdi> : item.title}
                  </label>;
                })}
              </fieldset>
              {!visibleOptions.length && <div className="mt-4"><Rows count={2} /></div>}
            </>}
          </div>
          <footer className="shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={() => setActive(null)} className="w-full rounded-xl bg-pink-600 py-3 text-sm font-medium text-white transition-colors hover:bg-pink-700">{resultsLoading ? "در حال دریافت بازی‌ها…" : `نمایش ${resultCount.toLocaleString("fa-IR")} بازی`}</button>
          </footer>
        </div>
      </dialog>
      <style jsx>{`
        @media (prefers-reduced-motion: no-preference) {
          .filter-sheet[open] { animation: slide-up 240ms ease-out; }
          .filter-panel { animation: reveal-options 180ms ease-out; }
        }
        @keyframes reveal-options { from { opacity: 0; transform: translateY(6px); } }
        @keyframes slide-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
      `}</style>
    </aside>
  );
}
