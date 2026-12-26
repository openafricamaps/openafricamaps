export interface TimeZoneInfo {
  /** IANA name, e.g. `Africa/Bamako`. */
  timeZone: string;
  /** Name to show, in the language asked. */
  name: string;
  utcOffsetMinutes: number;
  /** Local date and time, with its offset. */
  localTime: string;
}

/** Offset and local time of an IANA zone at a given moment. */
export function timeZoneAt(
  timeZone: string,
  at: Date,
  language: string,
): TimeZoneInfo {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(at)
      .map(({ type, value }) => [type, value]),
  );
  const local = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
  const seconds = Math.floor(at.getTime() / 1000);
  const utcOffsetMinutes = Math.round(
    (Date.parse(`${local}Z`) / 1000 - seconds) / 60,
  );
  const offset = Math.abs(utcOffsetMinutes);
  const two = (value: number) => String(value).padStart(2, '0');

  return {
    timeZone,
    name:
      new Intl.DateTimeFormat(language, { timeZone, timeZoneName: 'long' })
        .formatToParts(at)
        .find(({ type }) => type === 'timeZoneName')?.value ?? timeZone,
    utcOffsetMinutes,
    localTime: `${local}${utcOffsetMinutes < 0 ? '-' : '+'}${two(Math.floor(offset / 60))}:${two(offset % 60)}`,
  };
}
