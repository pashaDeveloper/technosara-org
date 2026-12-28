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
import HomeMenu from "./HomeMenu";

export default function HomeContent({ slider, services }) {
  return (
    <>
      <Main>
        <main className="flex flex-col gap-y-20 w-full">
          <div className="flex flex-col gap-5 -mb-12">
            <div className="flex flex-col gap-3">
              <HomeMenu items={services} />
              <Banner1 initialConfig={slider} />
            </div>
            <HomeServices initialItems={services} />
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
