import { LoadState } from '@/components/load-state';
import { Body, Button, Card, Notice, Screen, Title } from '@/components/ui';
import { formatDay } from '@/lib/input';
import { openFile } from '@/lib/open-file';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import type { ReportDetail } from '@almafarms/shared';
import { useLocalSearchParams } from 'expo-router';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `me/reports/${encodeURIComponent(id)}`;
  const { data, error: loadError, reload } = useLoad<ReportDetail>(path);
  const { busy, error, submit } = useSubmit();
  if (!data) {
    return (
      <Screen>
        <LoadState error={loadError} retry={reload} />
      </Screen>
    );
  }
  return (
    <Screen onRefresh={reload}>
      <Title>{data.title}</Title>
      <Body muted>
        {data.cycleName}, {formatDay(data.publishedAt)}
      </Body>
      <Card>
        <Body>{data.body}</Body>
      </Card>
      {error && <Notice tone="bad">{error}</Notice>}
      {data.hasPdf && (
        <Button
          label="Open the full report (PDF)"
          busy={busy}
          onPress={() => void submit(() => openFile(`${path}/pdf`))}
        />
      )}
    </Screen>
  );
}
