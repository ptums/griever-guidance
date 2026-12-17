import { buildObituaryDraft, findTemplateBlanks, hasTemplateBlanks, obituaryShareText, screenCopy } from './index';
import type { ObituaryDraftFields } from './index';

const copy = screenCopy('obituaryDraft');
const build = (fields: ObituaryDraftFields): string => buildObituaryDraft(fields, copy);
const paragraphs = (fields: ObituaryDraftFields): string[] => build(fields).split('\n\n');

const filled: ObituaryDraftFields = {
  obituaryGivenName: 'Margaret',
  obituaryMiddleName: 'Ellen',
  obituarySurname: 'Hayes',
  obituaryAge: '84',
  obituaryCity: 'Boston',
  obituaryState: 'MA',
  obituaryDeathPlace: 'Mercy Hospital',
  dateOfPassing: 'June 7, 2025',
  servicePlace: 'St. Mark Church',
  serviceDate: 'June 10, 2025',
  serviceTime: '2:00 PM',
  serviceOfficiant: 'Pastor John Cole',
  obituaryChurch: 'St. Mark',
  burialPlace: 'Oak Hill Cemetery',
  obituaryCemeteryLocation: 'Boston, MA',
  visitationPlace: 'Hayes Home',
  visitationDate: 'June 9, 2025',
  visitationTime: '6:00 PM',
  obituaryFuneralHome: 'Dunn Funeral Home',
  obituaryBirthPlace: 'Salem, MA',
  obituaryMotherName: 'Ruth Hayes',
  obituaryFatherName: 'Paul Hayes',
  birthDate: 'March 2, 1941',
  obituaryHighSchool: 'Salem High School',
  obituaryGradYear: '1959',
  obituaryDegree: 'Bachelor of Arts',
  obituaryCollege: 'Boston College',
  obituaryJobTitle: 'teacher',
  obituaryCompany: 'Boston Schools',
  obituaryJobYears: '30',
  obituaryHobbies: 'gardening and chess',
  obituaryAwards: 'the Teacher of the Year award',
  obituaryOrganizations: 'the parish choir',
  obituaryPronoun: 'she',
};

describe('buildObituaryDraft: empty', () => {
  it('writes one plain sentence when only the name is known', () => {
    expect(build({ personName: 'Anna Lee' })).toBe('Anna Lee passed away.');
    // No person on the web is without a name. This word is all that is left of the old template.
    expect(build({})).toBe('[NAME] passed away.');
  });

  it('treats fields with only spaces as empty', () => {
    const spaces = Object.fromEntries(Object.entries(filled).map(([key, value]) => [key, typeof value === 'string' ? ' \t\n ' : value]));
    expect(build({ ...spaces, burialPrivate: false })).toBe(build({}));
  });
});

describe('buildObituaryDraft: never asks for anything', () => {
  const keys = Object.keys(filled) as (keyof ObituaryDraftFields)[];
  const clean = (text: string, label: string): void => {
    expect(text, label).not.toMatch(/[[\]<>{}]|undefined/);
    expect(text, label).not.toMatch(/  | [.,;]|\.\.|,,|,\./);
    for (const paragraph of text.split('\n\n')) {
      expect(paragraph, label).toMatch(/^[A-Z].*\.$/s);
    }
  };

  it('writes no bracket and no broken sentence when any one detail is left out', () => {
    for (const key of keys) {
      clean(build({ personName: 'Margaret Hayes', ...filled, [key]: '' }), `without ${key}`);
    }
  });

  it('writes no bracket and no broken sentence when only one detail is given', () => {
    for (const key of keys) {
      clean(build({ personName: 'Anna Lee', [key]: filled[key] }), `only ${key}`);
    }
  });

  it('writes no bracket when any two details are given', () => {
    for (const a of keys) {
      for (const b of keys) {
        clean(build({ personName: 'Anna Lee', [a]: filled[a], [b]: filled[b] }), `${a} and ${b}`);
      }
    }
  });
});

