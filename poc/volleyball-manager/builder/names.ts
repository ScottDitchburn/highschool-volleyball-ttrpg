// Original Japanese-style names built from our own syllable / word lists.
// The blocklists exist only to reject accidental collisions with the source manga.

import { seededDiceFaces } from '../../../src/rng/seeded';

const FAMILY_PREFIX = [
  'Ama', 'Hoshi', 'Kaze', 'Mizu', 'Sora', 'Tsuru', 'Kiri', 'Fuyu', 'Natsu', 'Haru', 'Aki', 'Tachi', 'Uta', 'Kuwa',
  'Momo', 'Hagi', 'Suge', 'Tomi', 'Naga', 'Oto', 'Ebi', 'Kusa', 'Seki', 'Ume', 'Yoko', 'Waka', 'Ine', 'Kama', 'Nishi', 'Tsuji',
];
const FAMILY_SUFFIX = [
  'mori', 'zawa', 'hara', 'gaki', 'mura', 'shiro', 'numa', 'sato', 'tani', 'bayashi', 'zuka', 'oka', 'kura', 'se', 'no',
  'be', 'gawa', 'miya', 'dera', 'moto',
];
const GIVEN = [
  'Arata', 'Ibuki', 'Kaede', 'Minato', 'Sota', 'Riku', 'Haruma', 'Itsuki', 'Kanata', 'Naoya', 'Ryoga', 'Taiga', 'Yosuke',
  'Kohei', 'Masato', 'Tomoya', 'Eiji', 'Fumiya', 'Genta', 'Hikaru', 'Isamu', 'Jun', 'Katsuya', 'Noboru', 'Seiya', 'Yuma',
  'Goro', 'Shota', 'Mitsuru', 'Naoki', 'Ryota', 'Shinya', 'Banri', 'Chihiro', 'Futoshi', 'Gaku', 'Hiroto', 'Isao', 'Joji',
  'Kyosuke', 'Manabu', 'Nagisa', 'Rikuto', 'Soma', 'Teppei', 'Yoshiki', 'Zenji', 'Asuma', 'Kaito', 'Mahiro', 'Natsuki',
  'Rei', 'Shion', 'Toma', 'Daigo', 'Eisuke', 'Hinoki', 'Jiro', 'Kunio', 'Masaru', 'Nozomu', 'Renji', 'Susumu', 'Tokio',
  'Ukyo', 'Yahiko', 'Ayumu', 'Botan', 'Kiyoshi', 'Shuhei',
];
const SCHOOL_PREFIX = [
  'Akane', 'Shirogane', 'Mizunara', 'Kazami', 'Hoshimi', 'Tsukikage', 'Hibari', 'Yukishiro', 'Kumori', 'Matsuba',
  'Takezono', 'Namiori', 'Iwatsubame', 'Morino', 'Hanabusa', 'Suzukaze', 'Asagiri', 'Tokiwa', 'Kogarashi', 'Minamo',
  'Fujishiro', 'Hayase', 'Otori', 'Seiran', 'Hakuro', 'Ryokufu', 'Tenma', 'Unabara', 'Aozora', 'Kurenai',
];
const SCHOOL_TYPE = ['High', 'High', 'High', 'Tech', 'Academy', 'Gakuen', 'North', 'Commercial'];

