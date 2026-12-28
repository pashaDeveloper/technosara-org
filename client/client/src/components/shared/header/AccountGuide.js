import { useState } from "react";
import Link from "next/link";
import Avatar from "./Avatar";
import GameList from "@/components/icons/GameList";
import { TbPackage, TbMessages, TbTicket, TbHome, TbBell, TbSearch,
  TbShoppingCart, TbLogout, TbChevronLeft,
  TbBuildingStore, TbHeart, TbList, TbStar, TbSettings } from "react-icons/tb";
import { accountRoutes } from "../Sidebar";
import Gamepad from "@/components/icons/Gamepad";
import { useGetProductsQuery } from "@/services/product/productApi";
import { persianLabel } from "@/libs/persian";
import css from "./AccountGuide.module.css";

const tabs = [
  ["profile", "پروفایل و حساب"], ["orders", "سفارش‌ها", TbPackage],
  ["chat", "گفت‌وگو", TbMessages], ["ticket", "تیکت‌ها", TbTicket], ["home", "خانه", TbHome],
];
const tools = [
  ["account", "فهرست حساب", TbList], ["search", "جست‌وجو", TbSearch],
  ["store", "فروشگاه", TbBuildingStore], ["games", "بازی‌ها", Gamepad],
  ["alerts", "اعلان‌ها", TbBell],
];
const shop = [
  { name: "صفحه اصلی", path: "/", icon: TbHome },
  { name: "لیست بازی‌ها", path: "/games", icon: GameList },
  { name: "فروشگاه", path: "/products", icon: TbBuildingStore },
];

function profileSummary(user) {
  const name = user.name?.trim();
  const hasName = name && !/^کاربر\s*تک(?:نو)?سرا$/.test(name);
  const email = user.email?.trim();
  const realEmail = email && !email.endsWith(".invalid") ? email : "";
  const fields = [hasName, user.phone?.trim(), realEmail];
  const percent = Math.round(fields.filter(Boolean).length * 100 / fields.length);
  const names = ["Alex", "Riley", "Max", "Blake", "Jamie", "Sky", "Logan", "Robin", "Sam", "Taylor"];
  let seed = 0;
  for (const char of String(user._id)) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const alias = names[seed % names.length];
  const username = user.username?.trim().replace(/^@/, "") || alias.toLowerCase() + (100 + Math.floor(seed / names.length) % 900);
  return { display: hasName ? name : alias, username, percent, contact: user.phone || realEmail };
}

