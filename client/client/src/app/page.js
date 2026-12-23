/**
 * Title: Write a program using JavaScript on Page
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
 * Date: 03, November 2023
 */

"use client";

import Banner1 from "@/components/home/Banner1";
import Container from "@/components/shared/Container";
import GameCatalog from "@/components/home/GameCatalog";
import Banner2 from "@/components/home/Banner2";
import ExpertChoice from "@/components/home/ExpertChoice";
import NewArrivals from "@/components/home/NewArrivals";
import AmazingDeals from "@/components/home/AmazingDeals";
import Trending from "@/components/home/Trending";
import Main from "@/components/shared/layouts/Main";
import HomeServices from "@/components/home/HomeServices";

export default function Home() {
  return (
    <>
      <Main>
        <main className="flex flex-col gap-y-20 w-full">
          <div className="flex flex-col gap-5 -mb-12">
            <Banner1 />
            <HomeServices />
          </div>
          <AmazingDeals />
          <Container className="-mt-12">
            <div data-games-panel className="-mx-4 border-y border-[#d5bed2] bg-[#f2eaf1] py-3 transition-colors duration-100 hover:border-[#7a316f] hover:bg-[#eee0ec] focus-within:border-[#7a316f] focus-within:bg-[#eee0ec] md:mx-0 md:rounded-2xl md:border md:p-5">
              <GameCatalog />
            </div>
          </Container>
          <NewArrivals />
          <Banner2 />
          <ExpertChoice />
          <Trending />
        </main>
      </Main>
    </>
  );
}
