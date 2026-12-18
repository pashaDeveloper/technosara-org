import { useId, useState } from "react";
import { FiChevronDown, FiCopy, FiDownload } from "react-icons/fi";
import { toast } from "react-hot-toast";
import { PlatformImage } from "../PlatformBadges";
import { imageUrl } from "./gameDetailMedia";

const badge = "rounded-md px-2.5 py-1 text-xs";
const grayBadge = badge + " bg-slate-100 text-slate-800";
const iconButton = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md";
const kinds = { base: "بازی پایه", latest: null, dlc: "بستهٔ الحاقی" };
const sizeFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });

function platformKey(value) {
  const key = String(value || "").toLowerCase().replace(/[\s_()/-]+/g, "");
  if (/^(?:pc)?windows(?:pc)?$/.test(key) || key === "windwospc") return "pc";
  return key.replace(/^playstation(?=\d)/, "ps");
}

function DownloadPlatformTitle({ name, platformId, platforms }) {
  const key = platformKey(name);
  const platform = platforms.find(item => platformId && String(item?.id ?? item?._id) === String(platformId))
    || platforms.find(item => [item?.code, item?.value, item?.slug, item?.title, item?.name, item?.name_fa, item?.name_en, item?.short_name]
      .some(value => platformKey(value) === key));
  const image = imageUrl(platform?.image) || imageUrl(platform?.logo) || imageUrl(platform?.thumbnail);

  return (
    <span className="flex items-center gap-2">
      <PlatformImage platform={{ image }} />
      <bdi>{name}</bdi>
    </span>
  );
}

function DownloadCollapse({ title, totalSize, action, children, className, collapsible, compact = false }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const headingClass = "flex flex-1 items-center gap-2 rounded-lg px-3 py-2.5 text-start text-sm font-normal";
  if (!collapsible) {
    return (
      <div className={className}>
        <div className={headingClass + " min-w-0"}>{title}</div>
        {children}
      </div>
    );
  }

  return (
    <div className={className}>
      <div className={compact ? "flex min-w-0 flex-wrap items-center gap-2 rounded-[9px] bg-white px-3 py-2"
        : action ? "flex flex-wrap items-center gap-1 p-1" : "flex items-center"}>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}
          className={compact ? "flex min-w-0 flex-auto basis-96 items-center gap-2 text-start text-sm font-normal"
            : action ? "flex flex-auto items-center gap-1 rounded-lg px-1 py-1 text-start" : headingClass + " min-w-0"}>
          <FiChevronDown aria-hidden="true" className={`shrink-0 text-rose-700 motion-safe:transition-transform ${open ? "" : "rotate-90"}`} />
          {title}
          {!compact && totalSize}
        </button>
        {compact && totalSize && <div className="max-w-full">{totalSize}</div>}
        {action && <div className="ms-auto max-w-full">{action}</div>}
      </div>
      <div id={panelId} inert={open ? undefined : ""} aria-hidden={!open}
        className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300 motion-safe:ease-in-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

function CopyDownloadLinks({ text, label, accessibleLabel, className, iconOnly = false }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(iconOnly ? "لینک دانلود کپی شد." : "همه لینک‌های دانلود کپی شدند.");
    } catch {
      toast.error("کپی لینک دانلود انجام نشد.");
    }
  }

  return (
    <button type="button" onClick={copy} aria-label={accessibleLabel || label} title={iconOnly ? label : undefined} className={className}>
      <FiCopy size={16} aria-hidden="true" />
      {!iconOnly && label}
    </button>
  );
}

function openDownload(event) {
  const href = event.currentTarget.getAttribute("href")?.trim();
  if (!/^https?:\/\//i.test(href)) {
    event.preventDefault();
    toast.error("لینک دانلود معتبر نیست.");
    return;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    toast.success("درخواست دانلود ارسال شد.");
    return;
  }
  event.preventDefault();
  let tab;
  try {
    tab = window.open("about:blank", "_blank");
    if (!tab) {
      toast.error("مرورگر اجازهٔ باز کردن لینک دانلود را نداد.");
      return;
    }
    tab.opener = null;
    const link = tab.document.createElement("a");
    link.href = href;
    link.rel = "noreferrer";
    tab.document.body.append(link);
    link.click();
    toast.success("درخواست دانلود ارسال شد.");
  } catch {
    tab?.close();
    toast.error("باز کردن لینک دانلود انجام نشد.");
  }
}

