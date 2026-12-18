export default function GameDetailSkeleton({ loading }) {
  return (
    <main className="game-detail" aria-busy={loading} aria-label="جزئیات بازی" dir="rtl">
      <div className="edge-game-body" aria-hidden="true">
        <div className="edge-hero-art edge-loading-block" />
        <div className="edge-heading edge-heading-with-poster">
          <div className="edge-heading-copy">
            <div className="edge-breadcrumb edge-loading-block h-7 w-36" />
            <div className="edge-heading-info grid w-full max-w-sm gap-3 py-3">
              <div className="edge-loading-block h-10 w-full rounded-lg" />
              <div className="edge-loading-block h-5 w-2/3 rounded" />
            </div>
          </div>
          <div className="edge-detail-poster edge-loading-block" />
        </div>
        <div className="edge-slideshow">
          {[0, 1, 2].map((index) => <div key={index} className="edge-slide edge-loading-block" />)}
        </div>
        <div className="grid gap-3 py-6">
          <div className="edge-loading-block h-8 w-1/3 rounded" />
          <div className="edge-loading-block h-4 w-full rounded" />
          <div className="edge-loading-block h-4 w-3/4 rounded" />
        </div>
      </div>
    </main>
  );
}
