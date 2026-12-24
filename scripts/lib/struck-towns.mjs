// Towns where an official account decides instead of the drawn line, one row per town.
//
// The line and the town limits decide, unless the account says outright that the town, or damage
// in it, was hit, or that the tornado missed it. Wording that only locates the tornado ("near",
// "just west of", "on the southeast side of") changes nothing.

const LINE = 'drawn line';
const POINT = 'mapped point';

/** The published note. A row whose line does reach the town stops the build, so "misses" always holds. */
const explain = (what, mapped) => `NCEI's account says the tornado ${what}, `
  + `so the town is listed although the ${mapped} misses it.`;

const SIDNEY_AND_MOUNT_PLEASANT = 'NCEI\'s account says the tornado struck Sidney and Mount Pleasant, '
  + 'although the drawn line passes them by.';

/** Towns the account says were hit, although the drawn line or point misses them. */
export const STRUCK_TOWNS = [
  {
    id: 'spc-19930414-129', geoid: '0542560', name: 'McDougal',
    evidence: 'NCEI 10315690: touched down at McDougal; a house was damaged and a barn blown down.',
    note: explain('touched down at McDougal', POINT),
  },
  {
    id: 'spc-19931008-1102', geoid: '0567760', name: 'Sulphur Springs',
    evidence: 'NCEI 10315756: touched down in Sulphur Springs.',
    note: explain('touched down in Sulphur Springs', POINT),
  },
  {
    id: 'spc-19941127-1060', geoid: '0514260', name: 'Clinton',
    evidence: 'NCEI 10317337: touched down in Clinton; eight houses and several businesses there were damaged.',
    note: explain('touched down in Clinton and damaged houses and businesses there', POINT),
  },
  {
    id: 'spc-19960305-54', geoid: '0564280', name: 'Sidney',
    evidence: 'NCEI 5548864, episode text: "it struck the town of Sidney"; 20 homes damaged or destroyed.',
    note: SIDNEY_AND_MOUNT_PLEASANT,
  },
  {
    id: 'spc-19960305-54', geoid: '0547900', name: 'Mount Pleasant',
    evidence: 'NCEI 5548863, episode text: "hit the town of Mount Pleasant"; two people there were injured.',
    note: SIDNEY_AND_MOUNT_PLEASANT,
  },
  {
    id: 'spc-19970301-151', geoid: '0519450', name: 'Donaldson',
    evidence: 'NCEI 5592921, episode text: "damaged or destroyed a number of homes and other buildings in Donaldson".',
    note: 'NCEI\'s account reports homes and other buildings damaged or destroyed in Donaldson, '
      + 'although the drawn line passes it by.',
  },
  {
    id: 'spc-19970526-770', geoid: '0563110', name: 'Sedgwick',
    evidence: 'NCEI 5597773: touched down in Sedgwick.',
    note: explain('touched down in Sedgwick', POINT),
  },
  {
    id: 'spc-19990121-86', geoid: '0551410', name: 'Oil Trough',
    evidence: 'NCEI 5684591, episode text: "In Oil Trough, a trailer was heavily damaged", but also "within a mile of Oil Trough".',
    note: 'NCEI\'s account reports damage in Oil Trough, '
      + 'although it also says the tornado passed within a mile of the town.',
  },
  {
    id: 'spc-20000518-270', geoid: '0518850', name: 'Diamond City',
    evidence: 'NCEI 5147738: "caused mostly tree damage as it moved through town", in the Diamond City area.',
    note: 'NCEI\'s account says the tornado moved through Diamond City.',
  },
  {
    id: 'spc-20030504-324', geoid: '0542500', name: 'McCrory',
    evidence: 'NCEI 5360944: reached Patterson and McCrory.',
    note: explain('reached McCrory', LINE),
  },
  {
    id: 'spc-20030504-324', geoid: '0553990', name: 'Patterson',
    evidence: 'NCEI 5360944: reached Patterson and McCrory.',
    note: explain('reached Patterson', LINE),
  },
  {
    id: 'spc-20041018-611', geoid: '0570760', name: 'Ulm',
    evidence: 'NCEI 5426201: weakened before Ulm; minor roof damage and broken limbs in the town.',
    note: explain('did minor damage in Ulm after weakening', LINE),
  },
  {
    id: 'spc-20080205-0802051649-03', geoid: '0502590', name: 'Atkins',
    evidence: 'NCEI 80997: three deaths in a house on the east side of Atkins.',
    note: explain('killed three people in a house on the east side of Atkins', LINE),
  },
  {
    id: 'spc-20080205-0802051930-01', geoid: '0536130', name: 'Junction City',
    evidence: 'NCEI 71282: porches and awnings destroyed in the town, roof damage throughout its north side.',
    note: 'NCEI\'s account reports damage in Junction City, although the drawn line passes it by.',
  },
  {
    id: 'spc-20170429-1704291416-01', geoid: '0504900', name: 'Bellefonte',
    evidence: 'NCEI 695395: moved "near/through the town of Bellefonte".',
    note: explain('moved "near/through" Bellefonte', LINE),
  },
  {
    id: 'spc-20220430-2204301714-01', geoid: '0570220', name: 'Tull',
    evidence: 'NCEI 1016058 is mixed: reported at Tull, blowing trees down, but also "no observed damage".',
    note: explain('was reported at Tull, blowing trees down, but also that no damage was observed', LINE),
  },
];

