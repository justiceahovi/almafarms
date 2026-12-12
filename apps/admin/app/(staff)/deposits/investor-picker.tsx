'use client';

import type { InvestorSummary } from '@almafarms/shared';
import { useEffect, useState } from 'react';
import { searchInvestors } from './actions';
import styles from './deposits.module.css';

interface PickerProps {
  value: InvestorSummary | null;
  onChange: (investor: InvestorSummary | null) => void;
}

export function InvestorPicker({ value, onChange }: PickerProps) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; investors: InvestorSummary[] }>();

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void searchInvestors(query).then((investors) => {
        if (current) setFound({ query, investors });
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  if (value) {
    return (
      <div className={styles.picked}>
        <p>
          <strong>{value.fullName}</strong>
          <br />
          <span className="muted">
            {value.depositReference} · {value.phone}
          </span>
        </p>
        <button
          type="button"
          className="button secondary small"
          onClick={() => {
            onChange(null);
          }}
        >
          Change
        </button>
      </div>
    );
  }
  return (
    <div className="stack">
      <label className="field">
        Find the investor
        <input
          type="search"
          value={query}
          placeholder="Deposit reference, name or phone"
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          onKeyDown={(event) => {
            // Enter would otherwise send the form around it.
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
      </label>
      <ul className={styles.results} aria-live="polite">
        {found?.investors.map((investor) => (
          <li key={investor.id}>
            <button
              type="button"
              onClick={() => {
                onChange(investor);
              }}
            >
              <strong>{investor.fullName}</strong>
              <span className="muted">
                {investor.depositReference} · {investor.phone}
              </span>
            </button>
          </li>
        ))}
        {found && found.query.trim().length >= 2 && found.investors.length === 0 && (
          <li className="muted">
            Nobody found. Only investors with a verified identity can send money.
          </li>
        )}
      </ul>
    </div>
  );
}
