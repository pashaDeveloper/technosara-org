import { toast } from 'react-hot-toast';

export function importMessage(error) {
  const detail = error?.data?.description || error?.data?.message || error?.message;
  if (detail && detail !== 'Error') return detail;
  if (error?.status === 'FETCH_ERROR') return 'ارتباط با سرور برقرار نشد.';
  if (error?.status === 'TIMEOUT_ERROR') return 'زمان انتظار برای پاسخ سرور تمام شد.';
  return error?.status ? `خطای سرور (${error.status})` : 'سرور علت خطا را اعلام نکرد.';
}

export function notifyImport(group, text) {
  toast.error(`${group} — ${text}`, { id: 'import-' + group, duration: 8500 });
}

export function missingSteps(row, kind) {
  if (!row?.registered) return 'ثبت انجام نشده است.';
  const fields = { title: 'عنوان', name: 'نام', description: 'توضیحات', short_description: 'توضیح کوتاه', locked_description: 'توضیح تروفی قفل‌شده' };
  const reasons = (row.import_errors || row.content?.import_errors || []).filter(code => kind !== 'dlc' || !code.startsWith('translation:')).map(code => {
    const [stage, key] = code.split(':');
    if (stage === 'translation') return 'ترجمهٔ ' + (fields[key] || key);
    if (stage === 'screenshot') return 'آپلود تصویر گالری شمارهٔ ' + (Number(key) + 1);
    return 'آپلود تصویر';
  });
  if (kind !== 'dlc' && !reasons.length && !row.translated) reasons.push('ترجمه');
  if (!reasons.length && !row.uploaded) reasons.push('آپلود تصاویر');
  return reasons.length ? reasons.join(' و ') + ' کامل نشده است.' : '';
}
