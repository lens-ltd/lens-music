import { COUNTRIES_LIST } from './countries.constants';

export type ContinentKey =
  | 'africa'
  | 'americas'
  | 'asia'
  | 'europe'
  | 'oceania'
  | 'other';

/** ISO 3166-1 alpha-2 codes by continent, for choosing countries in groups. */
const CODES: Record<Exclude<ContinentKey, 'other'>, string> = {
  africa:
    'DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU YT MA MZ NA NE NG RE RW SH ST SN SC SL SO ZA SS SD TZ TG TN UG EH ZM ZW',
  americas:
    'AI AG AR AW BS BB BZ BM BO BQ BR CA KY CL CO CR CU CW DM DO EC SV FK GF GL GD GP GT GY HT HN JM MQ MX MS NI PA PY PE PR BL KN LC MF PM VC SX GS SR TT TC US UY VE VG VI',
  asia:
    'AF AM AZ BH BD BT BN KH CN CY GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE',
  europe:
    'AX AL AD AT BY BE BA BG HR CZ DK EE FO FI FR DE GI GR GG VA HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH UA GB',
  oceania:
    'AS AU CX CC CK FJ PF GU HM KI MH FM NR NC NZ NU NF MP PW PG PN WS SB TK TO TV UM VU WF',
};

const CONTINENT_BY_CODE = new Map<string, ContinentKey>(
  (Object.entries(CODES) as [ContinentKey, string][]).flatMap(([continent, codes]) =>
    codes.split(' ').map((code) => [code, continent] as [string, ContinentKey]),
  ),
);

export const CONTINENT_ORDER: ContinentKey[] = [
  'africa',
  'americas',
  'asia',
  'europe',
  'oceania',
  'other',
];

export interface CountryOption {
  code: string;
  name: string;
}

/** Every country in the list, grouped by continent and sorted by name. */
export const COUNTRIES_BY_CONTINENT: Record<ContinentKey, CountryOption[]> = (() => {
  const groups = Object.fromEntries(
    CONTINENT_ORDER.map((key) => [key, [] as CountryOption[]]),
  ) as Record<ContinentKey, CountryOption[]>;
  const seen = new Set<string>();
  for (const country of COUNTRIES_LIST) {
    if (seen.has(country.code)) continue;
    seen.add(country.code);
    groups[CONTINENT_BY_CODE.get(country.code) ?? 'other'].push({
      code: country.code,
      name: country.name,
    });
  }
  for (const key of CONTINENT_ORDER) {
    groups[key].sort((left, right) => left.name.localeCompare(right.name));
  }
  return groups;
})();

export const COUNTRY_NAME_BY_CODE = new Map(
  COUNTRIES_LIST.map((country) => [country.code, country.name]),
);
