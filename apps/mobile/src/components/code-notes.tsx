import type { CodeSent } from '@almafarms/shared';
import { Body, Notice } from './ui';

/** Where the code went. With no SMS provider, as in development, it shows the code itself. */
export function CodeNotes({ sent, phone, certain }: CodeNotesProps) {
  return (
    <>
      <Body muted>
        {certain
          ? `We sent a code to ${phone}. It works for 10 minutes.`
          : `If ${phone} has an account, a code is on its way. It works for 10 minutes.`}
      </Body>
      {sent.devCode && <Notice tone="warn">Test mode, no SMS sent. Code: {sent.devCode}</Notice>}
    </>
  );
}

interface CodeNotesProps {
  sent: CodeSent;
  phone: string;
  certain: boolean;
}
