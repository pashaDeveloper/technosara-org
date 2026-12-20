import { useState } from 'react';
import { FiRefreshCw } from 'react-icons/fi';

const cloudinaryUpload = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;

export default function GameStoryImage(props) {
  return <StoryImage key={props.src} {...props} />;
}

function StoryImage({ src, pending, retryLabel, compact = false }) {
  const [attempt, setAttempt] = useState(0);
  const url = attempt && src ? src + (src.includes('?') ? '&' : '?') + 'retry=' + attempt : src;
  function retry() {
    setFailed('');
    setLoaded('');
    setAttempt(Date.now());
  }
  const [loaded, setLoaded] = useState('');
  const [failed, setFailed] = useState('');
  const ready = Boolean(src && loaded === src);
  const loading = src ? !ready && failed !== src : pending;
  const preview = cloudinaryUpload.test(src || '')
    ? src.replace(cloudinaryUpload, '$&c_limit,w_64,q_auto:low,e_blur:220/')
    : '';

  return <div className={`relative flex items-center justify-center overflow-hidden rounded-lg bg-white/70 text-sm text-slate-500 dark:bg-slate-900/60 ${compact ? "aspect-video" : "aspect-[16/10]"}`}>
    {loading && <span aria-hidden="true" className="absolute inset-0 bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />}
    {loading && preview && <img src={preview} alt="" aria-hidden="true" loading="lazy"
      className="absolute inset-0 h-full w-full object-contain" onError={event => { event.currentTarget.hidden = true; }} />}
    {src && failed !== src && <img key={url} src={url} alt="" loading={attempt ? "eager" : "lazy"} decoding="async"
      className={`absolute inset-0 h-full w-full object-contain ${ready ? 'opacity-100' : 'opacity-0'}`}
      onLoad={() => setLoaded(src)} onError={() => setFailed(src)} />}
    {src && retryLabel && (!compact || failed === src) && <button type="button" aria-label={retryLabel} title={retryLabel}
      onClick={retry} className={`absolute z-10 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/80 p-2 text-xs text-white hover:bg-slate-900 ${failed === src ? '' : 'bottom-2 left-2'}`}>
      <FiRefreshCw aria-hidden="true" size={16} />
      {failed === src && !compact && 'بارگذاری دوباره'}
    </button>}
    {!ready && !loading && !(src && retryLabel) && <span>تصویر موجود نیست</span>}
  </div>;
}
