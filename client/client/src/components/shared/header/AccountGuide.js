import { useState } from "react";
import { toast } from "react-hot-toast";
import { useSendSupportMessageMutation } from "@/services/auth/authApi";
import Link from "next/link";
import Avatar from "./Avatar";
import ProfileSlide from "./ProfileSlide";
import ProfileSteps from "./ProfileSteps";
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
  const needsAction = !hasName || !user.phone?.trim() || !realEmail;
  const names = ["Alex", "Riley", "Max", "Blake", "Jamie", "Sky", "Logan", "Robin", "Sam", "Taylor"];
  let seed = 0;
  for (const char of String(user._id)) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const alias = names[seed % names.length];
  const suffix = String.fromCharCode(65 + seed % 26) + (1000 + Math.floor(seed / 26) % 9000);
  return { name: hasName ? name : "", display: hasName ? name : alias, username: `${alias}#${suffix}`, needsAction, contact: user.phone || realEmail };
}

export default function AccountGuide({ user, close }) {
  const profile = profileSummary(user);
  const [page, setPage] = useState("profile");
  const profileOpen = page === "profile" || page === "complete";
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState({});
  const [sendMessage, { isLoading: sending }] = useSendSupportMessageMutation();
  async function submitMessage(event) {
    event.preventDefault();
    const text = drafts[page]?.trim();
    if (!text || sending) return;
    try {
      await sendMessage({ kind: page, text }).unwrap();
      setDrafts(current => ({ ...current, [page]: "" }));
      toast.success(page === "chat" ? "پیام به مدیر ارسال شد." : "تیکت برای مدیر ثبت شد.");
    } catch (error) {
      toast.error(error.data?.description || "ارسال انجام نشد. دوباره تلاش کنید.");
    }
  }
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
    return <button key={key} title={label} aria-label={label} aria-pressed={key === page || (key === "profile" && profileOpen)}
      onClick={() => setPage(key)}>
      {key === "profile" ? <Avatar user={user} /> : <Icon />}
    </button>;
  }
  return (
    <section className={css.guide} aria-label="پنل کاربری">
      <div className={css.tabs}>{tabs.map(control)}</div>
      <h2 className="truncate text-sm font-normal text-gray-400">{profileOpen ? tabs[0][1] : title}</h2>
      <div key={profileOpen ? "profile" : page} className={css.content}>
        {page === "account" && routes.map(row)}
        {page === "home" && <>
          {shop.map(row)}
          {routes.filter(r => /my-cart|my-wishlist|my-reviews/.test(r.path)).map(r =>
            row({ ...r, icon: r.path.endsWith("cart") ? TbShoppingCart : r.path.endsWith("wishlist") ? TbHeart : TbStar }))}
          {action("مدیریت حساب", TbSettings, () => setPage("profile"))}
        </>}
        {profileOpen && <>
          <div dir="rtl" className="mb-3 h-[102px] overflow-hidden rounded-lg border border-gray-300 px-3 py-2 text-right">
            <ProfileSlide index={page === "complete" ? 1 : 0}>
              {page === "complete" ? (
                <ProfileSteps user={user} initialName={profile.name} back={() => setPage("profile")} />
              ) : (
                <div className="grid h-[84px] grid-cols-[56px_minmax(0,1fr)] grid-rows-[24px_56px] items-center gap-x-3 gap-y-1">
                  <div className="col-span-2 flex items-center justify-between gap-2">
                    <strong dir="auto" title={profile.display} className="min-w-0 truncate text-sm">
                      {profile.display}
                    </strong>
                    {profile.needsAction && (
                      <button type="button" onClick={() => setPage("complete")} className="group/action inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-orange-50 px-2 py-1 text-xs font-medium text-orange-800">
                        نیازمند اقدام
                        <TbChevronLeft aria-hidden="true" className="!h-3.5 !w-3.5 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/action:-translate-x-1" />
                      </button>
                    )}
                  </div>
                  <Avatar user={user} size={56} />
                  <div className="flex min-w-0 flex-col gap-1 text-xs text-gray-500">
                    <span dir="ltr">{profile.username}</span>
                    <span dir="ltr" className="truncate" title={profile.contact}>{profile.contact}</span>
                  </div>
                </div>
              )}
            </ProfileSlide>
          </div>
          {routes.map(row)}
          {action("خروج از حساب کاربری", TbLogout, () => {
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
          <form onSubmit={submitMessage} className="mb-3">
            <textarea required disabled={sending} maxLength={3000} aria-label={title} rows={4}
              placeholder={page === "chat" ? "پیام شما برای مدیر…" : "موضوع و شرح درخواست…"}
              value={drafts[page] || ""} onChange={e => setDrafts({ ...drafts, [page]: e.target.value })} />
            <button type="submit" disabled={sending || !drafts[page]?.trim()}
              className="w-full rounded-lg bg-black py-2 text-sm text-white disabled:opacity-40">
              {sending ? "در حال ارسال…" : page === "chat" ? "ارسال پیام به مدیر" : "ارسال تیکت"}
            </button>
          </form>
          {action("مشاهده سفارش‌ها", TbPackage, () => setPage("orders"))}
          {page === "chat" ? action("تیکت‌ها", TbTicket, () => setPage("ticket")) : action("گفت‌وگو", TbMessages, () => setPage("chat"))}
        </>}
      </div>
      <div className={css.tools}>{tools.map(control)}</div>
    </section>
  );
}
