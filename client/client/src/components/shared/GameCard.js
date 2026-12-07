import Image from "next/image";
import Link from "next/link";
import StarRating from "./StarRating";

export default function GameCard({ game, compact = false }) {
  const className = `flex min-w-0 flex-col gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 ${compact ? "w-44 shrink-0 snap-start md:w-56" : ""}`;
  const score = typeof game.rating === "number" ? game.rating : game.rating?.mean;
  const slug = game.slug || game.title?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "game";
  const content = (
    <>
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-gray-100">
        {game.image ? <Image src={game.image} alt="" fill unoptimized className="object-cover" /> : <div aria-hidden="true" className="absolute inset-0 bg-gray-200 motion-safe:animate-pulse" />}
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
    ? <Link href={`/game/${encodeURIComponent(slug)}/${encodeURIComponent(game._id)}`} className={className}>{content}</Link>
    : <div className={className}>{content}</div>;
}