export default function AccountGuide({ user, close }) {
  const profile = profileSummary(user);
  const [page, setPage] = useState("home");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState({});
  const { data, isLoading, isError } = useGetProductsQuery(undefined, { skip: page !== "search" });
  const routes = accountRoutes(user).flatMap(group => group.paths);
  const purchases = user.purchases || [];
  const orders = routes.find(route => route.path.endsWith("purchases"));
  const links = [...shop, ...routes];
  const term = query.trim().toLowerCase();
  const menuMatches = links.filter(r => r.name.toLowerCase().includes(term));
  const products = term && page === "search"
    ? (data?.data || []).filter(p => p.title?.toLowerCase().includes(term)) : [];
  const title = [...tabs, ...tools].find(([key]) => key === page)?.[1];

  function row({ name, path, icon: Icon = TbList }) {
    return <Link key={path} href={path} onClick={close} className={css.row}>
      <Icon /><span>{name}</span><TbChevronLeft />
    </Link>;
  }
  function action(label, Icon, onClick) {
    return <button className={css.row} onClick={onClick}><Icon /><span>{label}</span><TbChevronLeft /></button>;
  }
  function control([key, label, Icon]) {
    const href = key === "games" ? "/games" : key === "store" ? "/products" : null;
    if (href) return <Link key={key} href={href} onClick={close} title={label} aria-label={label}><Icon /></Link>;
    return <button key={key} title={label} aria-label={label} aria-pressed={key === page}
      onClick={() => setPage(key)}>
      {key === "profile" ? <Avatar user={user} /> : <Icon />}
    </button>;
  }
  return (
    <section className={css.guide} aria-label="پنل کاربری">
      <div className={css.tabs}>{tabs.map(control)}</div>
      <button className="grid gap-2 text-right" onClick={() => setPage("profile")} title="نام، شماره تلفن و ایمیل">
        <span className={page === "profile" ? "grid gap-1" : "flex items-center justify-between gap-2"}>
          <bdi className="truncate text-sm font-bold">{page === "profile" ? title : profile.display}</bdi>
          <span className="shrink-0 text-xs text-gray-600">تکمیل حساب {profile.percent.toLocaleString("fa-IR")}٪</span>
        </span>
        <span className="h-1.5 overflow-hidden rounded-full bg-gray-100">
          <span className="block h-full rounded-full bg-orange-500" style={{ width: profile.percent + "%" }} />
        </span>
      </button>
      <div key={page} className={css.content}>
        {page !== "profile" && <h2>{title}</h2>}
        {page === "account" && routes.map(row)}
        {page === "home" && <>
          {shop.map(row)}
          {routes.filter(r => /my-cart|my-wishlist|my-reviews/.test(r.path)).map(r =>
            row({ ...r, icon: r.path.endsWith("cart") ? TbShoppingCart : r.path.endsWith("wishlist") ? TbHeart : TbStar }))}
          {action("مدیریت حساب", TbSettings, () => setPage("profile"))}
        </>}
        {page === "profile" && <>
          <div dir="rtl" className="mb-3 grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3 rounded-lg border border-gray-300 p-3 text-right">
            <Avatar user={user} size={64} />
            <div className="flex min-w-0 flex-col gap-1 break-words">
              <strong dir="auto" className="text-sm">{profile.display}</strong>
              <span dir="ltr" className="text-sm text-gray-600">@{profile.username}</span>
              <span dir="ltr" className="text-xs text-gray-500">{profile.contact}</span>
            </div>
          </div>
          {routes.map(row)}
          {action("خروج از حساب", TbLogout, () => {
            localStorage.removeItem("accessToken");
            window.location.replace("/");
          })}
        </>}
        {(page === "orders" || page === "alerts") && <>
          {page === "orders" && orders && row({ ...orders, icon: TbPackage })}
          {purchases.filter(p => p && (page === "orders" || p.status)).map(p =>
            <div className={css.notice} key={p._id || p.orderId}>
              <strong>{p.products?.[0]?.product?.title || p.orderId || "سفارش"}</strong>
              <div>{p.status && persianLabel(p.status)}</div>
            </div>)}
          {!purchases.length && <p>{page === "alerts" ? "اعلانی از وضعیت سفارش‌ها ندارید." : "سفارشی برای نمایش وجود ندارد."}</p>}
          {page === "alerts" ? action("مشاهده سفارش‌ها", TbPackage, () => setPage("orders")) : row(shop[2])}
        </>}
        {page === "search" && <>
          <input autoFocus type="search" aria-label="جست‌وجوی منو و کالا" placeholder="جست‌وجوی منو و کالا" value={query} onChange={e => setQuery(e.target.value)} />
          {menuMatches.map(row)}
          {products.map(p =>
            row({ name: p.title, path: "/product?product_id=" + encodeURIComponent(p._id) + "&product_title=" + encodeURIComponent(p.title), icon: TbPackage }))}
          {isLoading && <p>در حال دریافت کالاها…</p>}
          {isError && <p>دریافت کالاها ممکن نشد.</p>}
          {!isLoading && !isError && !menuMatches.length && !products.length && <p>موردی پیدا نشد.</p>}
        </>}
        {(page === "chat" || page === "ticket") && <>
          <p>ارسال {page === "chat" ? "پیام" : "تیکت"} هنوز فعال نیست. پیش‌نویس تا بستن پنل باقی می‌ماند.</p>
          <textarea aria-label={title} rows={4} placeholder={page === "chat" ? "متن پیام…" : "موضوع و شرح درخواست…"}
            value={drafts[page] || ""} onChange={e => setDrafts({ ...drafts, [page]: e.target.value })} />
          {action("مشاهده سفارش‌ها", TbPackage, () => setPage("orders"))}
          {page === "chat" ? action("تیکت‌ها", TbTicket, () => setPage("ticket")) : action("گفت‌وگو", TbMessages, () => setPage("chat"))}
        </>}
      </div>
      <div className={css.tools}>{tools.map(control)}</div>
    </section>
  );
}
