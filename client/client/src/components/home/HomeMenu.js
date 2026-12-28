"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { TbArrowRight, TbChevronLeft, TbDeviceNintendo, TbHeadphones, TbX } from "react-icons/tb";
import css from "./HomeMenu.module.css";
import { TbCube, TbMenu2, TbServer, TbTool } from "react-icons/tb";
import GameList from "@/components/icons/GameList";
import Gamepad from "@/components/icons/Gamepad";
import { toast } from "react-hot-toast";
import { useGetCategoriesQuery } from "@/services/category/categoryApi";
import Container from "../shared/Container";
import { CardProgress } from "../shared/CardLink";

const item = "relative flex items-center justify-center gap-1 py-3 hover:text-orange-600 transition-colors sm:gap-2 " +
  "after:absolute after:right-0 after:bottom-0 after:h-[3px] after:w-0 after:rounded-full after:bg-orange-500 " +
  "after:transition-[width] after:duration-300 hover:after:w-full focus-visible:after:w-full motion-reduce:after:transition-none";
const services = [
  { title: "لیست بازی‌ها", Icon: GameList, link: "/games" },
  { title: "چاپ سه‌بعدی", Icon: TbCube },
  { title: "تعمیرات", Icon: TbTool },
  { title: "هاست کپی‌خور", Icon: TbServer, link: "https://ps4.technosara.com/", redirect: true },
  { title: "تست دسته", Icon: Gamepad },
];
const normalize = title => title?.replace(/[\s‌-]/g, "").replace(/[۳3]/g, "سه");

function Shortcuts({ items, close, mobile }) {
  const [redirect, setRedirect] = useState(null);
  useEffect(() => {
    if (!redirect) return;
    const reset = () => setRedirect(null);
    const timer = setTimeout(() => window.location.assign(redirect), 800);
    window.addEventListener("pageshow", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", reset);
    };
  }, [redirect]);

  return services.map(({ title, Icon, link, redirect: delayed }) => {
    const href = link || items?.find(service => normalize(service.title) === normalize(title))?.link;
    const label = <><Icon className="text-gray-400" size={mobile ? 22 : 17} aria-hidden="true" />{title}</>;
    const style = mobile ? css.row : item;
    if (delayed) return (
      <a key={title} href={href} className={style} onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        close();
        setRedirect(href);
      }}>
        {label}
        {redirect && <CardProgress />}
      </a>
    );
    return href ? <Link key={title} href={href} className={style} onClick={close}>{label}</Link> : (
      <button key={title} type="button" className={style} onClick={() => {
        close();
        toast("بخش " + title + " هنوز فعال نیست.", { id: "service-info" });
      }}>{label}</button>
    );
  });
}

function CategoryList({ categories, select, active, close }) {
  return <>
    {categories.map(category => {
      const Icon = /کنسول/.test(category.title) ? TbDeviceNintendo :
        /جانبی/.test(category.title) ? TbHeadphones : /بازی/.test(category.title) ? Gamepad : TbCube;
      return <button key={category._id} className={css.row} data-active={active === category}
        onMouseEnter={active ? () => select(category) : undefined}
        onFocus={active ? () => select(category) : undefined}
        onClick={() => select(category)}>
        <Icon size={22} />{category.title}<TbChevronLeft className="mr-auto" />
      </button>;
    })}
    <Link href="/products" onClick={close} className={css.row}>همه کالاها <TbChevronLeft className="mr-auto" /></Link>
  </>;
}

function Products({ category, close }) {
  if (!category) return null;
  return <div className="flex-1 p-5">
    <Link className="flex items-center gap-2 font-bold hover:text-orange-600" onClick={close}
      href={"/products?category=" + category._id}>
      مشاهده همه محصولات {category.title}<TbChevronLeft />
    </Link>
    <div className="mt-5 grid gap-2 border-t pt-4 lg:grid-cols-2">
      {category.products?.filter(product => product?.title).slice(0, 10).map(product => (
        <Link key={product._id} onClick={close} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-orange-50 hover:text-orange-700"
          href={`/product?product_id=${encodeURIComponent(product._id)}&product_title=${encodeURIComponent(product.title)}`}>
          <span className="h-4 w-1 shrink-0 rounded bg-orange-500" />
          <span dir="auto">{product.title}</span>
        </Link>
      ))}
    </div>
  </div>;
}

