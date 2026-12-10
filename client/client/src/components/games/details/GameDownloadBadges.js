const badge = "rounded-full px-2.5 py-1 text-xs";
const kinds = { base: "بازی پایه", latest: "آخرین بسته", dlc: "بستهٔ الحاقی" };

export default function GameDownloadBadges({ links }) {
  if (!links?.length) return null;
  return <ul className="mt-2 grid gap-2" aria-label="لینک‌های دانلود">
    {links.map(({ platform_id, platform, url, bytes, region, kind, filename, version, partNumber, gameCode }, index) => (
      <li key={(platform_id || platform) + url + index} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line-2)] p-2">
        <bdi className={badge + " bg-slate-100 dark:bg-slate-800"}>{platform}</bdi>
        {bytes > 0 && <bdi className={badge + " bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"}>
          {new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(bytes / 1e9)} GB
        </bdi>}
        {[region, kinds[kind], version, gameCode, partNumber != null && `قسمت ${partNumber}`].filter(Boolean).map((label, position) => (
          <bdi key={position} className={badge + " bg-slate-100 dark:bg-slate-800"}>{label}</bdi>
        ))}
        <a href={url} target="_blank" rel="noreferrer" title={filename}
          className={badge + " max-w-full truncate bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"}>دانلود ↗</a>
      </li>
    ))}
  </ul>;
}