/** Towns the drawn line touches, although the account says the tornado missed them. */
export const TOWNS_OUTSIDE = [
  {
    id: 'spc-19960422-182', geoid: '0567940', name: 'Summit',
    evidence: 'NCEI 5544089, episode text: "passing just to the north of the town of Summit".',
    note: 'NCEI\'s account says the tornado passed just north of Summit, '
      + 'so Summit is not listed although the drawn line touches it.',
  },
  {
    id: 'spc-19990117-741', geoid: '0573940', name: 'Weiner',
    evidence: 'NCEI 5685128: "tracked northeast staying north of Weiner".',
    note: 'NCEI\'s account says the tornado stayed north of Weiner, '
      + 'so Weiner is not listed although the drawn line touches it.',
  },
  {
    id: 'spc-19990121-769', geoid: '0504180', name: 'Bay',
    evidence: 'NCEI 5685674: "tracked northeast missing the town".',
    note: 'NCEI\'s account says the tornado missed Bay, so Bay is not listed although the drawn line touches it.',
  },
];

/** Applies one row at a time. A row that is no longer needed, or meets no record, is an error. */
function applyTable(tornadoes, places, table, { isListed, change }) {
  const byId = new Map(tornadoes.map((tornado) => [tornado.id, tornado]));
  for (const row of table) {
    const { id, geoid, name, note } = row;
    const tornado = byId.get(id);
    const place = places.find((entry) => entry.geoid === geoid && entry.name === name);
    if (!tornado || !place) throw new Error(`Struck towns: unknown tornado or town: ${id}, ${geoid} ${name}`);
    if (tornado.cities.includes(geoid) !== isListed) {
      throw new Error(`${id} already ${isListed ? 'misses' : 'hits'} ${name}; remove it from the table`);
    }
    // Two rows of one tornado may share a note, which is then published once.
    const notes = [...new Set([...(tornado.notes ?? []), ...(note ? [note] : [])])];
    byId.set(id, { ...tornado, cities: change(tornado, place, row), notes });
  }
  return tornadoes.map((tornado) => byId.get(tornado.id));
}

export const addStruckTowns = (tornadoes, places, report, table = STRUCK_TOWNS) => applyTable(tornadoes, places, table, {
  isListed: false,
  change: (tornado, { geoid, name, countyFips }, { evidence }) => {
    if (countyFips.isDisjointFrom(new Set(tornado.counties))) throw new Error(`${name} is in no county hit by ${tornado.id}`);
    report.add('city-added', { source: tornado.source, id: tornado.sourceId, reason: evidence, city: name });
    return [...tornado.cities, geoid].sort();
  },
});

export const removeTownsOutside = (tornadoes, places, report, table = TOWNS_OUTSIDE) => applyTable(tornadoes, places, table, {
  isListed: true,
  change: (tornado, { geoid, name }, { evidence }) => {
    report.add('city-removed', { source: tornado.source, id: tornado.sourceId, reason: evidence, city: name });
    return tornado.cities.filter((city) => city !== geoid);
  },
});
