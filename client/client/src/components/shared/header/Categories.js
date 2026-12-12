/**
 * Title: Write a program using JavaScript on Categories
 * Author: Hasibul Islam
 * Portfolio: https://devhasibulislam.vercel.app
 * Linkedin: https://linkedin.com/in/devhasibulislam
 * GitHub: https://github.com/devhasibulislam
 * Facebook: https://facebook.com/devhasibulislam
 * Instagram: https://instagram.com/devhasibulislam
 * Twitter: https://twitter.com/devhasibulislam
 * Pinterest: https://pinterest.com/devhasibulislam
 * WhatsApp: https://wa.me/8801906315901
 * Telegram: devhasibulislam
 * Date: 08, November 2023
 */

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { gameUrl } from "@/libs/gameUrl";
import { useGetGamesQuery } from "@/services/genre/genreApi";
import OutsideClick from "../OutsideClick";
import { BiCategory, BiChevronDown, BiJoystick } from "react-icons/bi";
import { useGetCategoriesQuery } from "@/services/category/categoryApi";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import CategoryCard from "../skeletonLoading/CategoryCard";
import { toast } from "react-hot-toast";
import { useGetBrandsQuery } from "@/services/brand/brandApi";
import { useGetStoresQuery } from "@/services/store/storeApi";

