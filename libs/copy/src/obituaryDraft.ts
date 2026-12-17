import type { ScreenCopy } from './index';

type DraftCopy = ScreenCopy<'obituaryDraft'>;

export type ObituaryPronoun = 'he' | 'she' | 'they';

/** What the obituary template reads. Names match the person's fields; dates and times are display text. */
export interface ObituaryDraftFields {
  personName?: string;
  obituaryGivenName?: string;
  obituaryMiddleName?: string;
  obituarySurname?: string;
  obituaryAge?: string;
  obituaryCity?: string;
  obituaryState?: string;
  obituaryDeathPlace?: string;
  obituaryFuneralHome?: string;
  obituaryChurch?: string;
  obituaryCemeteryLocation?: string;
  obituaryBirthPlace?: string;
  obituaryMotherName?: string;
  obituaryFatherName?: string;
  obituaryHighSchool?: string;
  obituaryGradYear?: string;
  obituaryDegree?: string;
  obituaryCollege?: string;
  obituaryJobTitle?: string;
  obituaryCompany?: string;
  obituaryJobYears?: string;
  obituaryHobbies?: string;
  obituaryAwards?: string;
  obituaryOrganizations?: string;
  obituaryPronoun?: string;
  /** The two people lists, each one text key of JSON rows (see `parsePeople` in libs/shared). */
  obituarySurvivorList?: string;
  obituaryPrecededList?: string;
  dateOfPassing?: string;
  birthDate?: string;
  servicePlace?: string;
  serviceDate?: string;
  serviceTime?: string;
  serviceOfficiant?: string;
  burialPlace?: string;
  burialPrivate?: boolean;
  visitationPlace?: string;
  visitationDate?: string;
  visitationTime?: string;
  /** Older fields. They still fill the draft when the newer ones are empty. */
  obituaryCareer?: string;
  obituarySurvivors?: string;
  /** Older field. A note with text stays as the last paragraph. The memorial is its own text (`copy.memorial`). */
  obituaryNote?: string;
}

/** Replace every `{name}`. A missing value throws, so a typo in the copy shows up in tests. */
function fillSlots(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_whole, key: string) => {
    const value = values[key];
    if (value === undefined) {
      throw new Error(`Missing value for {${key}} in "${template}"`);
    }
    return value;
  });
}

/** Trim, and drop one trailing full stop, for a value that sits before a full stop the template adds. */
function cleanEnd(value: string | undefined): string {
  return (value ?? '').trim().replace(/\.$/, '').trim();
}

/** Sounds that start with a vowel letter but read "a" ("a university"), and with a silent h but read "an". */
const VOWEL_LETTER_SAYS_A = /^(uni|use|usu|eu|one)/i;
const SILENT_H_SAYS_AN = /^(hour|honest|honou?r|heir)/i;

/**
 * The value with "a" or "an" in front, for a typed job title or degree. Nothing is added when the
 * family already typed an article ("a nurse", "the dean"; a capital first letter is lower-cased), or when the first word is in capitals
 * ("MBA"), because we cannot tell how a set of letters is said.
 */
function withArticle(value: string): string {
  const typed = /^(a|an|the)(\s.*)$/is.exec(value);
  if (typed) {
    return typed[1].toLowerCase() + typed[2];
  }
  const firstWord = value.split(/\s+/)[0];
  if (firstWord.length > 1 && firstWord === firstWord.toUpperCase() && /[A-Z]/.test(firstWord)) {
    return value;
  }
  const an = SILENT_H_SAYS_AN.test(value) || (/^[aeiou]/i.test(value) && !VOWEL_LETTER_SAYS_A.test(value));
  return `${an ? 'an' : 'a'} ${value}`;
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

/** Month number (0 to 11) of a typed name: the full name, its exact 3-letter form, or "sept". Else -1. */
function monthIndex(name: string): number {
  const lower = name.toLowerCase();
  if (lower === 'sept') {
    return 8;
  }
  return MONTHS.findIndex((month) => month === lower || (lower.length === 3 && month.startsWith(lower)));
}

/** Year, month (0 to 11) and day of a complete typed date: 2026-05-29, 5/29/2026 or May 29, 2026. Else null. */
function completeDate(text: string): { y: number; m: number; d: number } | null {
  const value = text.trim();
  let y: number;
  let m: number;
  let d: number;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  } else if ((match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value))) {
    [m, d, y] = [Number(match[1]) - 1, Number(match[2]), Number(match[3])];
  } else if ((match = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(value))) {
    [m, d, y] = [monthIndex(match[1]), Number(match[2]), Number(match[3])];
  } else {
    return null;
  }
  const date = new Date(y, m, d);
  const real = m >= 0 && date.getFullYear() === y && date.getMonth() === m && date.getDate() === d;
  return real && y >= 1800 && y <= 2100 ? { y, m, d } : null;
}

