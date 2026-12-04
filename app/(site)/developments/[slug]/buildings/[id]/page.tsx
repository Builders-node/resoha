import { redirect } from 'next/navigation';
import { developmentContext } from '@/lib/developmentPage';

type Props = { params: Promise<{ slug: string; id: string }> };

/** Стара адреса окремої сторінки дому: тепер дім вибирається на вкладці Construction, як у LUN */
export default async function BuildingPage({ params }: Props) {
  const { slug, id } = await params;
  const { base } = await developmentContext(slug);
  redirect(`${base}/construction?building=${encodeURIComponent(id)}#construction`);
}
