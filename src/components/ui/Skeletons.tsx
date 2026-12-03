export function BaDashboardSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex items-center justify-between">
        <div className="grid gap-2">
          <div className="rd-skeleton h-3 w-28" />
          <div className="rd-skeleton h-7 w-40" />
          <div className="rd-skeleton h-3 w-36" />
        </div>
        <div className="rd-skeleton h-6 w-20 rounded-full" />
      </div>
      <div className="rd-skeleton h-28 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rd-skeleton h-24 rounded-xl" />
        <div className="rd-skeleton h-24 rounded-xl" />
      </div>
      <div className="rd-skeleton h-12 rounded-xl" />
      <div className="rd-skeleton h-40 rounded-2xl mt-2" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="grid gap-2.5 py-2" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="rd-skeleton h-11 w-full" />
      ))}
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div className="grid gap-5" aria-busy="true" aria-label="Loading admin overview">
      <div className="rd-metrics4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="rd-skeleton h-28 rounded-xl" />
        ))}
      </div>
      <div className="rd-split">
        <div className="rd-skeleton h-56 rounded-2xl" />
        <div className="rd-skeleton h-56 rounded-2xl" />
      </div>
      <div className="rd-skeleton h-64 rounded-2xl" />
    </div>
  );
}