/**
 * Whole years between two typed dates, as text. '' when either is unreadable or death comes first.
 * Reads dates the way `parseCompleteDate` and `ageFrom` in libs/shared do (years 1800 to 2100). This lib
 * cannot import shared, because shared depends on it; libs/shared/src/obituaryAgeParity.spec.ts keeps the two equal.
 */
function ageBetween(birthText: string | undefined, deathText: string | undefined): string {
  const birth = completeDate(birthText ?? '');
  const death = completeDate(deathText ?? '');
  if (!birth || !death) {
    return '';
  }
  const hadBirthday = death.m > birth.m || (death.m === birth.m && death.d >= birth.d);
  const years = death.y - birth.y - (hadBirthday ? 0 : 1);
  return years >= 0 ? String(years) : '';
}

function pronounOf(value: string | undefined): ObituaryPronoun | 'unset' {
  return value === 'he' || value === 'she' || value === 'they' ? value : 'unset';
}

const SURVIVOR_RELATIONS = ['spouse', 'child', 'grandchild', 'great-grandchild', '2nd great-grandchild', 'sibling', 'parent'];
const PRECEDED_RELATIONS = ['spouse', 'child', 'sibling', 'parent'];
const PEOPLE_MAX_ROWS = 40;

interface Person {
  name: string;
  city: string;
  relation: string;
}

/**
 * Rows of one people list. Anything that is not a valid list counts as no rows.
 * Reads rows the way `parsePeople` in libs/shared does (copy cannot import shared);
 * libs/shared/src/obituaryPeopleParity.spec.ts keeps the two equal.
 */
function parsePeopleRows(text: string | undefined, relations: readonly string[]): Person[] {
  if (!text) {
    return [];
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(data) || data.length > PEOPLE_MAX_ROWS) {
    return [];
  }
  const rows: Person[] = [];
  for (const item of data) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return [];
    }
    const keys = Object.keys(item);
    if (keys.length !== 3 || !['name', 'city', 'relation'].every((key) => keys.includes(key))) {
      return [];
    }
    const { name, city, relation } = item as Record<string, unknown>;
    if (typeof name !== 'string' || typeof city !== 'string' || typeof relation !== 'string') {
      return [];
    }
    if (!relations.includes(relation)) {
      return [];
    }
    rows.push({ name, city, relation });
  }
  return rows;
}

/** "A", "A and B", "A, B and C". With `strong` (a city may blur the join): "A, and B", "A, B, and C". */
function joinList(items: string[], strong = false): string {
  if (items.length <= 1) {
    return items.join('');
  }
  const and = strong ? ', and' : ' and';
  return `${items.slice(0, -1).join(', ')}${and} ${items[items.length - 1]}`;
}

/** Groups: "A; and B", "A; B; and C". Inside a group a comma stays, so the groups need a stronger mark. */
function joinGroups(groups: string[]): string {
  if (groups.length <= 1) {
    return groups.join('');
  }
  return `${groups.slice(0, -1).join('; ')}; and ${groups[groups.length - 1]}`;
}

/**
 * Text for one list: rows of one relation are grouped (in the order each relation first appears), as
 * "<their> <relation>, <name> of <city>". A row without a city leaves out "of"; a row without a name is not
 * written; with no pronoun chosen (`their` is '') the relation stands alone. Groups are joined with
 * semicolons; people in a group with a city are joined with ", and", so a city never runs into the next one.
 * The relation word is "spouse", because we do not know the spouse's gender.
 */
function peopleText(rows: Person[], copy: DraftCopy, their: string): string {
  const groups = new Map<string, Person[]>();
  for (const row of rows) {
    if (row.name.trim() !== '') {
      groups.set(row.relation, [...(groups.get(row.relation) ?? []), row]);
    }
  }
  const parts = [...groups].map(([relation, members]) => {
    const words = copy.relations[relation as keyof DraftCopy['relations']];
    const people = members.map((member) => {
      const personName = member.name.trim();
      const personCity = member.city.trim();
      return personCity === '' ? personName : fillSlots(copy.personWithCity, { personName, personCity });
    });
    return fillSlots(copy.personRow, {
      their,
      relation: members.length === 1 ? words.one : words.many,
      person: joinList(people, members.some((member) => member.city.trim() !== '')),
    }).trim();
  });
  return joinGroups(parts);
}

