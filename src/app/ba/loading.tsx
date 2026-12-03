import { BaDashboardSkeleton } from '@/components/ui/Skeletons';

export default function BaLoading() {
  return (
    <div className="rd-mobile">
      <div className="rd-mobile-top" />
      <main className="rd-mobile-main">
        <BaDashboardSkeleton />
      </main>
    </div>
  );
}
