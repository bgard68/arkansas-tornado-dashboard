// Joins the data files of all states into one data set. Pure code, no DOM.
// A tornado that crossed a state line is in the file of every state it touched, under the same
// id. Here it becomes one record. What two files should agree on is compared, never picked,
// except the text about the sources, which the page gives for each state.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const SHARE_KEYS = Core.STATES.map(Core.shareKey);
  const FIGURES = ['ef', 'inj', 'fat', 'lenMi', 'widYd'];

  // Each file lists only its own state's part of these, so they are put together.
  const JOINED_IN_TORNADO = new Set(['counties', 'cities', 'notes', 'locationConflict', ...SHARE_KEYS]);
  const JOINED_IN_WARNING = new Set(['counties']);

  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const union = (lists) => [...new Set(lists.flat())];
  // In time order, like the tornadoes of a single file.
  const byTime = (a, b) => Number(Core.momentKey(a) > Core.momentKey(b)) - Number(Core.momentKey(a) < Core.momentKey(b));
  const oldest = (instants) => instants.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));

  /** Throws unless the records have the same value in every field that is not joined. */
  function assertSame(label, [first, ...others], joined) {
    for (const other of others) {
      const fields = union([Object.keys(first), Object.keys(other)]).filter((field) => !joined.has(field));
      const clash = fields.filter((field) => !same(first[field], other[field]));
      if (clash.length > 0) throw new Error(`${label}: the files disagree on ${clash.join(', ')}`);
    }
  }

  /** The records of all files, those with the same id together. */
  function groupById(lists) {
    const groups = new Map();
    for (const record of lists.flat()) {
      if (groups.has(record.id)) groups.get(record.id).push(record);
      else groups.set(record.id, [record]);
    }
    return [...groups.values()];
  }

  /**
   * The part of a tornado inside the listed states, or null when one of its states has no figures.
   * Shares are rounded, so together they can come out above the whole track, which is the limit.
   */
  function shareOfAll(whole, shares) {
    if (shares.includes(null)) return null;
    const values = (field) => shares.map((share) => share[field] ?? 0);
    const sum = (field) => values(field).reduce((total, value) => total + value, 0);
    const largest = (field) => Math.max(...values(field));
    const combined = {
      ef: largest('ef'), inj: sum('inj'), fat: sum('fat'), lenMi: Number(sum('lenMi').toFixed(2)), widYd: largest('widYd'),
    };
    return Object.fromEntries(FIGURES.map((field) => (
      [field, whole[field] === null ? null : Math.min(combined[field], whole[field])])));
  }

  function joinTornado(records) {
    const [first] = records;
    if (!first.multiState) {
      if (records.length > 1) throw new Error(`tornado ${first.id}: in ${records.length} files, but not marked as crossing a state line`);
      return first;
    }
    assertSame(`tornado ${first.id}`, records, JOINED_IN_TORNADO);
    const shares = records.map((record) => record[SHARE_KEYS.find((key) => key in record)] ?? null);
    const notes = union(records.map((record) => record.notes ?? []));
    const locationConflict = records.some((record) => record.locationConflict);
    return {
      ...first,
      counties: union(records.map(({ counties }) => counties)),
      // An unreliable position says nothing about cities, whichever file found that out.
      cities: locationConflict ? [] : union(records.map(({ cities }) => cities)),
      ...(notes.length > 0 ? { notes } : {}),
      ...(locationConflict ? { locationConflict } : {}),
      [Core.shareKey(Core.ALL_STATES)]: shareOfAll(first, shares),
    };
  }

  /** A warning that reaches over a state line is in both files, each with its own counties. */
  function joinWarning(records) {
    assertSame(`warning ${records[0].id}`, records, JOINED_IN_WARNING);
    return { ...records[0], counties: union(records.map(({ counties }) => counties)) };
  }

  function joinNights(files, tornadoes) {
    const nights = files.map(({ lastNight }) => lastNight);
    const { nightOf, windowStart, windowEnd } = nights[0];
    for (const field of ['nightOf', 'windowStart', 'windowEnd']) {
      if (nights.some((night) => night[field] !== nights[0][field])) throw new Error(`last night: the files disagree on ${field}`);
    }
    const counted = nights.reduce((total, { confirmedTornadoes }) => total + confirmedTornadoes, 0);
    // A tornado in two files was counted by both.
    const inNight = (list) => Core.lastNightTornadoes(list, nights[0]).length;
    const countedAgain = inNight(files.flatMap((file) => file.tornadoes)) - inNight(tornadoes);
    return {
      nightOf,
      windowStart,
      windowEnd,
      checkedAt: oldest(nights.map(({ checkedAt }) => checkedAt)),
      confirmedTornadoes: counted - countedAgain,
      warnings: groupById(nights.map(({ warnings }) => warnings)).map(joinWarning),
      reports: files.flatMap((file) => file.lastNight.reports.map((report) => ({ ...report, state: Core.stateOfData(file).code }))),
    };
  }

  /**
   * `files` holds the data of every listed state, each already accepted by validateData().
   * The result has the shape of one file, and `parts` with what each state's file says about itself.
   * Throws an Error when the files contradict each other.
   */
  function joinStates(files) {
    const missing = Core.STATES.filter((state) => !files.some((file) => Core.stateOfData(file) === state));
    if (missing.length > 0 || files.length !== Core.STATES.length) throw new Error('there must be one file for each state');
    if (files.some(({ window }) => !same(window, files[0].window))) throw new Error('the files cover different dates');
    const tornadoes = groupById(files.map((file) => file.tornadoes)).map(joinTornado).sort(byTime);
    return {
      schemaVersion: files[0].schemaVersion,
      generatedAt: oldest(files.map(({ generatedAt }) => generatedAt)),
      window: files[0].window,
      sources: groupById(files.map(({ sources }) => sources)).map(([source]) => source),
      counties: files.flatMap(({ counties }) => counties),
      places: files.flatMap(({ places }) => places),
      tornadoes,
      lastNight: joinNights(files, tornadoes),
      parts: files.map((file) => ({
        state: Core.stateOfData(file), generatedAt: file.generatedAt, checkedAt: file.lastNight.checkedAt, sources: file.sources,
      })),
    };
  }

  Object.assign(Core, { joinStates });
})();
