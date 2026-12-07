import React from 'react';
import { FiEdit2, FiTrash2 } from 'react-icons/fi';
import ProfileImageSelector from './ProfileImageSelector';
import PreviewableMedia from './PreviewableMedia';

async function profileDataUrl(file) {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 256, 256);
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return canvas.toDataURL('image/jpeg', 0.75);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export default function ProfileAvatarInput({ value, onChange, onBusyChange, error, deviceOnly = false, preserveQuality = false, editorTitle, editCurrent = false, overlayActions = false }) {
  const handleImageSelect = async (image) => {
    const url = typeof image === 'string'
      ? new URL(image, window.location.origin).href
      : preserveQuality ? await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('خواندن عکس ناموفق بود'));
        reader.readAsDataURL(image);
      }) : await profileDataUrl(image);
    if (url.length > (preserveQuality ? 7 * 1024 * 1024 : 80 * 1024)) throw new Error('حجم تصویر زیاد است؛ کیفیت آن را در ویرایشگر کاهش دهید.');
    onChange(url);
  };

  return <div className={`relative flex flex-col items-center ${overlayActions ? 'group/image' : ''}`}>
    <div className="profile-container shine-effect rounded-full flex justify-center mb-4 h-[100px] w-[100px]">
      {value ? <PreviewableMedia src={value} alt="تصویر پروفایل" height={100} width={100}
        className="h-[100px] w-[100px] profile-pic rounded-full object-cover" />
        : <div className="h-full w-full rounded-full bg-gray-200 dark:bg-gray-700" aria-label="تصویر پروفایل انتخاب نشده" />}
    </div>
    <ProfileImageSelector deviceOnly={deviceOnly} onImageSelect={handleImageSelect} onUploadStateChange={onBusyChange}
      editorTitle={editorTitle} editableSource={editCurrent || overlayActions ? value : undefined} limitOriginalSize={!preserveQuality}
      buttonClassName={overlayActions ? '!text-xs' : ''}
      renderImageActions={overlayActions ? ({ edit, disabled }) => value && (
        <div className="absolute left-1/2 top-[80px] z-10 flex -translate-x-1/2 -translate-y-1/2 flex-row gap-1 [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/image:pointer-events-auto [@media(hover:hover)]:group-hover/image:opacity-100 group-focus-within/image:pointer-events-auto group-focus-within/image:opacity-100">
          <button type="button" aria-label="حذف تصویر" title="حذف تصویر" disabled={disabled}
            onClick={() => onChange('')} className="grid h-7 w-7 place-items-center rounded-full bg-white text-red-600 shadow">
            <FiTrash2 aria-hidden="true" />
          </button>
          <button type="button" aria-label="ویرایش تصویر" title="ویرایش تصویر" disabled={disabled}
            onClick={edit} className="grid h-7 w-7 place-items-center rounded-full bg-white text-slate-700 shadow">
            <FiEdit2 aria-hidden="true" />
          </button>
        </div>
      ) : undefined} />
    {error && <p role="alert" className="text-red-500 text-sm mt-2">{error}</p>}
  </div>;
}
