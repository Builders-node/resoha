import { SkDashboard } from '@/components/Skeleton';

/** Кабінет покупця: меню й список збереженого, без плиток цифр. */
export default function AccountLoading() {
  return <SkDashboard nav={4} stats={false} />;
}
