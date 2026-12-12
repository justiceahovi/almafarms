const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Accra',
});

/** Ghana time, whatever the computer is set to. */
export const formatDateTime = (iso: string): string => DATE_TIME.format(new Date(iso));