export function MobileMenu() {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [category, select] = useState(null);
  const [items, setItems] = useState(null);
  const { data } = useGetCategoriesQuery(undefined, { skip: !open });
  const close = () => dialog.current.close();

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const drawer = dialog.current;
    const dismiss = () => drawer.close();
    desktop.addEventListener("change", dismiss);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      desktop.removeEventListener("change", dismiss);
    };
  }, [open]);

  useEffect(() => {
    if (!open || items) return;
    const controller = new AbortController();
    const api = (process.env.NEXT_PUBLIC_BASE_URL || "/api").replace(/\/$/, "");
    fetch(api + "/home-services", { signal: controller.signal })
      .then(response => response.json())
      .then(result => setItems(Array.isArray(result.items) ? result.items : []))
      .catch(() => {});
    return () => controller.abort();
  }, [open, items]);

  return <>
    <button aria-label="باز کردن منو" aria-expanded={open} className="grid h-10 w-10 place-items-center md:hidden"
      onClick={() => { dialog.current.showModal(); setOpen(true); }}><TbMenu2 size={26} /></button>
    <dialog ref={dialog} className={css.drawer} aria-label="منوی فروشگاه"
      onClose={() => { setOpen(false); select(null); }}
      onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className="min-h-full bg-white">
        <div className="flex items-center justify-between border-b px-5 py-4">
          {category ? <button className="flex items-center gap-3 text-lg font-bold" onClick={() => select(null)}>
            <TbArrowRight />منوی اصلی
          </button> : <Link href="/" onClick={close}>
            <Image src="/logo.card.webp" width={120} height={44} className="h-11 object-contain" alt="تکنوسرا" />
          </Link>}
          <button aria-label="بستن منو" className="p-2" onClick={close}><TbX size={25} /></button>
        </div>
        {category ? <div className={css.sub}><Products category={category} close={close} /></div> : <>
          <div className="py-3 text-slate-600"><Shortcuts items={items} mobile close={close} /></div>
          <h2 className="mx-5 border-t pb-2 pt-5 text-lg font-bold">دسته‌بندی کالا</h2>
          <CategoryList categories={data?.data || []} select={select} close={close} />
        </>}
      </div>
    </dialog>
  </>;
}

export default function HomeMenu({ items }) {
  const [open, setOpen] = useState(false);
  const [selected, select] = useState(null);
  const { data } = useGetCategoriesQuery();
  const categories = data?.data || [];
  const active = categories.find(c => c._id === selected?._id) || categories[0];
  const close = () => setOpen(false);
  return <Container className="hidden md:block">
    <nav aria-label="دسترسی سریع" className="relative flex items-center gap-5 text-sm text-slate-600 lg:gap-7"
      onKeyDown={event => { if (event.key === "Escape") close(); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
      <div onMouseLeave={close}>
        <button className={item + " font-bold text-slate-800"} aria-expanded={open}
          onPointerEnter={event => { if (event.pointerType === "mouse") setOpen(true); }}
          onClick={event => setOpen(event.detail === 0 ? !open : true)}>
          <TbMenu2 size={18} /> دسته‌بندی کالا <span className="ms-3 h-4 border-l border-gray-200" />
        </button>
        {open && <div className={css.mega}>
          <div className="w-60 shrink-0 border-l py-3">
            <CategoryList categories={categories} active={active} select={select} close={close} />
          </div>
          <Products category={active} close={close} />
        </div>}
      </div>
      <Shortcuts items={items} close={close} />
    </nav>
  </Container>;
}

