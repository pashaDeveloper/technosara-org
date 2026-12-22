import React, { useState } from "react";
import { toast } from "react-hot-toast";
import { FiShoppingCart, FiArrowUp, FiArrowDown, FiPlus, FiTrash2 } from "react-icons/fi";
import ControlPanel from "../ControlPanel";
import { nabApi } from "@/services/nab";
import { apiUrl } from "@/utils/apiUrl";
import { uploadFilesToArvan } from "@/utils/directUpload";
import ProfileImageSelector from "@/components/shared/gallery/ProfileImageSelector";

const sliderApi = nabApi.injectEndpoints({
  endpoints: build => ({
    homeSlider: build.query({ query: () => "/slider/manage" }),
    publishSlider: build.mutation({
      query: body => ({ url: "/slider/manage", method: "PATCH", body }),
    }),
  }),
});

const blank = {
  title: "", label: "", description: "", image: "", link: "/products",
  button: "مشاهده محصولات", fit: "contain", color: "#f5c5df", active: true,
};
const fields = [
  ["title", "عنوان", 55], ["label", "زیرعنوان", 36],
  ["description", "توضیح", 145], ["button", "متن دکمه", 32],
  ["link", "لینک مقصد", 1024], ["image", "نشانی تصویر", 2048],
];
const input = "w-full rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 mt-1";
const panel = "rounded-2xl bg-white dark:bg-gray-800 shadow-sm p-5";
const action = "flex items-center justify-center gap-2 rounded-lg px-4 py-2 bg-violet-600 text-white disabled:opacity-40";

