import { formatDay } from '@/lib/input';
import type { Report } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { Row } from './row';

export function ReportRows({ reports }: { reports: Report[] }) {
  const router = useRouter();
  return reports.map(({ id, title, cycleName, publishedAt }) => (
    <Row
      key={id}
      title={title}
      detail={`${cycleName}, ${formatDay(publishedAt)}`}
      icon="file"
      onPress={() => {
        router.push({ pathname: '/report/[id]', params: { id } });
      }}
    />
  ));
}
