import { useState } from 'react';
import { FiCheck } from 'react-icons/fi';

const kinds = { base: 'بازی پایه', latest: 'آخرین بسته', dlc: 'بستهٔ الحاقی' };
const badge = 'inline-flex rounded-full px-2.5 py-1 text-xs leading-5';

function downloadUrl(value) {
  const url = String(value || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  return url.replace(/^http:\/\/gst\.prod\.dl\.playstation\.net\//i, 'https://gst.prod.dl.playstation.net/');
}

export default function DownloadBadges({ row, saved = false }) {
  const url = downloadUrl(row.url);
  const [copyStatus, setCopyStatus] = useState('');
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus('کپی شد');
    } catch {
      setCopyStatus('لینک را دستی کپی کنید');
    }
  }
  const region = row.region || row.market;
  const bytes = row.bytes || row.size;
  return <>
    {saved && <span title="ثبت شده" className="inline-flex shrink-0 rounded-full bg-emerald-100 p-1 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
      <FiCheck aria-hidden="true" /><span className="sr-only">ثبت شده</span>
    </span>}
    <bdi className={badge + ' bg-slate-200/70 font-medium dark:bg-slate-700'}>{row.platform}</bdi>
    {bytes > 0 && <strong dir="ltr" className={badge + ' bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'}>
      {new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(bytes / 1e9)} GB
    </strong>}
    {region && <bdi className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>{region}</bdi>}
    {kinds[row.kind] && <span className={badge + ' bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300'}>{kinds[row.kind]}</span>}
    {row.version && <bdi className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>{row.version}</bdi>}
    {row.gameCode && <bdi className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>{row.gameCode}</bdi>}
    {row.partNumber != null && <span className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>قسمت {row.partNumber}</span>}
    {row.provider && row.provider !== 'psxhub' && <bdi className={badge + ' bg-slate-200/70 dark:bg-slate-700'}>{row.provider}</bdi>}
    {url ? <>
      <a href={url} download={row.filename || true} target="_blank" rel="noopener noreferrer" title={row.filename || row.url}
        className={badge + ' max-w-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'}>
        <bdi className="truncate">{row.filename || 'لینک دانلود'} ↗</bdi>
      </a>
      <button type="button" className={badge + ' bg-emerald-100 text-emerald-900'} onClick={copyLink}>کپی لینک</button>
      {copyStatus && <span role="status" className="text-xs">{copyStatus}</span>}
    </> : <span className="text-xs text-red-600">لینک نامعتبر</span>}
  </>;
}