describe('buildObituaryDraft: a detail leaves with its joining words', () => {
  const anna = { personName: 'Anna Lee' };
  const first = (fields: ObituaryDraftFields): string => paragraphs({ ...anna, ...fields })[0];
  const second = (fields: ObituaryDraftFields): string => paragraphs({ ...anna, ...fields })[1];

  it('writes the first sentence from the age, the home and the date that are given', () => {
    expect(first({ obituaryAge: '84' })).toBe('Anna Lee, 84, passed away.');
    expect(first({ obituaryCity: 'Boston' })).toBe('Anna Lee, of Boston, passed away.');
    expect(first({ obituaryState: 'MA', dateOfPassing: 'June 7, 2025' })).toBe('Anna Lee, of MA, passed away on June 7, 2025.');
    expect(first({ obituaryAge: '84', obituaryCity: 'Boston', obituaryState: 'MA' })).toBe('Anna Lee, 84, of Boston, MA, passed away.');
    expect(first({ obituaryDeathPlace: 'Mercy Hospital' })).toBe('Anna Lee passed away in Mercy Hospital.');
  });

  it('writes the service sentence from the place, date, time and officiant that are given', () => {
    expect(second({ servicePlace: 'Oak Chapel' })).toBe('Funeral service will be held at Oak Chapel.');
    expect(second({ serviceDate: 'June 10, 2025', serviceTime: '2:00 p.m.' })).toBe('Funeral service will be held on June 10, 2025 at 2:00 p.m.');
    expect(second({ serviceOfficiant: 'Pastor John Cole' })).toBe('Funeral service will be held with Pastor John Cole officiating.');
  });

  it('writes no burial sentence without a cemetery, so a cremation reads right', () => {
    expect(build({ ...filled, burialPlace: '', obituaryCemeteryLocation: '' })).not.toContain('Burial');
    expect(second({ burialPlace: 'Oak Hill Cemetery' })).toBe('Burial will follow at Oak Hill Cemetery.');
    expect(second({ obituaryCemeteryLocation: 'Boston, MA.' })).toBe('Burial will follow at Boston, MA.');
    expect(second({ burialPrivate: true })).toBe('Burial will be private.');
  });

  it('writes the visitation sentence from what is given, and no service paragraph from nothing', () => {
    expect(second({ visitationDate: 'June 9, 2025' })).toBe('Visitation will be held on June 9, 2025.');
    expect(second({ visitationPlace: 'Hayes Home', visitationTime: '6 p.m.' })).toBe('Visitation will be held at Hayes Home at 6 p.m.');
    expect(build({ ...anna, birthDate: 'May 2, 1940' })).toBe('Anna Lee passed away.\n\nAnna Lee was born on May 2, 1940.');
  });

  it('writes the birth sentence from the place, the parents and the date that are given', () => {
    expect(second({ obituaryBirthPlace: 'Salem, MA' })).toBe('Anna Lee was born in Salem, MA.');
    expect(second({ obituaryMotherName: 'Ruth Hayes' })).toBe('Anna Lee was born to Ruth Hayes.');
    expect(second({ obituaryMotherName: 'Ruth', obituaryFatherName: 'Paul', birthDate: 'May 2, 1940' })).toBe('Anna Lee was born to Ruth and Paul on May 2, 1940.');
  });

  it('writes the school and job sentences from what is given', () => {
    expect(second({ obituaryHighSchool: 'Salem High School' })).toBe('Anna Lee went to high school at Salem High School.');
    expect(second({ obituaryGradYear: '1959' })).toBe('Anna Lee went to high school and graduated in 1959.');
    expect(second({ obituaryJobTitle: 'teacher' })).toBe('Anna Lee worked as a teacher.');
    expect(second({ obituaryCompany: 'Boston Schools', obituaryJobYears: '30' })).toBe('Anna Lee worked for Boston Schools for 30 years.');
  });

  it('names the person in the first sentence of a paragraph, whichever sentence that is', () => {
    expect(second({ obituaryPronoun: 'she', obituaryHobbies: 'chess', obituaryAwards: 'a medal' })).toBe('Anna Lee enjoyed chess. She received a medal.');
    expect(second({ obituaryPronoun: 'they', obituaryOrganizations: 'the choir' })).toBe('Anna Lee was involved in the choir.');
  });
});

