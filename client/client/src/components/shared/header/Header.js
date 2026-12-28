/**
 * Title: Write a program using JavaScript on Header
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
 * Date: 17, October 2023
 */

"use client";

import React from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import effects from "../Shine.module.css";
import Container from "../Container";
import Image from "next/image";
import Categories from "./Categories";
import { MobileMenu } from "../../home/HomeMenu";
import Auth from "./Auth";
import SearchFilter from "./SearchFilter";
import MyCart from "./MyCart";

const Header = () => {
  const pathname = usePathname();
  if (/^\/(auth|dashboard|unauthorized)(\/|$)/.test(pathname)) return null;
  return (
    <Container className="">
      <nav data-home-header="" className="rounded-xl py-2 md:px-4 flex flex-row flex-wrap items-center gap-y-1 justify-between">
        <div className="flex flex-row gap-x-1 md:gap-x-4 items-center relative">
          <Link href="/" className={`${effects.shine} order-2 shrink-0 md:order-none`}>
            <Image
              src="/logo.card.webp"
              alt="نشان فروشگاه"
              width={180}
              height={40}
              className="block h-12 w-[clamp(96px,31vw,128px)] object-contain md:w-32"
            />
          </Link>

          <div className="hidden md:block border-l h-7 rounded" />

          <MobileMenu />
          <div className="hidden md:block">
            <Categories />
          </div>
        </div>
        <div className="flex flex-row items-center gap-x-0 min-[360px]:gap-x-2 relative">
          <SearchFilter />
          <Auth />
          <MyCart />
        </div>
      </nav>
    </Container>
  );
};

export default Header;
