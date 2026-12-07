import React from 'react';
import { Controller } from 'react-hook-form';
import ProfileAvatarInput from '../../../components/shared/gallery/ProfileAvatarInput';

const formatSize = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const fileSize = bytes => Number.isFinite(bytes)
  ? `${formatSize.format(bytes >= 1048576 ? bytes / 1048576 : bytes / 1024)} ${bytes >= 1048576 ? 'MB' : 'KB'}`
  : '—';

function dataImageBytes(value) {
  if (!value?.startsWith('data:image/')) return undefined;
  const data = value.slice(value.indexOf(',') + 1);
  return Math.floor(data.length * 3 / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
}

export default function PhotoStep({ control, platform }) {
  return <div className="grid grid-cols-2 gap-4">{[['thumbnail', 'تصویر پلتفرم'], ['logo', 'لوگو']].map(([name, label]) => <div key={name}>
    <p className="mb-2 text-sm">{label}</p>
    <Controller name={name} control={control} render={({ field, fieldState }) => {
      const stored = platform?.[`${name}_size`];
      const saved = stored?.url === field.value ? stored : null;
      const pending = dataImageBytes(field.value);
      return <>
        <ProfileAvatarInput preserveQuality deviceOnly overlayActions editorTitle={`ویرایش ${label}`} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
        {field.value && <div dir="ltr" className="mt-2 text-center text-xs leading-5 text-slate-500">
          {fileSize(pending ?? saved?.before)} → {fileSize(saved?.after)}
        </div>}
      </>;
    }} />
  </div>)}</div>;
}
