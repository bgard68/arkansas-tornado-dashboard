// Shared vocabulary: rating labels and how numbers, dates and times are written.
// Pure code, no DOM. Attaches to globalThis.TornadoCore so Node tests can import it.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const UNKNOWN_EF = -1;
  const EF_LEVELS = [UNKNOWN_EF, 0, 1, 2, 3, 4, 5];
  const STRONG_EF = 2;
  const EF_SCALE_START = '2007-02-01';
  const HOUR_MS = 60 * 60 * 1000;
  const DAY_MS = 24 * HOUR_MS;
  const CST_OFFSET_MS = 6 * HOUR_MS; // the data uses CST all year, with no daylight time
  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  // Forecast offices that cover the seven states.
  const NWS_OFFICES = {
    AMA: 'Amarillo', BRO: 'Brownsville', CRP: 'Corpus Christi', DVN: 'Quad Cities', EAX: 'Kansas City', EPZ: 'El Paso',
    EWX: 'Austin/San Antonio', FWD: 'Fort Worth', HGX: 'Houston', HUN: 'Huntsville', JAN: 'Jackson', LCH: 'Lake Charles',
    LIX: 'New Orleans', LSX: 'St. Louis', LUB: 'Lubbock', LZK: 'Little Rock', MAF: 'Midland', MEG: 'Memphis',
    MOB: 'Mobile', MRX: 'Morristown', OHX: 'Nashville', OUN: 'Norman', PAH: 'Paducah', SGF: 'Springfield',
    SHV: 'Shreveport', SJT: 'San Angelo', TSA: 'Tulsa',
  };

  const integerFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const decimalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

  const efLabel = (ef) => (ef === UNKNOWN_EF ? 'Unknown' : `EF${ef}`);
  /** The rating as it was given at the time: the EF scale replaced the F scale on Feb 1, 2007. */
  const ratingLabel = (ef, date) => (ef === UNKNOWN_EF || date >= EF_SCALE_START ? efLabel(ef) : `F${ef}`);

  const formatNumber = (value) => integerFormat.format(value);
  const plural = (count, one, many = `${one}s`) => `${formatNumber(count)} ${count === 1 ? one : many}`;
  const monthName = (month) => MONTHS[month - 1];
  const shortMonth = (month) => MONTHS[month - 1].slice(0, 3);

  /** "NWS Little Rock" for LZK. An unlisted code is shown as it is. */
  const officeName = (code) => `NWS ${NWS_OFFICES[code] ?? code}`;

  // A size that was never measured is 0 or null.
  const formatLength = (miles) => (miles > 0 ? `${decimalFormat.format(miles)} mi` : 'Not recorded');
  const formatWidth = (yards) => (yards > 0 ? `${formatNumber(yards)} yd` : 'Not recorded');

  function formatDate(isoDate) {
    const [year, month, day] = isoDate.split('-').map(Number);
    return `${shortMonth(month)} ${day}, ${year}`;
  }

  function formatClock(hours, minutes) {
    const suffix = hours < 12 ? 'AM' : 'PM';
    return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
  }

  /** Tornado times are already CST ("HH:MM", 24 hour). */
  function formatTime(time) {
    if (time === null) return 'Time not recorded';
    const [hours, minutes] = time.split(':').map(Number);
    return `${formatClock(hours, minutes)} CST`;
  }

  /** A CST date and time as a UTC instant in milliseconds. */
  const cstToInstant = (isoDate, time = '00:00') => Date.parse(`${isoDate}T${time}:00Z`) + CST_OFFSET_MS;

  /** Splits a UTC instant into its CST date and clock text. */
  function cstParts(isoUtc) {
    const shifted = new Date(Date.parse(isoUtc) - CST_OFFSET_MS);
    return {
      date: formatDate(shifted.toISOString().slice(0, 10)),
      clock: formatClock(shifted.getUTCHours(), shifted.getUTCMinutes()),
    };
  }

  function formatInstantCst(isoUtc) {
    const { date, clock } = cstParts(isoUtc);
    return `${date}, ${clock} CST`;
  }

  function formatRangeCst(startUtc, endUtc) {
    const start = cstParts(startUtc);
    const end = cstParts(endUtc);
    const endText = start.date === end.date ? end.clock : `${end.date}, ${end.clock}`;
    return `${start.date}, ${start.clock} to ${endText} CST`;
  }

  const wholeDaysBetween = (startUtc, now) => Math.max(0, Math.floor((now - Date.parse(startUtc)) / DAY_MS));

  Object.assign(Core, {
    UNKNOWN_EF, EF_LEVELS, STRONG_EF, DAY_MS,
    efLabel, ratingLabel, plural, monthName, shortMonth, officeName,
    formatNumber, formatLength, formatWidth,
    formatDate, formatTime, formatInstantCst, formatRangeCst, cstToInstant, wholeDaysBetween,
  });
})();