/** "30" reads "30 years" ("1" reads "1 year"). Text that has no "year" word gets " years"; "thirty years" is kept. */
function yearsPhrase(value: string): string {
  if (value === '' || /\byears?\b/i.test(value)) {
    return value;
  }
  if (/^\d+$/.test(value)) {
    return `${value} ${Number(value) === 1 ? 'year' : 'years'}`;
  }
  return `${value} years`;
}

/**
 * Fill a sentence. A `<part>` is left out, with its joining words, when a slot inside it is empty; a part can
 * hold another part. One full stop typed at the end of the last value is dropped, so there is no "..".
 */
function fillParts(template: string, values: Record<string, string>): string {
  const innerPart = /<([^<>]*)>/;
  let text = template;
  while (innerPart.test(text)) {
    text = text.replace(innerPart, (_whole, part: string) =>
      [...part.matchAll(/\{(\w+)\}/g)].some((slot) => values[slot[1]] === '') ? '' : part,
    );
  }
  return fillSlots(text, values).replace(/\.\.$/, '.');
}

/** The words that stand for the person in a sentence: the name or a pronoun, with the verbs that agree. */
type Who = Record<string, string>;

/**
 * Build the obituary draft from what the family gave: up to four paragraphs, separated by a blank line.
 *
 * The draft never asks for anything. A detail that is empty leaves the text with its joining words, and a
 * sentence with no details is not written, so a family that skipped a page reads a shorter obituary, not a
 * form to fill in. With no pronoun chosen, the name stands in every sentence. A value in the middle of a
 * sentence is trimmed only ("2:00 p.m." keeps its stop).
 */
