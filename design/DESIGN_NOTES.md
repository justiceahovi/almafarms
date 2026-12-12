# Almafarms design notes (v0.1)

12 Dec 2026 · First design direction for the investor app and the staff admin.

**Tokens:** `design/tokens.json` · **Logo files:** `design/assets/mark.png` (mark only, transparent), `design/assets/lockup-dark.png` (mark and white wordmark, for dark backgrounds)

## Direction: "Field ledger"

Calm, plain and exact about money. The brand green does the work; there are no gradients, photos or decoration in the UI. Investors are trusting the company with up to GHS 100,000, so the design should feel like a careful bank statement, not a marketing site.

Three principles:

1. **Money is never ambiguous.** Available balance, pending deposits and invested amounts are always shown separately. A pending deposit never looks like spendable balance.
2. **Show the rule before it bites.** The GHS 100,000 cycle cap, the 10% income limit and KYC status are visible before the investor taps, and buttons that would break a rule are disabled with a reason.
3. **Two people, every time.** The admin shows who recorded and who confirmed each deposit, and a staff member cannot confirm their own entry.

## Colour

| Token | Hex | Use |
| --- | --- | --- |
| Forest 900 | #0B3D24 | Headings, balance card, admin side menu |
| Forest 700 | #0B6B3A | Primary buttons, links, active states |
| Leaf 500 | #3AAE49 | Fills only (progress, highlights). Not for text on white: contrast is too low |
| Leaf 50 | #E5F3E6 | Tints, "Credited" and "Active" chips |
| Ink | #13221A | Body text |
| Muted | #5B6B61 | Secondary text (passes 4.5:1 on the ground colour) |
| Ground | #F6F7F2 | App background |
| Line | #DDE3DC | Borders and dividers |
| Amber 700 / 50 | #A15C07 / #FDF0DC | Pending, warnings, risk notices |
| Red 700 | #B42318 | Errors, reject |
| Blue 700 | #1E4FB8 | Info (rarely needed) |

## Type

- **Montserrat** (600 to 800) for display numbers and titles. It is close to the logo wordmark.
- **Inter** for everything else. All money uses tabular figures so columns line up.
- Scale: Display 32/38, Title 22/28, Heading 17/24, Body 16/24, Small 14/20, Caption 12/16.
- Both fonts are free (Google Fonts) and load in Expo with `expo-font` and in Next.js with `next/font`.

## Shape and spacing

4-point spacing (4, 8, 12, 16, 24, 32, 48). Radius 10 on buttons and inputs, 14 on cards, full on chips. Touch targets are at least 48 px tall.

## Screens drawn so far

**Investor app (390 × 844):**

1. Welcome and sign-up: phone, email, terms, then SMS code
2. Verify identity: status after submitting, with the four steps and "in review"
3. Home: available balance, pending deposit, invested this cycle, cycle limit meter, investments, latest report
4. Add money: personal reference ALM-000123 with copy button, bank details, receipt upload, deposit history
5. Choose plans (interactive): add or remove each plan with steppers; plans that don't fit the balance are disabled with a reason
6. Review and sign: one agreement per plan, summary, terms, risk notice, typed-name signature, then SMS code
7. Portfolio: investments per cycle with agreement PDFs; earnings shown as "waiting for the board"

**Staff admin (1440 wide, works down to tablet):**

1. Deposits queue: totals, status tabs (awaiting, unmatched, confirmed, rejected), table with "Review" or "You recorded this"
2. Confirm a deposit: what was recorded, history, investor balance before and after, cap and 10% limit, a three-point check, confirm or reject

## Guesses to confirm

1. The colours are sampled from the logo image. No brand guide was found in the docs. Does AlmaCarmen have official hex values or a font?
2. Montserrat is a close match to the wordmark, not the confirmed logo font.
3. Bank name, account number and branch are placeholders until management picks the receiving account.
4. No return figures appear anywhere until the board and legal approve them. Plan cards show the amount only.
5. The bottom tabs follow the spec (Home, Invest, Portfolio, Reports, Profile). "Add money" sits on Home, not as its own tab.
6. Sample names and amounts in the mockups (Ama Mensah, staff names, totals) are made up for illustration.

## Next design steps

- Remaining investor screens: sign-in and biometrics, profile and investor type, Ghana Card capture, notifications, reports, support, profile and security.
- Empty, error and loading states (for example a rejected KYC, a deposit rejected by staff, a cycle that is closed or full).
- Admin: dashboard, KYC review, record deposit form, unmatched queue, investors, plans and cycles.
- A dark mode check and a large-text check (Android font scale 1.3).
