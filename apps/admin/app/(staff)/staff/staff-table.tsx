'use client';

import {
  ROLE_LABELS,
  STAFF_ROLES,
  type StaffInvite,
  type StaffMember,
  type UserStatus,
  staffRoleSchema,
} from '@almafarms/shared';
import { useActionState, useState, useTransition } from 'react';
import { formatDateTime } from '@/lib/format';
import { type StaffResult, inviteStaff, resetAccess, updateStaff } from './actions';
import styles from './staff.module.css';

const STATUS: Record<UserStatus, { label: string; tone: string }> = {
  active: { label: 'Active', tone: '' },
  invited: { label: 'Invited', tone: 'warn' },
  suspended: { label: 'Suspended', tone: 'bad' },
};

const roleOptions = STAFF_ROLES.map((role) => (
  <option key={role} value={role}>
    {ROLE_LABELS[role]}
  </option>
));

export function StaffTable({ members, ownId }: { members: StaffMember[]; ownId: string }) {
  const [result, setResult] = useState<StaffResult>({});
  const [busy, startTransition] = useTransition();
  const run = (work: () => Promise<StaffResult>) => {
    startTransition(async () => {
      setResult(await work());
    });
  };

  return (
    <>
      <InviteForm onResult={setResult} />
      {result.error && (
        <p className="notice bad" role="alert">
          {result.error}
        </p>
      )}
      {result.invite && <InviteLink key={result.invite.token} invite={result.invite} />}
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Last sign-in</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.name}</strong>
                  <br />
                  <span className="muted">{member.email}</span>
                </td>
                <td>
                  {member.id === ownId ? (
                    ROLE_LABELS[member.role]
                  ) : (
                    <select
                      aria-label={`Role of ${member.name ?? member.email}`}
                      value={member.role}
                      disabled={busy}
                      onChange={(event) => {
                        const role = staffRoleSchema.parse(event.target.value);
                        const question = `Change ${member.name ?? member.email} to ${ROLE_LABELS[role]}?`;
                        if (confirm(question)) run(() => updateStaff(member.id, { role }));
                      }}
                    >
                      {roleOptions}
                    </select>
                  )}
                </td>
                <td>
                  <span className={`badge ${STATUS[member.status].tone}`}>
                    {STATUS[member.status].label}
                  </span>
                </td>
                <td>{member.lastSignInAt ? formatDateTime(member.lastSignInAt) : 'Never'}</td>
                <td>
                  {member.id === ownId ? (
                    <span className="muted">This is you</span>
                  ) : (
                    <Actions member={member} busy={busy} run={run} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Actions({
  member,
  busy,
  run,
}: {
  member: StaffMember;
  busy: boolean;
  run: (work: () => Promise<StaffResult>) => void;
}) {
  const name = member.name ?? member.email;
  const ask = (question: string, work: () => Promise<StaffResult>) => () => {
    if (confirm(question)) run(work);
  };
  return (
    <div className={styles.actions}>
      <button
        className="button secondary small"
        disabled={busy}
        onClick={ask(
          member.status === 'invited'
            ? `Make a new invite link for ${name}? The old link stops working.`
            : `Reset access for ${name}? This signs them out and removes their password and authenticator. They need the new link to get back in.`,
          () => resetAccess(member.id),
        )}
      >
        {member.status === 'invited' ? 'New link' : 'Reset access'}
      </button>
      {member.status === 'suspended' ? (
        <button
          className="button secondary small"
          disabled={busy}
          onClick={ask(`Let ${name} sign in again?`, () =>
            updateStaff(member.id, { status: 'active' }),
          )}
        >
          Reactivate
        </button>
      ) : (
        <button
          className="button secondary small"
          disabled={busy}
          onClick={ask(`Suspend ${name}? They are signed out straight away.`, () =>
            updateStaff(member.id, { status: 'suspended' }),
          )}
        >
          Suspend
        </button>
      )}
    </div>
  );
}

function InviteForm({ onResult }: { onResult: (result: StaffResult) => void }) {
  const [, submit, busy] = useActionState(async (previous: StaffResult, form: FormData) => {
    const result = await inviteStaff(previous, form);
    onResult(result);
    return result;
  }, {});
  return (
    <form action={submit} className={`card ${styles.invite}`}>
      <label className="field">
        Full name
        <input name="name" minLength={2} maxLength={100} required />
      </label>
      <label className="field">
        Work email
        <input name="email" type="email" required />
      </label>
      <label className="field">
        Role
        <select name="role" defaultValue="ops">
          {roleOptions}
        </select>
      </label>
      <button className="button" disabled={busy}>
        {busy ? 'Inviting…' : 'Invite'}
      </button>
    </form>
  );
}

/** Shown once. The server keeps only a hash, so it cannot show the link again. */
function InviteLink({ invite }: { invite: StaffInvite }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/invite#${invite.token}`;
  return (
    <section className="notice stack" role="status">
      <p>
        <strong>Send this link to {invite.member.name} yourself.</strong> It works once, until{' '}
        {formatDateTime(invite.expiresAt)}. You will not see it again after you leave this page.
      </p>
      <div className={styles.link}>
        <input
          readOnly
          value={link}
          aria-label="Invite link"
          onFocus={(event) => {
            event.target.select();
          }}
        />
        <button
          className="button"
          onClick={() => {
            void navigator.clipboard.writeText(link).then(() => {
              setCopied(true);
            });
          }}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </section>
  );
}
