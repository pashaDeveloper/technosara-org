"use client";

import Link from "next/link";
import Image from "next/image";
import { formatToman } from "@/libs/currency";
import { useGetFromCartQuery } from "@/services/cart/cartApi";

export default function PaymentPage() {
  const { data, isFetching, error, refetch } = useGetFromCartQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const items = data?.data || [];
  const total = items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">بررسی سفارش و پرداخت</h1>
        <Link href="/products" className="text-sm text-orange-700">بازگشت به فروشگاه</Link>
      </div>
      {isFetching ? <p role="status">در حال دریافت سبد خرید…</p>
        : error?.status === 401 ? <Link href="/auth/signin">برای ادامهٔ خرید وارد حساب شوید</Link>
        : error ? <button onClick={refetch}>دریافت سبد خرید ناموفق بود. تلاش دوباره</button>
        : !items.length ? <p>سبد خرید شما خالی است.</p>
        : <div className="grid items-start gap-5 md:grid-cols-[1fr_18rem]">
          <ul className="min-w-0 divide-y rounded-xl border px-4">
            {items.map(({ _id, product, quantity }) => (
              <li key={_id} className="flex items-center gap-3 py-4">
                <Image src={product.thumbnail?.url || "/logo.webp"} alt="" width={64} height={64}
                  className="h-16 w-16 shrink-0 rounded-lg object-contain" />
                <div className="min-w-0 flex-1 space-y-2">
                  <h2 className="break-words font-medium"><bdi>{product.title}</bdi></h2>
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>تعداد {quantity.toLocaleString("fa-IR")}</span>
                    <span>{formatToman(product.price * quantity)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <aside className="space-y-4 rounded-xl border p-5">
            <div className="flex flex-wrap justify-between gap-2 font-bold">
              <span>جمع سفارش</span><span>{formatToman(total)}</span>
            </div>
            <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-900">درگاه پرداخت فعلاً فعال نیست.</p>
          </aside>
        </div>}
    </main>
  );
}