function DownloadList({ links, light, grouped = false, singleRegion, sharedVersion, sharedGameCode, dlc = false }) {
  const dark = !light && !grouped;
  const neutral = (grouped ? " bg-rose-100 text-rose-900" : " bg-slate-100 text-slate-800")
    + (dark ? " dark:bg-slate-800 dark:text-slate-100" : "");
  const metadata = grayBadge + (dark ? " dark:bg-slate-800 dark:text-slate-100" : "");
  const download = iconButton + " bg-blue-100 text-blue-800 hover:bg-blue-200"
    + (dark ? " dark:bg-blue-950 dark:text-blue-300" : "");
  const copy = iconButton + " bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
    + (dark ? " dark:bg-emerald-950 dark:text-emerald-300" : "");
  return <ul className={singleRegion ? "grid" : "mt-2 grid gap-2"} aria-label="لینک‌های دانلود">
    {links.map(({ platform_id, platform, url, bytes, region, kind, filename, version, partNumber, gameCode }, index) => (
      <li key={(platform_id || platform) + url + index} className={`flex flex-wrap items-center gap-2 rounded-[10px] border p-2 ${grouped ? "border-red-300 bg-white" : light ? "border-slate-200" : "border-[var(--line-2)]"}`}>
        {!grouped && <bdi className={badge + neutral}>{platform}</bdi>}
        {dlc ? <bdi dir="ltr" className={badge + neutral}>#{partNumber ?? index + 1}</bdi> : (bytes > 0 || partNumber != null) && (
          <span className="inline-flex items-center gap-1">
            {partNumber != null && <bdi dir="ltr" className={badge + neutral} aria-label={`قسمت ${partNumber}`}>#{partNumber}</bdi>}
            {bytes > 0 && <bdi className={metadata}>{sizeFormat.format(bytes / 1e9)} GB</bdi>}
          </span>
        )}
        {(singleRegion || (!grouped && region)) && <bdi className={metadata}>{singleRegion || region}</bdi>}
        {!grouped && kinds[kind] && <bdi className={badge + neutral}>{kinds[kind]}</bdi>}
        {!dlc && version && version !== sharedVersion && <bdi className={metadata}>{version}</bdi>}
        {!dlc && gameCode && gameCode !== sharedGameCode && <bdi className={metadata}>{gameCode}</bdi>}
        <span className="ms-auto inline-flex shrink-0 items-center gap-2">
          <a href={url} target="_blank" rel="noreferrer" onClick={openDownload} title={filename ? `دانلود ${filename}` : "دانلود"}
            aria-label={partNumber != null ? `دانلود قسمت ${partNumber}` : "دانلود"} className={download}>
            <FiDownload size={16} aria-hidden="true" />
          </a>
          <CopyDownloadLinks text={url} label="کپی لینک" iconOnly
            accessibleLabel={partNumber != null ? `کپی لینک قسمت ${partNumber}` : undefined}
            className={copy} />
        </span>
      </li>
    ))}
  </ul>;
}

function downloadSummary(links, accessibleLabel, dlc = false) {
  const dlcBadge = "rounded-md border border-red-300 bg-red-100 px-1.5 py-1 text-[11px] leading-4 text-red-900";
  const sizes = new Map();
  for (const { url, bytes } of links) {
    if (!sizes.has(url) || bytes > 0) sizes.set(url, bytes);
  }
  const knownSizes = [...sizes.values()].filter(bytes => Number.isFinite(bytes) && bytes > 0);
  const total = knownSizes.reduce((sum, bytes) => sum + bytes, 0);

  return {
    action: (
      <CopyDownloadLinks text={[...sizes.keys()].join("\n")} label="کپی همه لینک‌ها"
        accessibleLabel={accessibleLabel}
        className={dlc ? dlcBadge + " inline-flex items-center gap-1 hover:bg-red-200 [&>svg]:h-3 [&>svg]:w-3"
          : "inline-flex max-w-full items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-100 px-2.5 py-1.5 text-xs font-normal text-emerald-800 [&>svg]:shrink-0"} />
    ),
    totalSize: <span className={(dlc ? dlcBadge : grayBadge) + " inline-block"}>
      {total > 0
        ? <>{knownSizes.length === sizes.size ? "حجم کل" : "حجم لینک‌های دارای اندازه"}{" "}<bdi className="whitespace-nowrap">{sizeFormat.format(total / 1e9)} GB</bdi></>
        : "حجم کل مشخص نیست"}
    </span>,
  };
}

