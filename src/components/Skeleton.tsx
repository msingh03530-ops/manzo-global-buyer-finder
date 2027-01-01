interface BarProps {
  className?: string;
}

function Bar({ className = '' }: BarProps) {
  return <div className={`animate-pulse rounded-lg bg-slate-300/50 ${className}`} />;
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`glass rounded-2xl p-5 ${className}`}>{children}</div>;
}

/** Wide card with a leading square, matching company/estimate/queue/reply rows. */
export function CardRowSkeleton({ className = '' }: { className?: string }) {
  return (
    <Card className={className}>
      <div className="flex items-start gap-3">
        <div className="animate-pulse w-10 h-10 rounded-xl bg-slate-300/50 shrink-0" />
        <div className="flex-1 flex flex-col gap-2">
          <Bar className="h-3.5 w-1/3" />
          <Bar className="h-3 w-1/2" />
          <Bar className="h-3 w-2/3" />
        </div>
        <Bar className="h-3.5 w-16 shrink-0" />
      </div>
      <div className="flex gap-2 mt-4">
        <Bar className="h-8 w-24 rounded-xl" />
        <Bar className="h-8 w-28 rounded-xl" />
        <Bar className="h-8 w-20 rounded-xl" />
      </div>
    </Card>
  );
}

/** Company-card grid placeholder, matching the discover results grid. */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i}>
          <div className="flex items-start gap-3">
            <div className="animate-pulse w-11 h-11 rounded-xl bg-slate-300/50 shrink-0" />
            <div className="flex-1 flex flex-col gap-2">
              <Bar className="h-4 w-3/4" />
              <Bar className="h-3 w-1/2" />
            </div>
          </div>
          <div className="flex flex-col gap-2 mt-4">
            <Bar className="h-3 w-full" />
            <Bar className="h-3 w-5/6" />
          </div>
          <div className="flex gap-2 mt-4">
            <Bar className="h-8 flex-1 rounded-xl" />
            <Bar className="h-8 flex-1 rounded-xl" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Catalog section placeholder: header strip plus product rows. */
export function CatalogSkeleton({ sections = 2 }: { sections?: number }) {
  return (
    <div className="flex flex-col gap-5">
      {Array.from({ length: sections }, (_, s) => (
        <div key={s} className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-gray-50/60">
            <div className="animate-pulse w-8 h-8 rounded-lg bg-slate-300/50 shrink-0" />
            <div className="flex-1 flex flex-col gap-2">
              <Bar className="h-4 w-40" />
              <Bar className="h-3 w-56" />
            </div>
          </div>
          <div className="px-5 py-4 flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 py-1">
                <div className="animate-pulse w-10 h-10 rounded-lg bg-slate-300/50 shrink-0" />
                <div className="flex-1 flex flex-col gap-1.5">
                  <Bar className="h-3.5 w-1/3" />
                  <Bar className="h-3 w-1/2" />
                </div>
                <Bar className="h-3.5 w-14 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