const BLOCKED = new Set(
  [
    // family names
    'hinata', 'kageyama', 'sawamura', 'sugawara', 'azumane', 'nishinoya', 'tanaka', 'tsukishima', 'yamaguchi', 'ennoshita',
    'kinoshita', 'narita', 'oikawa', 'iwaizumi', 'matsukawa', 'hanamaki', 'kindaichi', 'kunimi', 'yahaba', 'watari',
    'kyotani', 'kuroo', 'kozume', 'yaku', 'kai', 'yamamoto', 'fukunaga', 'inuoka', 'haiba', 'shibayama', 'bokuto', 'akaashi',
    'konoha', 'komi', 'sarukui', 'washio', 'onaga', 'ushijima', 'tendo', 'semi', 'shirabu', 'goshiki', 'ohira', 'kawanishi',
    'yamagata', 'aone', 'futakuchi', 'koganegawa', 'moniwa', 'kamasaki', 'sasaya', 'obara', 'onagawa', 'sakunami', 'miya',
    'suna', 'ojiro', 'kita', 'omimi', 'akagi', 'ginjima', 'kosaku', 'riseki', 'hoshiumi', 'hirugami', 'sakusa', 'komori',
    'iizuna', 'kiryu', 'daisho', 'numai', 'hiroo', 'terushima', 'futamata', 'bobata', 'numajiri', 'higashiyama', 'tsuchiyu',
    'nakashima', 'shimada', 'takinoue', 'ukai', 'takeda', 'shimizu', 'yachi', 'nekomata', 'naoi', 'irihata', 'mizoguchi',
    'washijo', 'anabara', 'ikejiri', 'michimiya', 'hyakuzawa', 'echigo', 'kawatabi', 'maruyama', 'kuguri', 'kunomi', 'suwa',
    'besso', 'nozawa', 'gora', 'shirofuku', 'suzumeda', 'yamiji', 'seguro', 'ogano', 'tokita', 'towada', 'kuribayashi',
    // given names
    'shoyo', 'tobio', 'daichi', 'koshi', 'asahi', 'yu', 'ryunosuke', 'chikara', 'hisashi', 'kazuhito', 'kei', 'tadashi',
    'toru', 'hajime', 'issei', 'takahiro', 'yutaro', 'akira', 'shigeru', 'shinji', 'kentaro', 'tetsuro', 'kenma', 'morisuke',
    'nobuyuki', 'taketora', 'shohei', 'so', 'lev', 'yuki', 'kotaro', 'keiji', 'akinori', 'haruki', 'yamato', 'tatsuki',
    'wataru', 'wakatoshi', 'satori', 'eita', 'reon', 'kenjiro', 'tsutomu', 'hayato', 'taichi', 'yuji', 'kazuma', 'takeharu',
    'kanji', 'kenji', 'takanobu', 'kaname', 'yasushi', 'takehito', 'koichiro', 'yutaka', 'kosuke', 'atsumu', 'osamu',
    'rintaro', 'shinsuke', 'aran', 'ren', 'michinari', 'hitoshi', 'yuto', 'heisuke', 'korai', 'sachiro', 'kiyoomi', 'motoya',
    'tsukasa', 'wakatsu', 'suguru', 'isumi', 'koji', 'yoshiya', 'naoyasu', 'akihiko', 'takeru', 'yudai', 'makoto', 'yusuke',
    'keishin', 'ittetsu', 'akiteru', 'jin', 'shunki',
    // schools
    'karasuno', 'aoba', 'johsai', 'nekoma', 'fukurodani', 'shiratorizawa', 'date', 'dateko', 'inarizaki', 'kamomedai',
    'itachiyama', 'nohebi', 'johzenji', 'wakutani', 'tokonami', 'ohgiminami', 'kakugawa', 'tsubakihara', 'mujinazaka',
    'ubugawa', 'shinzen', 'ichibayashi', 'sarukawa', 'niiyama', 'kitagawa', 'yukigaoka', 'chidoriyama', 'amemaru',
  ].map((n) => n.toLowerCase()),
);

function draw(seed: string, key: string, n: number): number {
  return seededDiceFaces(seed, `vm-name-${key}`, 1, n)[0] - 1;
}

function pickUnblocked(seed: string, key: string, make: (attempt: number) => string, taken?: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const name = make(attempt);
    if (BLOCKED.has(name.toLowerCase().split(' ')[0])) continue;
    if (taken?.has(name)) continue;
    return name;
  }
  throw new Error(`Could not generate a name for ${seed}/${key}`);
}

export function familyName(seed: string, taken?: Set<string>): string {
  return pickUnblocked(seed, 'family', (k) => {
    const p = FAMILY_PREFIX[draw(seed, `fp${k}`, FAMILY_PREFIX.length)];
    const s = FAMILY_SUFFIX[draw(seed, `fs${k}`, FAMILY_SUFFIX.length)];
    return p + s;
  }, taken);
}

export function givenName(seed: string): string {
  return pickUnblocked(seed, 'given', (k) => GIVEN[draw(seed, `g${k}`, GIVEN.length)]);
}

/** "Family Given", family name first; `takenFamilies` keeps surnames unique within a squad. */
export function playerName(seed: string, takenFamilies?: Set<string>): string {
  const family = familyName(seed, takenFamilies);
  takenFamilies?.add(family);
  return `${family} ${givenName(seed)}`;
}

export function schoolName(seed: string, taken?: Set<string>): string {
  const name = pickUnblocked(seed, 'school', (k) => {
    const p = SCHOOL_PREFIX[draw(seed, `sp${k}`, SCHOOL_PREFIX.length)];
    const t = SCHOOL_TYPE[draw(seed, `st${k}`, SCHOOL_TYPE.length)];
    return `${p} ${t}`;
  }, taken && new Set([...taken].flatMap((n) => [n, ...SCHOOL_TYPE.map((t) => `${n.split(' ')[0]} ${t}`)])));
  taken?.add(name);
  return name;
}
