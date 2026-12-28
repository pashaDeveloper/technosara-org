import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { toast } from "react-hot-toast";
import { FiCamera, FiTrash2, FiX } from "react-icons/fi";
import Avatar from "./Avatar";

const Editor = dynamic(() => import("./ProfileImageEditor"), { ssr: false });

function Gallery({ close, choose }) {
  const dialog = useRef(null);
  const [female, setFemale] = useState(false);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  async function apply(image, preview) {
    if (preview) URL.revokeObjectURL(preview);
    try {
      const bitmap = await createImageBitmap(image);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 384;
      const side = Math.min(bitmap.width, bitmap.height);
      canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 384, 384);
      bitmap.close();
      choose(canvas.toDataURL("image/webp", 0.88));
    } catch {
      setFile(null);
      setError("خواندن تصویر ناموفق بود.");
    }
  }
  return createPortal(
    <dialog ref={dialog} aria-label="انتخاب تصویر پروفایل" dir="rtl"
      className="m-auto w-96 max-w-[94vw] rounded-xl bg-white p-4 backdrop:bg-black/40"
      onMouseDown={event => event.stopPropagation()}
      onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}
      onCancel={event => { event.preventDefault(); file ? setFile(null) : close(); }}>
      <div className="mb-4 flex items-center justify-between">
        <strong>انتخاب تصویر پروفایل</strong>
        <button type="button" aria-label="بستن" onClick={close}><FiX /></button>
      </div>
      {file ? <Editor file={file} title="ویرایش عکس پروفایل" width={800} height={800}
        onCancel={() => setFile(null)} onApply={apply} /> : <>
        <div className="mb-3 grid grid-cols-2 rounded-lg bg-gray-100 p-1">
          {["آقا", "خانم"].map((label, index) => (
            <button type="button" key={label} aria-pressed={female === Boolean(index)}
              className="rounded-md py-2 text-sm aria-pressed:bg-orange-500 aria-pressed:text-white"
              onClick={() => setFemale(Boolean(index))}>{label}</button>
          ))}
        </div>
        <div key={String(female)} className="grid max-h-[42vh] grid-cols-4 gap-2 overflow-y-auto p-1">
          {Array.from({ length: 50 }, (_, i) => {
            const id = i + (female ? 51 : 1);
            const url = `/avatar/${female ? "female" : "male"}/${id}.png`;
            return <button type="button" key={id} onClick={() => choose(url)} className="rounded-full hover:ring-2 hover:ring-orange-400">
              <img src={url} alt={`آواتار ${id}`} loading="lazy" className="aspect-square w-full rounded-full object-cover" />
            </button>;
          })}
        </div>
        <label className="relative mt-3 block cursor-pointer rounded-lg border py-3 text-center text-sm focus-within:ring">
          انتخاب از دستگاه
          <input type="file" accept="image/png,image/jpeg,image/webp" className="absolute inset-0 w-full cursor-pointer opacity-0"
            onChange={event => {
              const image = event.target.files[0];
              event.target.value = "";
              if (!image) return;
              if (!["image/png", "image/jpeg", "image/webp"].includes(image.type) || image.size > 5 * 1024 * 1024)
                return setError("تصویر PNG، JPEG یا WebP تا ۵ مگابایت انتخاب کنید.");
              setError("");
              setFile(image);
            }} />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </>}
    </dialog>, document.body);
}

export default function ProfilePicture({ user, value, onChange }) {
  const [open, setOpen] = useState(false);
  return <div className="flex h-10 items-center gap-2">
    <Avatar user={{ _id: user._id, avatar: { url: value } }} size={38} />
    <button type="button" className="flex flex-1 items-center justify-center gap-2 rounded border py-2 text-xs"
      onClick={() => setOpen(true)}><FiCamera />{value ? "تغییر تصویر" : "انتخاب تصویر"}</button>
    {value && <button type="button" aria-label="حذف تصویر" className="p-1 text-red-600" onClick={() => onChange("")}><FiTrash2 /></button>}
    {open && <Gallery close={() => setOpen(false)} choose={url => {
      if (url.length > 450000) return toast.error("حجم تصویر زیاد است.");
      onChange(url);
      setOpen(false);
    }} />}
  </div>;
}
