import { LoadState } from '@/components/load-state';
import { Row } from '@/components/row';
import { Body, Button, Card, Notice, Screen, Title } from '@/components/ui';
import { pickDocument } from '@/lib/pick';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import {
  DOCUMENT_LABELS,
  type DocumentKind,
  type KycOverview,
  requiredDocuments,
} from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

const HINTS: Record<DocumentKind, string> = {
  ghana_card_front: 'All four corners, no glare',
  ghana_card_back: 'All four corners, no glare',
  selfie: 'Face the camera, without hat or sunglasses',
  qualified_proof: 'A PDF or photo, up to 10 MB',
};

export default function PhotosScreen() {
  const router = useRouter();
  const { data: kyc, error: loadError, reload, replace } = useLoad<KycOverview>('me/kyc');
  const { busy, error, submit } = useSubmit();
  const [uploading, setUploading] = useState<DocumentKind | null>(null);

  const add = (kind: DocumentKind) =>
    submit(async () => {
      const file = await pickDocument(kind);
      if (!file) return;
      setUploading(kind);
      try {
        replace(await session.request<KycOverview>(`me/documents/${kind}`, { file }));
      } finally {
        setUploading(null);
      }
    });

  const uploaded = new Set(kyc?.documents.map(({ kind }) => kind));
  const kinds = requiredDocuments(kyc?.profile.investorType ?? null);
  return (
    <Screen>
      <Title>Photos</Title>
      <Body muted>Take them in good light, so that every word on the card can be read.</Body>
      {kyc ? (
        <Card>
          {kinds.map((kind) => (
            <Row
              key={kind}
              title={DOCUMENT_LABELS[kind]}
              detail={uploaded.has(kind) ? 'Uploaded. Tap to replace it.' : HINTS[kind]}
              icon={kind === 'qualified_proof' ? 'file' : 'camera'}
              done={uploaded.has(kind)}
              onPress={busy ? undefined : () => void add(kind)}
            >
              {uploading === kind && <ActivityIndicator accessibilityLabel="Uploading" />}
            </Row>
          ))}
        </Card>
      ) : (
        <LoadState error={loadError} retry={reload} />
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      {kinds.every((kind) => uploaded.has(kind)) && (
        <Button
          label="Done"
          busy={busy}
          onPress={() => {
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