export function buildObituaryDraft(fields: ObituaryDraftFields, copy: DraftCopy): string {
  const mid = (value: string | undefined): string => value?.trim() ?? '';
  /** One sentence, or '' when the family gave none of its details. */
  const say = (template: string, details: Record<string, string>, who: Who = {}): string =>
    Object.values(details).every((detail) => detail === '') ? '' : fillParts(template, { ...who, ...details });

  const given = mid(fields.obituaryGivenName);
  const personName = mid(fields.personName);
  const typedName = [given, mid(fields.obituaryMiddleName), mid(fields.obituarySurname)].filter(Boolean).join(' ');
  const fullName = typedName || personName || copy.noName;
  const name = given || personName || copy.noName;

  // A name takes "is" and "was". With no pronoun chosen the name is the subject each time, and no "his" or "her" is written.
  const byName: Who = { ...copy.pronouns.unset, They: name };
  const chosen = pronounOf(fields.obituaryPronoun);
  const pronoun: Who = chosen === 'unset' ? byName : copy.pronouns[chosen];
  const named: Who = { ...byName, their: pronoun.their };
  /** The sentences that have something to say, in order. The first names the person; the rest use the pronoun. */
  const paragraph = (sentences: ((who: Who) => string)[]): string => {
    const written: string[] = [];
    for (const sentence of sentences) {
      const text = sentence(written.length === 0 ? named : pronoun);
      if (text !== '') {
        written.push(text);
      }
    }
    return written.join(' ');
  };

  const home = [cleanEnd(fields.obituaryCity), cleanEnd(fields.obituaryState)].filter(Boolean).join(', ');
  const age = mid(fields.obituaryAge) || ageBetween(fields.birthDate, fields.dateOfPassing);
  const passed = fillParts(copy.passedSentence, {
    fullName,
    about: [age, fillParts(copy.homeClause, { home })].filter(Boolean).join(', '),
    dateOfPassing: mid(fields.dateOfPassing),
    deathPlace: cleanEnd(fields.obituaryDeathPlace),
  });

  const officiant = mid(fields.serviceOfficiant);
  const service = say(copy.serviceSentence, {
    servicePlace: mid(fields.servicePlace),
    serviceDate: mid(fields.serviceDate),
    serviceTime: mid(fields.serviceTime),
    officiant,
    // The place of worship is written after the officiant's name, so it has no place without one.
    church: officiant === '' ? '' : cleanEnd(fields.obituaryChurch),
  });
  const burial = fields.burialPrivate
    ? copy.burialPrivate
    : say(copy.burialSentence, {
        burialPlace: [mid(fields.burialPlace), cleanEnd(fields.obituaryCemeteryLocation)].filter(Boolean).join(', '),
      });
  const visitation = say(copy.visitationSentence, {
    visitationPlace: mid(fields.visitationPlace),
    visitationDate: mid(fields.visitationDate),
    visitationTime: cleanEnd(fields.visitationTime),
  });
  const funeralHome = say(copy.funeralHomeSentence, { funeralHome: cleanEnd(fields.obituaryFuneralHome) });

  const born = {
    birthPlace: mid(fields.obituaryBirthPlace),
    parents: joinList([mid(fields.obituaryMotherName), mid(fields.obituaryFatherName)].filter(Boolean)),
    birthDate: cleanEnd(fields.birthDate),
  };
  const school = { highSchool: mid(fields.obituaryHighSchool), gradYear: cleanEnd(fields.obituaryGradYear) };
  const degree = cleanEnd(fields.obituaryDegree);
  const college = cleanEnd(fields.obituaryCollege);
  const jobTitle = cleanEnd(fields.obituaryJobTitle);
  const job = {
    jobTitle: jobTitle === '' ? '' : withArticle(jobTitle),
    company: cleanEnd(fields.obituaryCompany),
    jobYears: yearsPhrase(cleanEnd(fields.obituaryJobYears)),
  };
  const awards = cleanEnd(fields.obituaryAwards);
  const organizations = cleanEnd(fields.obituaryOrganizations);
  let awardsCopy = copy.involvedSentence;
  if (awards !== '') {
    awardsCopy = organizations === '' ? copy.awardsSentence : copy.awardsAndInvolvedSentence;
  }
  const life = paragraph([
    (who) => say(copy.bornSentence, born, who),
    (who) => say(copy.highSchoolSentence, school, who),
    (who) =>
      degree === ''
        ? say(copy.collegeOnlySentence, { college }, who)
        : say(copy.collegeSentence, { degree: withArticle(degree), college }, who),
    // The older career text is used only when no job field has a value.
    (who) => say(copy.jobSentence, job, who) || say(copy.jobFallbackSentence, { career: cleanEnd(fields.obituaryCareer) }, who),
    (who) => say(copy.hobbiesSentence, { hobbies: cleanEnd(fields.obituaryHobbies) }, who),
    (who) => say(awardsCopy, { awards, organizations }, who),
  ]);

  const survivorRows = parsePeopleRows(fields.obituarySurvivorList, SURVIVOR_RELATIONS);
  const precededRows = parsePeopleRows(fields.obituaryPrecededList, PRECEDED_RELATIONS);
  const family = paragraph([
    // The older free text is used only when there are no survivor rows.
    (who) => say(copy.survivedSentence, { survivors: peopleText(survivorRows, copy, who.their) || cleanEnd(fields.obituarySurvivors) }, who),
    (who) => say(copy.precededSentence, { preceded: peopleText(precededRows, copy, who.their) }, who),
  ]);

  // An older note stays as the last paragraph, so no existing note disappears.
  const paragraphs = [passed, [service, burial, visitation, funeralHome].filter(Boolean).join(' '), life, family, mid(fields.obituaryNote)];
  return paragraphs.filter(Boolean).join('\n\n');
}

/** The draft with the memorial as its last paragraph. A blank memorial (trimmed) adds nothing. */
export function obituaryShareText(draft: string, memorial: string): string {
  const trimmed = memorial.trim();
  return trimmed === '' ? draft : `${draft}\n\n${trimmed}`;
}

const BRACKET_WORD = /\[[^\]]*\]/g;

/** Every [BRACKET] word a saved text can still hold: the memorial's own, and the words older drafts wrote. */
const bracketWordCache = new WeakMap<object, Set<string>>();

function templateBracketWords(copy: DraftCopy): Set<string> {
  const cached = bracketWordCache.get(copy);
  if (cached) {
    return cached;
  }
  const { pronouns: _pronouns, legacyBlanks, relations: _relations, ...sentences } = copy;
  const words = new Set([...Object.values(sentences).flatMap((source) => source.match(BRACKET_WORD) ?? []), ...legacyBlanks]);
  bracketWordCache.set(copy, words);
  return words;
}

/** The template's [BRACKET] words still in the text, in order. A family's own brackets, such as [my note], do not count. */
export function findTemplateBlanks(text: string, copy: DraftCopy): string[] {
  const words = templateBracketWords(copy);
  return (text.match(BRACKET_WORD) ?? []).filter((word) => words.has(word));
}

/** True while any of the template's [BRACKET] words is still in the text. */
export function hasTemplateBlanks(text: string, copy: DraftCopy): boolean {
  return findTemplateBlanks(text, copy).length > 0;
}
