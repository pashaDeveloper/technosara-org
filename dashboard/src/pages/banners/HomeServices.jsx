import React, { useState } from "react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FiMenu, FiPlus, FiTrash2 } from "react-icons/fi";
import { toast } from "react-hot-toast";
import { nabApi } from "@/services/nab";
import { apiUrl } from "@/utils/apiUrl";
import { uploadFiles } from "@/utils/directUpload";
import ProfileImageSelector from "@/components/shared/gallery/ProfileImageSelector";
import ControlPanel from "../ControlPanel";

const servicesApi = nabApi.injectEndpoints({
  endpoints: build => ({
    homeServices: build.query({ query: () => "/home-services" }),
    publishHomeServices: build.mutation({
      query: items => ({ url: "/home-services", method: "PATCH", body: { items } }),
    }),
  }),
});

const action = "inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-white disabled:opacity-50";
const panel = "min-w-0 rounded-2xl bg-white p-5 shadow-sm dark:bg-gray-800";
const input = "mt-2 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:bg-gray-900 dark:border-gray-600";
const imageUrl = url => url.startsWith("/api/") ? apiUrl(url.slice(4)) : url;
const validUrl = value => {
  if (/[\s\\]/.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  try { return value.startsWith("https://") && Boolean(new URL(value).hostname); }
  catch { return false; }
};

function Row({ item, number, selected, select, disabled }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 1 : 0 }}
      className={"relative flex items-center rounded-xl border bg-white dark:bg-gray-800 " +
        (selected || isDragging ? "border-orange-500 shadow-sm" : "border-gray-200 dark:border-gray-700")}>
      <button {...attributes} {...listeners} aria-label={"جابه‌جایی " + (item.title || number)}
        className="touch-none cursor-grab p-4 active:cursor-grabbing"><FiMenu size={19} /></button>
      <button onClick={select} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-right">
        <span className="text-gray-500">{number}</span>
        <span className={item.banner ? "w-24 shrink-0" : "h-12 w-12 shrink-0 rounded-lg bg-orange-50 p-1"}>
          {validUrl(item.image) && <img alt="" draggable={false} src={imageUrl(item.image)} className="h-full w-full object-contain" />}
        </span>
        <span className="truncate">{item.title || "بدون عنوان"}</span>
      </button>
    </li>
  );
}

function Editor({ data }) {
  const [items, setItems] = useState(() => data.items.map((item, i) => ({ ...item, id: String(i) })));
  const [selected, select] = useState("0");
  const [uploading, setUploading] = useState(false);
  const [save, { isLoading }] = servicesApi.usePublishHomeServicesMutation();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const current = items.find(item => item.id === selected);
  const change = patch => setItems(list => list.map(item => item.id === selected ? { ...item, ...patch } : item));

  function add() {
    const id = "new-" + Date.now();
    setItems([...items, { id, title: "", image: "", link: "", banner: true }]);
    select(id);
  }
  function remove() {
    if (!window.confirm("این مورد از فهرست حذف شود؟")) return;
    const remaining = items.filter(item => item.id !== selected);
    setItems(remaining);
    select(remaining[0]?.id);
  }
  function reorder({ active, over }) {
    if (!over || active.id === over.id) return;
    setItems(list => arrayMove(list, list.findIndex(i => i.id === active.id), list.findIndex(i => i.id === over.id)));
    select(active.id);
  }
  async function upload(file) {
    const [asset] = await uploadFiles({ files: [file], folder: "home-services", fieldName: "banner" });
    if (!asset?.url) throw new Error("بارگذاری تصویر انجام نشد.");
    change({ image: asset.url });
  }
  async function publish() {
    const payload = items.map(({ title, image, link, banner }) => ({
      title: title.trim(), image: image.trim(), link: link.trim(), banner,
    }));
    const invalid = payload.findIndex(i => !i.title || !validUrl(i.image) || (i.link && !validUrl(i.link)));
    if (invalid >= 0) {
      select(items[invalid].id);
      return toast.error("عنوان و تصویر الزامی‌اند. نشانی را با / یا https:// شروع کنید.");
    }
    try {
      const saved = await save(payload).unwrap();
      setItems(saved.items.map((item, i) => ({ ...item, id: items[i].id })));
      toast.success("خدمات و ترتیب نمایش ذخیره شد.");
    } catch (error) { toast.error(error.data?.description || "ذخیره انجام نشد."); }
  }

  return (
    <fieldset dir="rtl" disabled={uploading || isLoading} className="min-w-0 text-sm text-gray-800 dark:text-gray-100">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">خدمات</h1>
        <button className={action} onClick={publish}>{isLoading ? "در حال ذخیره…" : "ذخیره و انتشار"}</button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={panel}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold">ترتیب نمایش</h2>
            <button className={action} onClick={add}><FiPlus />افزودن مورد</button>
          </div>
          <p className="my-4 leading-6">برای تغییر اولویت، دستهٔ کنار هر ردیف را بکشید. مورد اول سمت راست نمایش داده می‌شود.</p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
            <SortableContext items={items} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2">
                {items.map((item, i) => <Row key={item.id} item={item} number={i + 1}
                  selected={selected === item.id} select={() => select(item.id)} disabled={uploading || isLoading} />)}
              </ol>
            </SortableContext>
          </DndContext>
          {!items.length && <p>با انتشار فهرست خالی، این بخش از صفحهٔ اصلی حذف می‌شود.</p>}
        </section>
        {current && <section className={panel + " space-y-4"}>
          <div className="flex items-center justify-between">
            <h2 className="font-bold">ویرایش مورد</h2>
            <button onClick={remove} className="flex items-center gap-2 p-2 text-red-500"><FiTrash2 />حذف</button>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className={current.banner ? "w-full aspect-[3/1]" : "h-24 w-24 rounded-xl bg-orange-50 p-2"}>
              {validUrl(current.image) && <img alt="" src={imageUrl(current.image)} className="h-full w-full object-contain" />}
            </div>
            <ProfileImageSelector key={selected} deviceOnly limitOriginalSize={false} editorTitle="ویرایش تصویر خدمات"
              editorWidth={current.banner ? 1629 : 800} editorHeight={current.banner ? 543 : 800}
              onImageSelect={upload} onUploadStateChange={setUploading} />
          </div>
          <label className="block">نشانی تصویر
            <input dir="ltr" className={input} maxLength={2048} value={current.image} onChange={e => change({ image: e.target.value })} />
          </label>
          <label className="block">عنوان
            <input className={input} maxLength={60} value={current.title} onChange={e => change({ title: e.target.value })} />
          </label>
          <label className="block">لینک مقصد (اختیاری)
            <input className={input} dir="ltr" maxLength={2048} placeholder="/products" value={current.link} onChange={e => change({ link: e.target.value })} />
          </label>
        </section>}
      </div>
    </fieldset>
  );
}

export default function HomeServices() {
  const { data, isFetching, error, refetch } = servicesApi.useHomeServicesQuery(undefined, { refetchOnMountOrArgChange: true });
  return <ControlPanel>
    {isFetching ? <p>در حال دریافت خدمات…</p> : error ?
      <button onClick={refetch}>دریافت خدمات ناموفق بود. تلاش دوباره</button> : <Editor data={data} />}
  </ControlPanel>;
}
