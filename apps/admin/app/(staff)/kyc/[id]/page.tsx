import {
  DOCUMENT_LABELS,
  INVESTOR_TYPE_LABELS,
  type KycCase,
  SOURCE_OF_FUNDS_LABELS,
  ageOn,
  formatGhs,
} from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ApiFailure, api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { RESULT, STATUS } from '../labels';
import styles from './case.module.css';
import { ReviewForm } from './review-form';

export const metadata: Metadata = { title: 'Identity check' };

const CHECK_LABELS: Record<string, string> = {
  idNumber: 'Card number is real',
  faceMatch: 'Selfie matches the card',
  liveness: 'Selfie is of a live person',
};

async function load(id: string): Promise<KycCase> {
  try {
    return await api<KycCase>(`admin/kyc/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiFailure && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

export default async function KycCasePage({ params }: { params: Promise<{ id: string }> }) {
  const kyc = await load((await params).id);
  const { profile } = kyc;
  const open = kyc.latest && (kyc.status === 'pending' || kyc.status === 'approved');
  return (
    <>
      <div>
        <Link href={`/kyc?status=${kyc.status}`}>Back to the list</Link>
        <h1>{kyc.fullName}</h1>
        <p>
          <span className={`badge ${STATUS[kyc.status].tone}`}>{STATUS[kyc.status].label}</span>{' '}
          <span className="muted">Sent {formatDateTime(kyc.submittedAt)}</span>
        </p>
      </div>
      {!kyc.latest && (
        <p className="notice warn">
          The investor has sent a newer case. The details below may have changed since this one.
        </p>
      )}
      {kyc.provider === 'test' && (
        <p className="notice warn">Test mode: the provider’s result is made up.</p>
      )}
      {kyc.reviewedAt && (
        <p className="notice">
          Decided by {kyc.reviewedBy} on {formatDateTime(kyc.reviewedAt)}.
          {kyc.reason && <> Reason: {kyc.reason}</>}
          {kyc.status === 'approved' && <> Deposit reference: {kyc.depositReference}</>}
        </p>
      )}

      <section className="card stack" aria-labelledby="photos">
        <h2 id="photos">Compare the photos</h2>
        <ul className={styles.photos}>
          {kyc.documents.map((document) => (
            <li key={document.id}>
              <a href={`/documents/${document.link}`} target="_blank" rel="noreferrer">
                {document.contentType.startsWith('image/') ? (
                  // Private and shown once, so it must not go through the image optimiser's cache.
                  <img src={`/documents/${document.link}`} alt={DOCUMENT_LABELS[document.kind]} />
                ) : (
                  <span className={styles.file}>Download PDF</span>
                )}
                {DOCUMENT_LABELS[document.kind]}
              </a>
            </li>
          ))}
        </ul>
        <p className="muted">
          Opening this page and these files is logged. Links stop working after 5 minutes. Reload
          the page for new ones.
        </p>
      </section>

      <div className={styles.columns}>
        <section className="card stack" aria-labelledby="result">
          <h2 id="result">Provider’s result</h2>
          <p>
            <span className={`badge ${RESULT[kyc.result].tone}`}>{RESULT[kyc.result].label}</span>
          </p>
          <dl className={styles.facts}>
            {Object.entries(kyc.checks).map(([name, passed]) => (
              <Fact key={name} name={CHECK_LABELS[name] ?? name}>
                {passed ? 'Yes' : <strong>No</strong>}
              </Fact>
            ))}
            <Fact name="Ghana Card">{kyc.ghanaCardNumber}</Fact>
            <Fact name="Card used by another investor">
              {kyc.duplicateCard ? <strong>Yes</strong> : 'No'}
            </Fact>
          </dl>
        </section>
        <section className="card stack" aria-labelledby="person">
          <h2 id="person">Person</h2>
          <dl className={styles.facts}>
            <Fact name="Full name">{profile.fullName}</Fact>
            <Fact name="Date of birth">
              {profile.dateOfBirth && `${profile.dateOfBirth} (age ${ageOn(profile.dateOfBirth)})`}
            </Fact>
            <Fact name="Phone">{kyc.phone}</Fact>
            <Fact name="Email">{kyc.email}</Fact>
            <Fact name="Address">{profile.address}</Fact>
            <Fact name="Occupation">{profile.occupation}</Fact>
            <Fact name="Next of kin">
              {profile.nextOfKinName} ({profile.nextOfKinRelationship}), {profile.nextOfKinPhone}
            </Fact>
          </dl>
        </section>
        <section className="card stack" aria-labelledby="money">
          <h2 id="money">Money</h2>
          <dl className={styles.facts}>
            <Fact name="Investor type">{INVESTOR_TYPE_LABELS[kyc.investorType]}</Fact>
            <Fact name="Yearly income">{formatGhs(profile.annualIncomePesewas ?? 0)}</Fact>
            <Fact name="Other crowdfunding, last 12 months">
              {formatGhs(profile.otherCrowdfundingPesewas ?? 0)}
            </Fact>
            <Fact name="Source of funds">
              {profile.sourceOfFunds && SOURCE_OF_FUNDS_LABELS[profile.sourceOfFunds]}
            </Fact>
          </dl>
          {kyc.investorType === 'qualified' && (
            <p className="muted">
              Approving also accepts the proof of qualified status, which lifts the 10% income
              limit.
            </p>
          )}
        </section>
      </div>
      {open && <ReviewForm key={kyc.status} kyc={kyc} />}
    </>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
