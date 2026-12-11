import { useState } from 'react';

const cloudinaryUpload = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;

export default function GameStoryImage({ src, pending }) {
  const [loaded, setLoaded] = useState('');
  const [failed, setFailed] = useState('');
  const ready = Boolean(src && loaded === src);
  const loading = src ? !ready && failed !== src : pending;
  const preview = cloudinaryUpload.test(src || '')
    ? src.replace(cloudinaryUpload, '$&c_limit,w_64,q_auto:low,e_blur:220/')
    : '';

  return <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg bg-white/70 text-sm text-slate-500 dark:bg-slate-900/60">
    {loading && <span aria-hidden="true" className="absolute inset-0 bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />}
    {loading && preview && <img src={preview} alt="" aria-hidden="true" loading="lazy"
      className="absolute inset-0 h-full w-full object-contain" onError={event => { event.currentTarget.hidden = true; }} />}
    {src && failed !== src && <img key={src} src={src} alt="" loading="lazy" decoding="async"
      className={`absolute inset-0 h-full w-full object-contain ${ready ? 'opacity-100' : 'opacity-0'}`}
      onLoad={() => setLoaded(src)} onError={() => setFailed(src)} />}
    {!ready && !loading && <span>تصویر موجود نیست</span>}
  </div>;
}
