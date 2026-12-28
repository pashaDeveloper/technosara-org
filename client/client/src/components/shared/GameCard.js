import ProgressiveGameImage from "../games/details/ProgressiveGameImage";
import { gameImage } from "../games/details/gameDetailMedia";
import CardLink from "./CardLink";
import StarRating from "./StarRating";
import { gameUrl } from "@/libs/gameUrl";

export default function GameCard({ game, compact = false, priority = false }) {
  const className = `flex min-w-0 flex-col gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 ${compact ? "w-44 shrink-0 snap-start md:w-56" : ""}`;
  const image = gameImage(game.image || game.cover_media_id, game.cover_media_id?.thumbnail_url, game);
  const score = typeof game.rating === "number" ? game.rating : game.rating?.mean;
  const content = (
    <>
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-gray-100">
        {image.src ? <ProgressiveGameImage {...image} card alt="" fill priority={priority} loading={priority ? "eager" : "lazy"} /> : <div aria-hidden="true" className="absolute inset-0 bg-gray-200 motion-safe:animate-pulse" />}
        {Number.isFinite(score) && score > 0 && (
          <div className="absolute bottom-2 left-2 flex rounded-md bg-black/75 px-2 py-1">
            <StarRating rating={score * 5} />
          </div>
        )}
      </div>
      <h3 title={game.title} dir="auto" className="truncate text-left text-sm font-bold md:text-base">{game.title}</h3>
    </>
  );
  return game._id
    ? <CardLink href={gameUrl(game)} className={`relative ${className}`}>{content}</CardLink>
    : <div className={className}>{content}</div>;
}
