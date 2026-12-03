import { SkPanel } from '@/components/Skeleton';

/** Профіль: шапка з фото й рядки «Personal info». */
export default function ProfileLoading() {
  return (
    <div className="wrap dash dash--solo" role="status" aria-busy="true" aria-label="Loading">
      <div>
        <SkPanel n={1} title={false} />
        <div style={{ height: 12 }} />
        <SkPanel n={5} />
      </div>
    </div>
  );
}
