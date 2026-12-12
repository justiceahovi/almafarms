const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Accra',
});

/** Ghana time, whatever the computer is set to. */
export const formatDateTime = (iso: string): string => DATE_TIME.format(new Date(iso));

const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

/** For a day without a time, such as 2026-12-31. */
export const formatDay = (day: string): string => DAY.format(new Date(day));
