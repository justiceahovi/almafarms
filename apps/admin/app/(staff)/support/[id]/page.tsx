import { type InvestorTicketDetail, TICKET_KIND_LABELS, ticketNumber } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fact, Facts } from '@/components/facts';
import { apiOrNotFound } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { STATUS } from '../labels';
import { AnswerForm } from './answer-form';
import styles from './support.module.css';

export const metadata: Metadata = { title: 'Support' };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ticket = await apiOrNotFound<InvestorTicketDetail>(
    `admin/support/${encodeURIComponent(id)}`,
  );
  const { status, investor, messages } = ticket;
  return (
    <>
      <div>
        <Link href={`/support?status=${status}`}>Back to support</Link>
        <h1>{ticket.subject}</h1>
        <p>
          <span className={`badge ${STATUS[status].tone}`}>{STATUS[status].label}</span>
        </p>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="card stack" aria-labelledby="messages">
            <h2 id="messages">Messages</h2>
            <ol className={styles.messages}>
              {messages.map((message) => (
                <li key={message.id} data-staff={message.fromStaff || undefined}>
                  <p>
                    <strong>{message.author}</strong>{' '}
                    <span className="muted">{formatDateTime(message.at)}</span>
                  </p>
                  <p className={styles.text}>{message.body}</p>
                </li>
              ))}
            </ol>
          </section>
          <AnswerForm
            id={ticket.id}
            seen={messages.at(-1)?.id ?? ''}
            canClose={status === 'answered'}
          />
        </div>
        <section className="card stack" aria-labelledby="investor">
          <h2 id="investor">Investor</h2>
          <Facts>
            <Fact name="Name">{investor.fullName}</Fact>
            <Fact name="Phone">{investor.phone}</Fact>
            <Fact name="Email">{investor.email}</Fact>
            <Fact name="Deposit reference">
              {investor.depositReference ?? 'None, identity not approved yet'}
            </Fact>
            <Fact name="Kind">{TICKET_KIND_LABELS[ticket.kind]}</Fact>
            <Fact name="Number">{ticketNumber(ticket.number)}</Fact>
            <Fact name="Sent">{formatDateTime(ticket.createdAt)}</Fact>
          </Facts>
          {investor.depositReference && (
            <Link href={`/investments?q=${encodeURIComponent(investor.depositReference)}`}>
              Investments of this investor
            </Link>
          )}
        </section>
      </div>
    </>
  );
}