function Editor({ data }) {
  const [slides, setSlides] = useState(data.slides);
  const [seconds, setSeconds] = useState(data.seconds);
  const [index, select] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [save, { isLoading }] = sliderApi.usePublishSliderMutation();
  const item = slides[index];
  const imageUrl = item?.image?.startsWith("/api/") ? apiUrl(item.image.slice(4)) : item?.image;
  const change = patch => setSlides(list => list.map((s, i) => i === index ? { ...s, ...patch } : s));
  const move = to => {
    const list = [...slides];
    list.splice(index, 1);
    list.splice(to, 0, item);
    setSlides(list);
    select(to);
  };
  function remove() {
    if (!window.confirm("اسلاید انتخاب‌شده حذف شود؟")) return;
    setSlides(slides.filter((_, i) => i !== index));
    select(Math.max(0, index - 1));
  }
  async function upload(file) {
    const [asset] = await uploadFilesToArvan({ files: [file], folder: "banner", fieldName: "banner" });
    if (!asset?.url) throw new Error("آپلود تصویر اسلاید انجام نشد.");
    change({ image: asset.url });
  }
  async function publish() {
    const invalid = slides.findIndex(s => !s.title.trim() || !s.button.trim() ||
      [s.image, s.link].some(value => !/^(?:\/(?!\/)|https:\/\/)/.test(value) || /[\s\\]/.test(value)));
    if (invalid >= 0) {
      select(invalid);
      return toast.error("عنوان، دکمه و نشانی‌های اسلاید را بررسی کنید. نشانی را با / یا https:// شروع کنید.");
    }
    if (seconds === "" || (seconds !== 0 && (!Number.isInteger(seconds) || seconds < 3 || seconds > 60))) {
      return toast.error("زمان پخش باید صفر یا بین ۳ تا ۶۰ ثانیه باشد.");
    }
    try {
      const result = await save({ slides, seconds }).unwrap();
      setSlides(result.slides);
      toast.success("اسلایدر صفحه اصلی به‌روز شد.");
    } catch (error) { toast.error(error.data?.description || "ذخیره تغییرات انجام نشد."); }
  }

  return <fieldset dir="rtl" disabled={uploading || isLoading} className="min-w-0 text-sm text-gray-800 dark:text-gray-100">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">اسلایدر صفحه اصلی</h1>
      <button className={action} onClick={publish}>{isLoading ? "در حال ذخیره…" : "ذخیره و انتشار"}</button>
    </div>
    <div className="grid gap-5 lg:grid-cols-3 items-start">
      <div className={panel}>
        <div className="flex items-center justify-between mb-4">
          <strong>ترتیب نمایش</strong>
          <button className={action} disabled={slides.length >= 20}
            onClick={() => { select(slides.length); setSlides([...slides, blank]); }}><FiPlus />اسلاید جدید</button>
        </div>
        {slides.map((slide, i) => <button key={i} onClick={() => select(i)}
          className={"flex items-center gap-2 p-3 w-full rounded-lg mb-2 border " +
            (i === index ? "border-violet-500 bg-violet-500/10" : "border-transparent")}>
          <span>{i + 1}.</span><span className="truncate">{slide.title || "بدون عنوان"}</span>
          <span className={slide.active ? "mr-auto text-emerald-500" : "mr-auto text-gray-400"}>{slide.active ? "فعال" : "مخفی"}</span>
        </button>)}
        {!slides.some(slide => slide.active) && <p className="my-4">با انتشار، اسلایدر از صفحه اصلی پنهان می‌شود.</p>}
        <label className="mt-5 block">زمان هر اسلاید به ثانیه
          <input type="number" min="0" max="60" className={input} value={seconds}
            onChange={e => setSeconds(e.target.value === "" ? "" : Number(e.target.value))} />
        </label>
        <p className="mt-2 text-xs">۳ تا ۶۰ ثانیه یا صفر برای توقف پخش خودکار</p>
      </div>
      {item && <div className={panel + " lg:col-span-2"}>
        <div className="flex items-center gap-4 mb-5">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" role="switch" className="peer sr-only" checked={item.active}
              onChange={e => change({ active: e.target.checked })} />
            <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-gray-400 transition-colors peer-checked:bg-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-500 peer-focus-visible:ring-offset-2 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
            نمایش در سایت
          </label>
          <button className="mr-auto p-2 disabled:opacity-30" aria-label="انتقال به بالا" disabled={!index} onClick={() => move(index - 1)}><FiArrowUp /></button>
          <button className="p-2 disabled:opacity-30" aria-label="انتقال به پایین" disabled={index === slides.length - 1} onClick={() => move(index + 1)}><FiArrowDown /></button>
          <button className="text-red-500 p-2" aria-label="حذف اسلاید" onClick={remove}><FiTrash2 /></button>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span>تصویر اسلاید</span>
          <ProfileImageSelector
            key={index}
            deviceOnly
            limitOriginalSize={false}
            editorTitle="ویرایش تصویر اسلاید"
            onImageSelect={upload}
            onUploadStateChange={setUploading}
          />
        </div>
        <div data-slide-preview="" aria-label="پیش‌نمایش اسلاید" className="relative overflow-hidden rounded-xl text-white" style={{ background: item.color, color: item.color === "#f5c5df" ? "#522043" : "white" }}>
          <div className="absolute inset-0 bg-white/30" style={{clipPath:"polygon(0 0,65% 0,35% 100%,0 100%)"}} />
          <div className="relative flex items-center justify-between gap-4 px-6 py-8">
            {item.image && <img alt="" className="w-2/5 h-44 rounded-lg drop-shadow-xl" style={{ objectFit: item.fit }}
              src={imageUrl} />}
            <div className="w-1/2 text-left break-words mr-auto">
              <h2 className="text-2xl font-bold mb-1 text-left" dir="auto">{item.title}</h2>
              <strong>{item.label}</strong>
              <p className="text-xs leading-6 text-inherit mt-1">{item.description}</p>
              <span className="inline-flex items-center gap-2 bg-[#7a316f] text-white rounded-full px-4 py-2 mt-3">{item.button}<FiShoppingCart /></span>
            </div>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 mt-5">
          {fields.map(([name, title, max]) => <label key={name}>{title}
            <input className={input} dir={["image","link"].includes(name) ? "ltr" : "auto"}
              maxLength={max} value={item[name] || ""} onChange={e => change({[name]: e.target.value})} />
          </label>)}
          <label className="flex gap-3 items-center">رنگ پس‌زمینه
            <input type="color" value={item.color} onChange={e => change({color:e.target.value})} />
          </label>
          <small data-orange-note="" className="hidden sm:col-span-2">
            تم نارنجی موقت است. رنگ انتخابی شما پس از غیرفعال شدن تم نمایش داده می‌شود.
          </small>
        </div>
      </div>}
    </div>
  </fieldset>;
}

export function SliderManager() {
  const { data, isFetching, error, refetch } = sliderApi.useHomeSliderQuery(undefined, { refetchOnMountOrArgChange: true });
  if (isFetching) return <p>در حال دریافت اسلایدها…</p>;
  if (error) return <button onClick={refetch}>دریافت اسلایدها ناموفق بود. تلاش دوباره</button>;
  return <Editor data={data} />;
}

export default function Slider() {
  return <ControlPanel><SliderManager /></ControlPanel>;
}
