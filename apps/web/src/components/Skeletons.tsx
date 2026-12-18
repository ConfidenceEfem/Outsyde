export function SliderSkeleton() {
  return <div aria-hidden="true" className="h-[290px] animate-pulse rounded-2xl bg-raised motion-reduce:animate-none sm:h-[380px]" />;
}

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading events"
      className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse motion-reduce:animate-none">
          <div className="aspect-[4/5] rounded-xl bg-raised" />
          <div className="mt-3 h-3 w-3/4 rounded bg-raised" />
          <div className="mt-2 h-3 w-1/2 rounded bg-raised" />
        </div>
      ))}
    </div>
  );
}