const Categories = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState("games");
  const { data: games, isLoading: loadingGames, isError: gamesError } = useGetGamesQuery(
    { page: 1, limit: 5 }, { skip: !isOpen || tab !== "games" }
  );
  const {
    data: categoriesData,
    error: categoriesError,
    isLoading: categoriesLoading,
  } = useGetCategoriesQuery();
  const categories = useMemo(
    () => categoriesData?.data || [],
    [categoriesData]
  );
  const {
    isLoading: brandsLoading,
    error: brandsError,
    data: brandsData,
  } = useGetBrandsQuery();
  const brands = useMemo(() => brandsData?.data || [], [brandsData]);
  const {
    isLoading: storesLoading,
    data: storesData,
    error: storesError,
  } = useGetStoresQuery();
  const stores = useMemo(() => storesData?.data || [], [storesData]);

  const router = useRouter();

  useEffect(() => {
    if (categoriesError) {
      toast.error(categoriesError?.data?.description, {
        id: "categoriesData",
      });
    }

    if (brandsError) {
      toast.error(brandsError?.data?.description, {
        id: "brandsData",
      });
    }

    if (storesError) {
      toast.error(storesError?.data?.description, {
        id: "storesData",
      });
    }
  }, [categoriesError, brandsError, storesError]);

  return (
    <>
      <button
        aria-label="دسته‌بندی‌ها، برندها، فروشگاه‌ها و بازی‌ها"
        className="border px-2.5 py-1.5 rounded flex flex-row items-center gap-x-0.5 hover:border-gray-400 transition-colors"
        onClick={() => { setTab("games"); setIsOpen(!isOpen); }}
      >
        <BiCategory className="h-6 w-6" />
        <BiChevronDown className="h-6 w-6" />
      </button>

      {isOpen && (
        <OutsideClick
          onOutsideClick={() => setIsOpen(false)}
          className="absolute top-full start-0 w-80 max-w-[calc(100vw-2rem)] h-96 overflow-y-auto bg-white border rounded p-4 flex flex-col gap-y-4"
        >
          <section className="flex flex-col gap-y-4 h-full">
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={tab === "games"}
                className="text-xs px-2 py-1 border rounded aria-pressed:bg-black aria-pressed:text-white"
                onClick={() => setTab("games")}
              >
                بازی
              </button>
              <button
                type="button"
                className={`text-xs px-2 py-1 border rounded ${
                  tab === "categories" ? "!bg-black !text-white" : ""
                }`}
                onClick={() => setTab("categories")}
              >
                دسته‌بندی‌ها
              </button>
              <button
                type="button"
                className={`text-xs px-2 py-1 border rounded ${
                  tab === "brands" ? "!bg-black !text-white" : ""
                }`}
                onClick={() => setTab("brands")}
              >
                برندها
              </button>
              <button
                type="button"
                className={`text-xs px-2 py-1 border rounded ${
                  tab === "stores" ? "!bg-black !text-white" : ""
                }`}
                onClick={() => setTab("stores")}
              >
                فروشگاه‌ها
              </button>

            </div>

            <div className="h-full overflow-y-auto scrollbar-hide">
              {tab === "games" && (
                <div className="flex flex-col gap-1">
                  {loadingGames && <p role="status" className="py-2 text-xs">در حال دریافت بازی‌ها…</p>}
                  {gamesError && <p role="status" className="py-2 text-xs">دریافت بازی‌ها انجام نشد.</p>}
                  {games?.data?.map(game => (
                    <Link key={game._id} href={gameUrl(game)} onClick={() => setIsOpen(false)}
                      className="flex items-center gap-2 rounded-lg p-1 text-sm hover:bg-pink-50">
                      {game.image && <Image src={game.image} alt="" width={36} height={36} unoptimized
                        className="h-9 w-9 shrink-0 rounded-md object-cover" />}
                      <bdi className="truncate">{game.title}</bdi>
                    </Link>
                  ))}
                  <Link href="/games" onClick={() => setIsOpen(false)}
                    className="flex items-center gap-2 justify-center rounded-lg bg-pink-50 p-2 text-sm font-semibold text-pink-700 hover:bg-pink-100">
                    <BiJoystick aria-hidden="true" className="h-6 w-6" />
                    آرشیو بازی‌ها
                  </Link>
                </div>
              )}
              {tab === "categories" && (
                <>
                  {categoriesLoading || !categories?.length ? (
                    <div className="flex flex-col gap-y-4">
                      {[1, 2, 3, 4, 5, 6].map((_, index) => (
                        <CategoryCard key={index} />
                      ))}
                    </div>
                  ) : (
                    <>
                      {categories.map((category) => (
                        <div
                          key={category?._id}
                          className="w-full flex flex-row items-start gap-x-2 p-2 border border-transparent hover:border-gray-400 rounded cursor-pointer"
                          onClick={() => {
                            router.push("/products?category=" + category?._id);
                            setIsOpen(false);
                          }}
                        >
                          <Image
                            src={category?.thumbnail?.url}
                            alt={category?.thumbnail?.public_id}
                            width={40}
                            height={40}
                            className="h-[40px] w-[40px] object-cover rounded"
                          />
                          <article className="whitespace-normal">
                            <h2 className="text-sm">{category?.title}</h2>
                            <p className="text-xs line-clamp-2">
                              {category?.description}
                            </p>
                            <span className="text-[10px] bg-purple-300/50 text-purple-500 border border-purple-500 px-1.5 rounded">
                              محصولات: {category?.products?.length}
                            </span>
                          </article>
                        </div>
                      ))}
                    </>
                  )}

                </>
              )}
              {tab === "brands" && (
                <>
                  {brandsLoading || !brands?.length ? (
                    <div className="flex flex-col gap-y-4">
                      {[1, 2, 3, 4, 5, 6].map((_, index) => (
                        <CategoryCard key={index} />
                      ))}
                    </div>
                  ) : (
                    <>
                      {brands.map((brand) => (
                        <div
                          key={brand?._id}
                          className="w-full flex flex-row items-start gap-x-2 p-2 border border-transparent hover:border-gray-400 rounded cursor-pointer"
                          onClick={() => {
                            router.push("/products?brand=" + brand?._id);
                            setIsOpen(false);
                          }}
                        >
                          <Image
                            src={brand?.logo?.url}
                            alt={brand?.title}
                            width={64}
                            height={40}
                            className="h-10 w-16 shrink-0 rounded bg-white p-1 object-contain"
                          />
                          <article className="whitespace-normal">
                            <h2 className="text-sm">{brand?.title}</h2>
                            <p className="text-xs line-clamp-2">
                              {brand?.description}
                            </p>
                            <span className="text-[10px] bg-purple-300/50 text-purple-500 border border-purple-500 px-1.5 rounded">
                              محصولات: {brand?.products?.length}
                            </span>
                          </article>
                        </div>
                      ))}
                    </>
                  )}

                </>
              )}
              {tab === "stores" && (
                <>
                  {storesLoading || !stores?.length ? (
                    <div className="flex flex-col gap-y-4">
                      {[1, 2, 3, 4, 5, 6].map((_, index) => (
                        <CategoryCard key={index} />
                      ))}
                    </div>
                  ) : (
                    <>
                      {stores.map((store) => (
                        <div
                          key={store?._id}
                          className="w-full flex flex-row items-start gap-x-2 p-2 border border-transparent hover:border-gray-400 rounded cursor-pointer"
                          onClick={() => {
                            router.push("/products?store=" + store?._id);
                            setIsOpen(false);
                          }}
                        >
                          <Image
                            src={store?.thumbnail?.url}
                            alt={store?.thumbnail?.public_id}
                            width={40}
                            height={40}
                            className="h-[40px] w-[40px] object-cover rounded"
                          />
                          <article className="whitespace-normal">
                            <h2 className="text-sm">{store?.title}</h2>
                            <p className="text-xs line-clamp-2">
                              {store?.description}
                            </p>
                            <span className="text-[10px] bg-purple-300/50 text-purple-500 border border-purple-500 px-1.5 rounded">
                              محصولات: {store?.products?.length}
                            </span>
                          </article>
                        </div>
                      ))}
                    </>
                  )}

                </>
              )}
            </div>
          </section>
        </OutsideClick>
      )}
    </>
  );
};

export default Categories;