describe('buildObituaryDraft: filled', () => {
  it('fills paragraphs 1 to 3 and leaves no core bracket', () => {
    const [p1, p2, p3] = paragraphs(filled);
    expect(p1).toBe('Margaret Ellen Hayes, 84, of Boston, MA, passed away on June 7, 2025 in Mercy Hospital.');
    expect(p2).toBe(
      'Funeral service will be held at St. Mark Church on June 10, 2025 at 2:00 PM with Pastor John Cole of St. Mark officiating. Burial will follow at Oak Hill Cemetery, Boston, MA. Visitation will be held at Hayes Home on June 9, 2025 at 6:00 PM. Dunn Funeral Home will be handling the funeral arrangements.',
    );
    expect(p3).toBe(
      "Margaret was born in Salem, MA to Ruth Hayes and Paul Hayes on March 2, 1941. She went to high school at Salem High School and graduated in 1959. She went on to earn a Bachelor of Arts from Boston College. She worked as a teacher for Boston Schools for 30 years. She enjoyed gardening and chess. She received the Teacher of the Year award and was involved in the parish choir.",
    );
    expect([p1, p2, p3].join(' ')).not.toMatch(/\[/);
  });

  it('writes the officiant as typed, with no "Reverend" added', () => {
    expect(paragraphs({ ...filled, serviceOfficiant: 'John Cole' })[1]).toContain('with John Cole of St. Mark officiating');
  });

  it('writes "Burial will be private." when the burial is private', () => {
    const p2 = paragraphs({ ...filled, burialPrivate: true })[1];
    expect(p2).toContain('officiating. Burial will be private. Visitation');
    expect(p2).not.toContain('Oak Hill');
  });

  it('never has a "!", a double space or a double full stop', () => {
    for (const fields of [{}, filled, { ...filled, obituaryCity: 'Boston.', obituaryAwards: 'a medal.' }]) {
      const text = build(fields);
      expect(text).not.toContain('!');
      expect(text).not.toContain('  ');
      expect(text).not.toContain('..');
    }
  });

  it('keeps a full stop typed inside a sentence', () => {
    const text = build({ ...filled, serviceTime: '2:00 p.m.', visitationTime: '6 p.m.', serviceOfficiant: 'Pastor John Cole Sr.' });
    expect(text).toContain('at 2:00 p.m. with Pastor John Cole Sr. of St. Mark');
    expect(text).toContain('at 6 p.m. Dunn Funeral Home will be');
  });
});

describe('buildObituaryDraft: parts that drop out', () => {
  it('drops the middle name without a double space', () => {
    expect(paragraphs({ ...filled, obituaryMiddleName: '' })[0]).toMatch(/^Margaret Hayes, 84,/);
  });

  it('drops "in [place]" when the place of death is empty', () => {
    expect(paragraphs({ ...filled, obituaryDeathPlace: '' })[0]).toBe('Margaret Ellen Hayes, 84, of Boston, MA, passed away on June 7, 2025.');
  });

  it('drops the funeral home sentence when empty', () => {
    const p2 = paragraphs({ ...filled, obituaryFuneralHome: '' })[1];
    expect(p2.endsWith('at 6:00 PM.')).toBe(true);
  });

  it('drops the degree sentence when degree and college are both empty, and writes what is given of the two', () => {
    expect(paragraphs({ ...filled, obituaryDegree: '', obituaryCollege: '' })[2]).not.toContain('went on to earn');
    expect(paragraphs({ ...filled, obituaryDegree: '' })[2]).toContain('She went on to study at Boston College. She worked');
    expect(paragraphs({ ...filled, obituaryCollege: '' })[2]).toContain('She went on to earn a Bachelor of Arts. She worked');
    expect(paragraphs({ ...filled, obituaryDegree: 'Associate degree' })[2]).toContain('earn an Associate degree from');
  });

  it('drops the hobbies sentence when empty', () => {
    expect(paragraphs({ ...filled, obituaryHobbies: '' })[2]).not.toContain('enjoyed');
  });

  it('drops awards and organizations alone, and together', () => {
    expect(paragraphs({ ...filled, obituaryOrganizations: '' })[2]).toMatch(/She received the Teacher of the Year award\.$/);
    expect(paragraphs({ ...filled, obituaryAwards: '' })[2]).toMatch(/She was involved in the parish choir\.$/);
    const none = paragraphs({ ...filled, obituaryAwards: '', obituaryOrganizations: '' })[2];
    expect(none).not.toMatch(/received|involved/);
    expect(none.endsWith('She enjoyed gardening and chess.')).toBe(true);
  });
});

describe('buildObituaryDraft: age', () => {
  it('uses the typed age first', () => {
    expect(paragraphs({ ...filled, obituaryAge: '85' })[0]).toContain(', 85, of');
  });

  it('works the age out from the two dates when none is typed', () => {
    expect(paragraphs({ ...filled, obituaryAge: '' })[0]).toContain(', 84, of');
    expect(paragraphs({ ...filled, obituaryAge: '', birthDate: '2025-06-07' })[0]).toContain(', 0, of');
    expect(paragraphs({ ...filled, obituaryAge: '', birthDate: '6/7/1941' })[0]).toContain(', 84, of');
    expect(paragraphs({ ...filled, obituaryAge: '', birthDate: '6/8/1941' })[0]).toContain(', 83, of');
  });

  it('leaves the age out when a date is partial, impossible or in the wrong order', () => {
    for (const birthDate of ['1941', 'March 2', 'Feb 30, 1941', 'June 8, 2025', '']) {
      expect(paragraphs({ ...filled, obituaryAge: '', birthDate })[0]).toMatch(/^Margaret Ellen Hayes, of Boston, MA, passed away/);
    }
  });
});

const people = (...rows: [relation: string, name: string, city: string][]): string =>
  JSON.stringify(rows.map(([relation, name, city]) => ({ name, city, relation })));
const preceded = people(['spouse', 'Tom', 'Salem']);
const survivor = people(['child', 'Bo', '']);

describe('buildObituaryDraft: pronoun', () => {
  const { obituaryPronoun: _pronoun, ...noPronoun } = filled;

  it('uses He for he and She for she', () => {
    expect(paragraphs({ ...filled, obituaryPronoun: 'he' })[2]).toContain('He went to high school');
    expect(paragraphs({ ...filled, obituaryPronoun: 'he' })[2]).toContain('He received the Teacher of the Year award and was involved in');
    expect(paragraphs({ ...filled, obituaryPronoun: 'she', obituarySurvivorList: survivor, obituaryPrecededList: preceded })[3]).toContain('She is preceded in death by her spouse, Tom');
  });

  it('uses They with verbs that agree', () => {
    const [, , p3, p4] = paragraphs({ ...filled, obituaryPronoun: 'they', obituarySurvivorList: survivor, obituaryPrecededList: preceded });
    expect(p3).toContain('They went to high school');
    expect(p3).toContain('They received the Teacher of the Year award and were involved in the parish choir.');
    expect(p4).toContain('They are preceded in death by their spouse, Tom');
  });

  it('uses the name, and no "his" or "her", when no pronoun is set, and when the value is unknown', () => {
    for (const fields of [noPronoun, { ...noPronoun, obituaryPronoun: 'it' }]) {
      const [, , p3, p4] = paragraphs({ ...fields, obituarySurvivorList: survivor, obituaryPrecededList: preceded });
      expect(p3).toContain('Margaret went to high school');
      expect(p3).toContain('Margaret received the Teacher of the Year award and was involved in');
      expect(p4).toBe('Margaret is survived by child, Bo. Margaret is preceded in death by spouse, Tom of Salem.');
    }
  });
});

describe('buildObituaryDraft: older values', () => {
  it('uses the name from The person when given, middle and surname are all empty', () => {
    const text = build({ personName: 'Anna Lee', obituaryAge: '86', obituaryBirthPlace: 'Tulsa', obituarySurvivors: 'her son, Tom' });
    expect(text.startsWith('Anna Lee, 86, passed away.')).toBe(true);
    expect(text).toContain('Anna Lee was born in Tulsa.');
    expect(text).toContain('Anna Lee is survived by her son, Tom.');
  });

  it('uses the name from The person when the three parts synced back as empty strings', () => {
    const text = build({
      personName: 'Anna Lee',
      obituaryGivenName: '',
      obituaryMiddleName: '',
      obituarySurname: '',
    });
    expect(text).toBe('Anna Lee passed away.');
  });

  it('uses the given name for [NAME] and the typed parts for the full name', () => {
    const [p1, , p3] = paragraphs({ ...filled, personName: 'Maggie Hayes' });
    expect(p1.startsWith('Margaret Ellen Hayes, 84')).toBe(true);
    expect(p3.startsWith('Margaret was born in')).toBe(true);
  });

  it('writes the name parts that are typed when only some of them are', () => {
    expect(build({ obituarySurname: 'Hayes', personName: 'Anna Lee' })).toBe('Hayes passed away.');
    expect(build({ obituaryGivenName: 'Margaret', birthDate: 'May 2, 1940' })).toBe('Margaret passed away.\n\nMargaret was born on May 2, 1940.');
  });

  it('writes the older career text when the job fields are empty', () => {
    const text = build({ personName: 'Anna Lee', obituaryCareer: 'a teacher for Boston Schools for 30 years.' });
    expect(text).toBe('Anna Lee passed away.\n\nAnna Lee worked as a teacher for Boston Schools for 30 years.');
  });

  it('prefers the job fields over the older career text', () => {
    const text = build({ obituaryCareer: 'a nurse', obituaryJobTitle: 'cook' });
    expect(text).toContain('worked as a cook.');
    expect(text).not.toContain('a nurse');
  });

  it('writes the older survivors and note text', () => {
    const text = build({ personName: 'Anna Lee', obituarySurvivors: 'her husband, John of Boston.', obituaryNote: 'She will be missed.' });
    expect(text).toContain('Anna Lee is survived by her husband, John of Boston.');
  });

  it('keeps the older note as the last paragraph, trimmed, and adds none when blank', () => {
    const text = build({ personName: 'Anna Lee', obituaryNote: '  She will be missed.\n' });
    expect(text.endsWith('\n\nShe will be missed.')).toBe(true);
    expect(text.split('\n\n')).toHaveLength(2);
    expect(build({ personName: 'Anna Lee', obituaryNote: ' \n' }).split('\n\n')).toHaveLength(1);
    expect(build({ ...filled, obituaryNote: 'She will be missed.' }).split('\n\n')).toHaveLength(4);
  });
});

describe('paragraph 4: survivors and preceded', () => {
  const p4 = (fields: ObituaryDraftFields): string => paragraphs(fields).at(-1) ?? '';
  const base = { obituaryGivenName: 'Anna' };
  const one = people(['spouse', 'Ann', 'Boston']);
  const several = people(['spouse', 'Ann', 'Boston'], ['child', 'Bo', ''], ['child', 'Cy', 'Salem']);

  it('writes one survivor for he, she, they and unset', () => {
    expect(p4({ ...base, obituaryPronoun: 'he', obituarySurvivorList: one })).toBe('Anna is survived by his spouse, Ann of Boston.');
    expect(p4({ ...base, obituaryPronoun: 'she', obituarySurvivorList: one })).toBe('Anna is survived by her spouse, Ann of Boston.');
    expect(p4({ ...base, obituaryPronoun: 'they', obituarySurvivorList: one })).toBe('Anna is survived by their spouse, Ann of Boston.');
    expect(p4({ ...base, obituarySurvivorList: one })).toBe('Anna is survived by spouse, Ann of Boston.');
  });

  it('groups several survivors, joins with "and" before the last, and leaves out "of" without a city', () => {
    expect(p4({ ...base, obituaryPronoun: 'he', obituarySurvivorList: several })).toBe(
      'Anna is survived by his spouse, Ann of Boston; and his children, Bo, and Cy of Salem.',
    );
    const three = people(['sibling', 'Al', ''], ['sibling', 'Bea', ''], ['sibling', 'Cal', '']);
    expect(p4({ ...base, obituaryPronoun: 'they', obituarySurvivorList: three })).toBe('Anna is survived by their siblings, Al, Bea and Cal.');
  });

  it('joins one, two and three groups, with and without cities, in both lists', () => {
    const cases: [string, string][] = [
      [people(['child', 'Bo', 'Salem'], ['child', 'Cy', '']), 'his children, Bo of Salem, and Cy'],
      [people(['child', 'Bo', ''], ['child', 'Cy', '']), 'his children, Bo and Cy'],
      [people(['spouse', 'Ann', ''], ['child', 'Bo', '']), 'his spouse, Ann; and his child, Bo'],
      [people(['spouse', 'Ann', 'Boston'], ['child', 'Bo', 'Lynn']), 'his spouse, Ann of Boston; and his child, Bo of Lynn'],
      [
        people(['spouse', 'Ann', 'Boston'], ['child', 'Bo', ''], ['child', 'Cy', 'Salem'], ['sibling', 'Di', '']),
        'his spouse, Ann of Boston; his children, Bo, and Cy of Salem; and his sibling, Di',
      ],
    ];
    for (const [list, expected] of cases) {
      expect(p4({ ...base, obituaryPronoun: 'he', obituarySurvivorList: list })).toBe(`Anna is survived by ${expected}.`);
      expect(p4({ ...base, obituaryPronoun: 'he', obituaryPrecededList: list })).toBe(`Anna is preceded in death by ${expected}.`);
      expect(p4({ ...base, obituaryPronoun: 'he', obituarySurvivorList: one, obituaryPrecededList: list })).toContain(` He is preceded in death by ${expected}.`);
    }
  });

  it('writes no family paragraph when there are no rows, and for a list that does not parse', () => {
    for (const list of [undefined, '', '[]', 'not json', '{"a":1}', people(['uncle', 'X', ''])]) {
      expect(build({ ...base, obituarySurvivorList: list }), String(list)).toBe('Anna passed away.');
    }
  });

  it('writes the older free text only when there are no survivor rows', () => {
    expect(p4({ ...base, obituarySurvivors: 'her husband, John.' })).toBe('Anna is survived by her husband, John.');
    expect(p4({ ...base, obituarySurvivors: 'her husband, John.', obituarySurvivorList: one, obituaryPronoun: 'she' })).toBe(
      'Anna is survived by her spouse, Ann of Boston.',
    );
  });

  it('writes the preceded sentence with agreeing verbs, and drops it when empty', () => {
    const list = people(['parent', 'Joe', ''], ['parent', 'Sue', ''], ['child', 'Max', 'Lynn']);
    expect(p4({ ...base, obituaryPronoun: 'he', obituaryPrecededList: list })).toBe(
      'Anna is preceded in death by his parents, Joe and Sue; and his child, Max of Lynn.',
    );
    expect(p4({ ...base, obituaryPronoun: 'they', obituarySurvivorList: one, obituaryPrecededList: preceded })).toContain(
      ' They are preceded in death by their spouse, Tom of Salem.',
    );
    for (const empty of [undefined, '', '[]', 'bad', people(['grandchild', 'X', ''])]) {
      expect(p4({ ...base, obituaryPrecededList: empty }), String(empty)).not.toContain('preceded');
    }
  });

  it('leaves out a row without a name', () => {
    expect(p4({ ...base, obituaryPronoun: 'he', obituarySurvivorList: people(['child', '', 'Boston'], ['child', 'Bo', ''], ['sibling', ' ', '']) })).toBe(
      'Anna is survived by his child, Bo.',
    );
    expect(build({ ...base, obituarySurvivorList: people(['child', '', 'Boston']) })).toBe('Anna passed away.');
  });

  it('has no "!" and no double space', () => {
    const text = p4({ ...base, obituarySurvivorList: several, obituaryPrecededList: preceded });
    expect(text).not.toMatch(/!|  /);
  });
});

describe('memorial and obituaryShareText', () => {
  it('has the memorial words, and findTemplateBlanks finds them', () => {
    expect(copy.memorial).toBe(
      'Memorial donations may be made to [ORGANIZATION NAME], [MAILING ADDRESS]. The family wishes to extend their gratitude to [ORGANIZATION/NAME] [FINAL WORDS].',
    );
    expect(findTemplateBlanks(copy.memorial, copy)).toEqual(['[ORGANIZATION NAME]', '[MAILING ADDRESS]', '[ORGANIZATION/NAME]', '[FINAL WORDS]']);
    expect(copy.memorial).not.toContain('!');
  });

  it('adds a memorial as the last paragraph', () => {
    expect(obituaryShareText('Body.', 'Gifts to the library.')).toBe('Body.\n\nGifts to the library.');
    expect(obituaryShareText('Body.', '  Gifts.  \n')).toBe('Body.\n\nGifts.');
  });

  it('adds nothing for a blank memorial', () => {
    expect(obituaryShareText('Body.', '')).toBe('Body.');
    expect(obituaryShareText('Body.', ' \n\t ')).toBe('Body.');
  });
});

describe('job years', () => {
  it('reads a number as years, and adds "years" to words that lack it', () => {
    expect(build({ obituaryJobYears: '1' })).toContain('for 1 year.');
    expect(build({ obituaryJobYears: '12' })).toContain('for 12 years.');
    expect(build({ obituaryJobYears: 'thirty' })).toContain('for thirty years.');
    expect(build({ obituaryJobYears: 'over thirty' })).toContain('for over thirty years.');
  });

  it('keeps the word "years" when the family typed it', () => {
    expect(build({ obituaryJobYears: 'thirty years' })).toContain('for thirty years.');
    expect(build({ obituaryJobYears: '30 years' })).toContain('for 30 years.');
    expect(build({ obituaryJobYears: 'one year' })).toContain('for one year.');
    expect(build({ obituaryJobYears: 'thirty years' })).not.toContain('years years');
  });
});

describe('church', () => {
  it('drops " of [church]" when empty and keeps the officiant', () => {
    const p2 = paragraphs({ ...filled, obituaryChurch: '' })[1];
    expect(p2).toContain('with Pastor John Cole officiating.');
    expect(p2).not.toContain(' of St. Mark');
  });

  it('leaves out the officiant and the place of worship when there is no officiant', () => {
    expect(paragraphs({ ...filled, serviceOfficiant: '' })[1]).toMatch(/^Funeral service will be held at St\. Mark Church on June 10, 2025 at 2:00 PM\. Burial will follow/);
  });
});

describe('articles before a job title or degree', () => {
  const job = (obituaryJobTitle: string): string => build({ obituaryJobTitle, obituaryCompany: 'Acme' });
  const degree = (obituaryDegree: string): string => build({ obituaryDegree, obituaryCollege: 'State College' });

  it('adds a or an by the first letter', () => {
    expect(job('teacher')).toContain('worked as a teacher for');
    expect(job('electrician')).toContain('worked as an electrician for');
    expect(degree('Associate degree')).toContain('earn an Associate degree from');
    expect(degree('Bachelor of Arts')).toContain('earn a Bachelor of Arts from');
  });

  it('adds nothing when the family typed an article', () => {
    expect(job('a nurse')).toContain('worked as a nurse for');
    expect(job('An engineer')).toContain('worked as an engineer for');
    expect(job('the dean')).toContain('worked as the dean for');
    expect(job('The dean')).toContain('worked as the dean for');
    expect(job('An engineer')).not.toContain('An engineer');
    expect(job('The Dean of Men')).toContain('worked as the Dean of Men for');
    expect(job('A nurse')).not.toContain('an A');
  });

  it('adds nothing before a word in capitals', () => {
    expect(degree('MBA')).toContain('earn MBA from');
    expect(degree('MBA')).not.toMatch(/an? MBA/);
    expect(degree('RN')).not.toMatch(/an? RN/);
  });

  it('reads "a" before a u that says "you", and "an" before a silent h', () => {
    expect(degree('university diploma')).toContain('earn a university diploma');
    expect(job('union rep')).toContain('worked as a union rep');
    expect(job('hour keeper')).toContain('worked as an hour keeper');
    expect(job('hairdresser')).toContain('worked as a hairdresser');
    expect(job('umpire')).toContain('worked as an umpire');
  });
});

describe('findTemplateBlanks and hasTemplateBlanks', () => {
  it('is false for a draft, with many details or few', () => {
    expect(hasTemplateBlanks(build(filled), copy)).toBe(false);
    expect(hasTemplateBlanks(build({ personName: 'Anna Lee' }), copy)).toBe(false);
  });

  it('still finds the words the drafts wrote before they left empty details out', () => {
    expect(findTemplateBlanks('Died in [SERVICE LOCATION] with [COLLEGE].', copy)).toEqual(['[SERVICE LOCATION]', '[COLLEGE]']);
  });

  it('still finds every bracket word from the older templates', () => {
    expect(copy.legacyBlanks.length).toBeGreaterThan(50);
    for (const word of copy.legacyBlanks) {
      expect(findTemplateBlanks(`Text ${word} text`, copy), word).toEqual([word]);
    }
  });

  it('finds an old edited text that still has a Step 1 word', () => {
    expect(hasTemplateBlanks('Anna died in [LOCATION OF DEATH].', copy)).toBe(true);
    expect(findTemplateBlanks('[He/She] liked tea. [He/She] sang.', copy)).toEqual(['[He/She]', '[He/She]']);
  });

  it('is false for a typed text', () => {
    expect(hasTemplateBlanks('Anna Lee died at home. She loved the garden.', copy)).toBe(false);
    expect(hasTemplateBlanks('', copy)).toBe(false);
    expect(hasTemplateBlanks(build(filled).replace(/\[[^\]]*\]/g, 'x'), copy)).toBe(false);
  });

  it("ignores the family's own brackets", () => {
    expect(hasTemplateBlanks('Anna Lee [my note] loved the garden. [1]', copy)).toBe(false);
    expect(findTemplateBlanks('Anna [my note] and [CITY]', copy)).toEqual(['[CITY]']);
  });
});