function DownloadGroup({ title, region, links, light }) {
  const { version, gameCode } = links[0];
  const sharedVersion = version && links.every(link => link.version === version) ? version : undefined;
  const sharedGameCode = gameCode && links.every(link => link.gameCode === gameCode) ? gameCode : undefined;
  return (
    <DownloadCollapse collapsible={links.length > 1} compact className="min-w-0 rounded-[10px] border border-red-300 bg-white"
      {...(links.length > 1 ? downloadSummary(links, `کپی همه لینک‌های ${title || "دانلود"}، ${region}`) : {})}
      title={
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="flex min-w-0 flex-wrap items-center gap-1">
            <bdi className={grayBadge}>{region}</bdi>
            {title && <span className={badge + " bg-pink-200 font-normal text-pink-950"}>{title}</span>}
          </span>
          {(sharedVersion || sharedGameCode) && (
            <span className="flex min-w-0 flex-wrap items-center gap-1 break-words">
              {sharedVersion && <span className={grayBadge}>نسخه <bdi>{sharedVersion}</bdi></span>}
              {sharedGameCode && <span className={grayBadge}>شناسه بازی <bdi>{sharedGameCode}</bdi></span>}
            </span>
          )}
        </span>
      }>
      <div className="px-3 pb-3">
        <DownloadList links={links} light={light} grouped sharedVersion={sharedVersion} sharedGameCode={sharedGameCode} />
      </div>
    </DownloadCollapse>
  );
}

export default function GameDownloadBadges({ links, platforms = [], light = false, collapsible = false, dlc = false }) {
  if (!links?.length) return null;
  if (!collapsible) return <DownloadList links={links} light={light} />;

  const platformGroups = new Map();
  for (const link of links) {
    const name = link.platform?.trim();
    const platform = platformKey(name) === "pc" ? "PC" : name?.toUpperCase() || "سایر پلتفرم‌ها";
    const region = link.region?.trim().toUpperCase() || "ریجن نامشخص";
    const kind = Object.hasOwn(kinds, link.kind) ? link.kind : "other";
    if (!platformGroups.has(platform)) platformGroups.set(platform, { regions: new Map(), links: [], platformId: link.platform_id });
    const group = platformGroups.get(platform);
    group.links.push(link);
    if (dlc) continue;
    group.platformId ||= link.platform_id;
    const { regions } = group;
    if (!regions.has(region)) regions.set(region, { groups: new Map(), count: 0 });
    const regionGroup = regions.get(region);
    regionGroup.count += 1;
    const { groups } = regionGroup;
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push(link);
  }

  return (
    <section className={`grid min-w-0 gap-2 font-normal text-slate-900 ${dlc ? "px-2.5 pb-2.5" : "mt-6"}`}
      aria-label={dlc ? "دانلود بستهٔ الحاقی" : "دانلود بازی"}>
      {!dlc && <h3 className="text-base font-normal">دانلود بازی</h3>}
      {Array.from(platformGroups, ([platform, { regions, platformId, links: platformLinks }]) => {
        const summary = dlc && downloadSummary(platformLinks, `کپی همه لینک‌های ${platform}`, dlc);
        return (
            <DownloadCollapse key={platform} collapsible {...summary} title={dlc
              ? <span className="sr-only">لینک‌های {platform}</span>
              : <DownloadPlatformTitle name={platform} platformId={platformId} platforms={platforms} />}
              className="rounded-[10px] border border-red-300 bg-red-50 hover:bg-rose-100 motion-safe:transition-colors">
              <div className="grid gap-3 px-3 pb-3">
                {dlc ? <DownloadList links={platformLinks} light={light} grouped dlc /> :
                  Array.from(regions, ([region, { groups, count: regionCount }]) => regionCount === 1 ? (
                  <DownloadList key={region} links={groups.values().next().value} light={light} grouped singleRegion={region} />
                ) : (
                  <div key={region} className="grid min-w-0 gap-2">
                    {["base", "latest", "dlc", "other"].filter(kind => groups.has(kind)).map(kind => (
                      <DownloadGroup key={kind} region={region} links={groups.get(kind)} light={light}
                        title={platform === "PS4" && kind === "latest" ? "آخرین آپدیت" : kinds[kind]} />
                    ))}
                  </div>
                ))}
              </div>
            </DownloadCollapse>
        );
      })}
    </section>
  );
}
