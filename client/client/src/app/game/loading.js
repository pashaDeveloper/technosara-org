"use client";

import Main from "@/components/shared/layouts/Main";
import { CardProgress } from "@/components/shared/CardLink";
import GameDetailSkeleton from "./GameDetailSkeleton";
import "./game-detail.css";

export default function GameLoading() {
  return (
    <Main>
      <CardProgress />
      <GameDetailSkeleton loading />
    </Main>
  );
}
