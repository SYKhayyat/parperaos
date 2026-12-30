export type SpellSource = 'name_list' | 'transliteration';

export interface SpellResult {
  from: SpellSource;
  options: string[];
}

interface NameEntry {
  he: string[];
  en: string[];
}

// Common names, men and women, from Tanach and today, with their usual English spellings.
// he[0] is the preferred spelling; the rest are accepted alternatives.
const NAME_ENTRIES: NameEntry[] = [
  { he: ['אברהם'], en: ['Abraham', 'Avraham', 'Avrom'] },
  { he: ['יצחק'], en: ['Isaac', 'Yitzchak', 'Yitzhak', 'Yitzchok', 'Itzchak'] },
  { he: ['יעקב'], en: ['Jacob', 'Yaakov', "Ya'akov", 'Yankel'] },
  { he: ['משה'], en: ['Moses', 'Moshe', 'Mosheh', 'Moishe'] },
  { he: ['אהרן', 'אהרון'], en: ['Aaron', 'Aharon', 'Ahron'] },
  { he: ['יוסף'], en: ['Joseph', 'Yosef', 'Yossef', 'Yoseph'] },
  { he: ['יהושע'], en: ['Joshua', 'Yehoshua', 'Yoshua'] },
  { he: ['דוד'], en: ['David', 'Dovid'] },
  { he: ['שלמה'], en: ['Solomon', 'Shlomo', 'Salomon'] },
  { he: ['שמואל'], en: ['Samuel', 'Shmuel'] },
  { he: ['שאול'], en: ['Saul', 'Shaul'] },
  { he: ['יהונתן', 'יונתן'], en: ['Jonathan', 'Yonatan', 'Yehonatan', 'Yonoson'] },
  { he: ['נתן'], en: ['Nathan', 'Natan', 'Nosson'] },
  { he: ['גד'], en: ['Gad'] },
  { he: ['אשר'], en: ['Asher'] },
  { he: ['נפתלי'], en: ['Naphtali', 'Naftali'] },
  { he: ['דן'], en: ['Dan'] },
  { he: ['יהודה'], en: ['Judah', 'Yehuda', 'Yehudah'] },
  { he: ['בנימין'], en: ['Benjamin', 'Binyamin', 'Benyamin'] },
  { he: ['ראובן'], en: ['Reuben', 'Reuven'] },
  { he: ['שמעון'], en: ['Simeon', 'Shimon', 'Simon'] },
  { he: ['לוי'], en: ['Levi', 'Levy'] },
  { he: ['יששכר'], en: ['Issachar', 'Yissachar', 'Yisachar'] },
  { he: ['זבולון'], en: ['Zebulun', 'Zevulun'] },
  { he: ['מנשה'], en: ['Manasseh', 'Menashe', 'Menasheh'] },
  { he: ['אפרים'], en: ['Ephraim', 'Efraim'] },
  { he: ['עמרם'], en: ['Amram'] },
  { he: ['אליעזר'], en: ['Eliezer'] },
  { he: ['אלעזר'], en: ['Eleazar', 'Elazar'] },
  { he: ['פינחס', 'פנחס'], en: ['Phinehas', 'Pinchas', 'Pinhas'] },
  { he: ['ישעיהו', 'ישעיה'], en: ['Isaiah', 'Yeshayahu', 'Yeshaya'] },
  { he: ['ירמיהו', 'ירמיה'], en: ['Jeremiah', 'Yirmiyahu', 'Yirmiya'] },
  { he: ['יחזקאל'], en: ['Ezekiel', 'Yechezkel'] },
  { he: ['דניאל'], en: ['Daniel'] },
  { he: ['הושע'], en: ['Hosea', 'Hoshea'] },
  { he: ['יואל'], en: ['Joel', 'Yoel'] },
  { he: ['עמוס'], en: ['Amos'] },
  { he: ['מיכה'], en: ['Micah', 'Micha', 'Michah'] },
  { he: ['צפניה'], en: ['Zephaniah', 'Tzefanya'] },
  { he: ['חגי'], en: ['Haggai', 'Chaggai', 'Hagai'] },
  { he: ['זכריה', 'זכריהו'], en: ['Zechariah', 'Zecharya'] },
  { he: ['מלאכי'], en: ['Malachi'] },
  { he: ['עזרא'], en: ['Ezra'] },
  { he: ['נחמיה'], en: ['Nehemiah', 'Nechemya'] },
  { he: ['מרדכי'], en: ['Mordechai', 'Mordecai', 'Mordechay'] },
  { he: ['איוב'], en: ['Job', 'Iyov'] },
  { he: ['בעז'], en: ['Boaz'] },
  { he: ['ישי'], en: ['Jesse', 'Yishai', 'Yishay'] },
  { he: ['כלב'], en: ['Caleb', 'Kalev', 'Calev'] },
  { he: ['גדעון'], en: ['Gideon', 'Gidon'] },
  { he: ['שמשון'], en: ['Samson', 'Shimshon'] },
  { he: ['עלי'], en: ['Eli'] },
  { he: ['אלקנה'], en: ['Elkana', 'Elkanah'] },
  { he: ['אבנר'], en: ['Avner', 'Abner'] },
  { he: ['אמנון'], en: ['Amnon'] },
  { he: ['אבשלום'], en: ['Absalom', 'Avshalom'] },
  { he: ['חזקיהו', 'חזקיה'], en: ['Hezekiah', 'Chizkiya', 'Chizkiyahu', 'Hizkiya'] },
  { he: ['יאשיהו', 'יאשיה'], en: ['Josiah', 'Yoshiyahu', 'Yoshiya'] },
  { he: ['גדליה', 'גדליהו'], en: ['Gedaliah', 'Gedalia'] },
  { he: ['יואב'], en: ['Yoav', 'Joab'] },
  { he: ['יונה'], en: ['Yonah', 'Jonah'] },
  { he: ['אדם'], en: ['Adam'] },
  { he: ['שת'], en: ['Seth', 'Shet'] },
  { he: ['אנוש'], en: ['Enosh'] },
  { he: ['נח'], en: ['Noah', 'Noach'] },
  { he: ['שם'], en: ['Shem'] },
  { he: ['יפת'], en: ['Japheth', 'Yefet'] },
  { he: ['נמרוד'], en: ['Nimrod'] },
  { he: ['לוט'], en: ['Lot'] },
  { he: ['עשו'], en: ['Esau'] },
  { he: ['ישמעאל'], en: ['Ishmael', 'Yishmael'] },
  { he: ['פרץ'], en: ['Peretz', 'Perez'] },
  { he: ['זרח'], en: ['Zerach', 'Zerah'] },
  { he: ['עקיבא'], en: ['Akiva', 'Akiba'] },
  { he: ['יוחנן'], en: ['Yochanan'] },
  { he: ['נחמן'], en: ['Nachman'] },
  { he: ['נחום'], en: ['Nahum', 'Nachum'] },
  { he: ['מאיר'], en: ['Meir', 'Mayer', 'Meyer'] },
  { he: ['מנחם'], en: ['Menachem'] },
  { he: ['חיים'], en: ['Chaim', 'Haim', 'Chayim', 'Hayim'] },
  { he: ['ישראל'], en: ['Yisrael', 'Israel', 'Yisroel'] },
  { he: ['שלום'], en: ['Shalom', 'Sholom'] },
  { he: ['שמחה'], en: ['Simcha', 'Simchah'] },
  { he: ['רפאל'], en: ['Refael', 'Raphael', 'Rafael'] },
  { he: ['גבריאל'], en: ['Gavriel', 'Gabriel'] },
  { he: ['מיכאל'], en: ['Michael', 'Michoel'] },
  { he: ['אורי'], en: ['Uri'] },
  { he: ['אוריאל'], en: ['Uriel'] },
  { he: ['יחיאל'], en: ['Yechiel'] },
  { he: ['חנוך'], en: ['Chanoch', 'Enoch', 'Hanokh'] },
  { he: ['שבתי'], en: ['Shabtai', 'Shabsai'] },
  { he: ['צבי'], en: ['Tzvi', 'Zvi', 'Tsvi'] },
  { he: ['דב'], en: ['Dov'] },
  { he: ['אריה'], en: ['Aryeh', 'Arieh', 'Arie'] },
  { he: ['ארי'], en: ['Ari'] },
  { he: ['זאב'], en: ['Zev', "Ze'ev"] },
  { he: ['טוביה'], en: ['Tuvia', 'Tuvya', 'Tobias'] },
  { he: ['יאיר'], en: ['Yair', 'Jair'] },
  { he: ['אורן'], en: ['Oren'] },
  { he: ['עומר'], en: ['Omer'] },
  { he: ['איתן'], en: ['Eitan', 'Ethan'] },
  { he: ['נועם'], en: ['Noam'] },
  { he: ['עמית'], en: ['Amit'] },
  { he: ['גיא'], en: ['Guy', 'Gai'] },
  { he: ['טל'], en: ['Tal'] },
  { he: ['גל'], en: ['Gal'] },
  { he: ['ניר'], en: ['Nir'] },
  { he: ['תומר'], en: ['Tomer'] },
  { he: ['ברק'], en: ['Barak'] },
  { he: ['ארז'], en: ['Erez'] },
  { he: ['רותם'], en: ['Rotem'] },
  { he: ['שי'], en: ['Shai', 'Shay'] },
  { he: ['אלעד'], en: ['Elad'] },
  { he: ['ליאור'], en: ['Lior'] },
  { he: ['אמיר'], en: ['Amir'] },
  { he: ['אהוד'], en: ['Ehud'] },
  { he: ['דורון'], en: ['Doron'] },
  { he: ['זוהר'], en: ['Zohar'] },
  { he: ['שחר'], en: ['Shachar', 'Shahar'] },
  { he: ['עמיחי'], en: ['Amichai'] },
  { he: ['ידידיה'], en: ['Yedidya'] },
  { he: ['נתנאל'], en: ['Netanel', 'Nethanel'] },
  { he: ['כהן'], en: ['Cohen', 'Kohen'] },
  { he: ['בן'], en: ['Ben'] },
  { he: ['בת'], en: ['Bat', 'Bas'] },
  { he: ['שבע'], en: ['Sheva'] },

  { he: ['שרה'], en: ['Sarah', 'Sara'] },
  { he: ['רבקה'], en: ['Rebecca', 'Rivka', 'Rivkah', 'Rebekah'] },
  { he: ['רחל'], en: ['Rachel', 'Rochel'] },
  { he: ['לאה'], en: ['Leah', 'Lea'] },
  { he: ['הגר'], en: ['Hagar'] },
  { he: ['דינה'], en: ['Dinah', 'Dina'] },
  { he: ['תמר'], en: ['Tamar'] },
  { he: ['מרים'], en: ['Miriam', 'Miryam', 'Myriam'] },
  { he: ['יוכבד'], en: ['Jochebed', 'Yocheved'] },
  { he: ['שפרה'], en: ['Shifra', 'Shifrah'] },
  { he: ['פועה'], en: ['Puah'] },
  { he: ['אלישבע'], en: ['Elisheva', 'Elizabeth'] },
  { he: ['דבורה'], en: ['Deborah', 'Dvora', 'Devorah', 'Dvorah'] },
  { he: ['יעל'], en: ['Yael', 'Jael'] },
  { he: ['חנה'], en: ['Hannah', 'Chana', 'Hanna', 'Chanah'] },
  { he: ['פנינה'], en: ['Penina', 'Peninah'] },
  { he: ['אביגיל'], en: ['Abigail', 'Avigail', 'Avigayil'] },
  { he: ['מיכל'], en: ['Michal'] },
  { he: ['בת שבע'], en: ['Bathsheba', 'Batsheva', 'Bath-Sheba', 'Bat-Sheva'] },
  { he: ['רות'], en: ['Ruth', 'Rut'] },
  { he: ['נעמי'], en: ['Naomi'] },
  { he: ['ערפה'], en: ['Orpah'] },
  { he: ['אסתר'], en: ['Esther', 'Ester'] },
  { he: ['ושתי'], en: ['Vashti'] },
  { he: ['יהודית'], en: ['Judith', 'Yehudit'] },
  { he: ['דלילה'], en: ['Delilah', 'Delila'] },
  { he: ['ציפורה', 'צפורה'], en: ['Zipporah', 'Tzipora', 'Tzippora', 'Tziporah', 'Zippora'] },
  { he: ['בלהה'], en: ['Bilhah', 'Bilha'] },
  { he: ['זלפה'], en: ['Zilpah', 'Zilpa'] },
  { he: ['עדינה'], en: ['Adina'] },
  { he: ['אביבה'], en: ['Aviva'] },
  { he: ['עליזה'], en: ['Aliza'] },
  { he: ['איילת'], en: ['Ayelet'] },
  { he: ['איילה'], en: ['Ayala'] },
  { he: ['ברכה'], en: ['Bracha', 'Brocha'] },
  { he: ['בתיה'], en: ['Batya', 'Basya', 'Batyah'] },
  { he: ['חוה'], en: ['Chava', 'Hava', 'Eve'] },
  { he: ['דליה'], en: ['Dalia', 'Daliya'] },
  { he: ['דנה'], en: ['Dana'] },
  { he: ['דניאלה'], en: ['Daniela', 'Daniella'] },
  { he: ['דורית'], en: ['Dorit'] },
  { he: ['אפרת'], en: ['Efrat'] },
  { he: ['אילנה'], en: ['Ilana'] },
  { he: ['אלנה'], en: ['Elana'] },
  { he: ['גלית'], en: ['Galit'] },
  { he: ['גילה'], en: ['Gila'] },
  { he: ['הדר'], en: ['Hadar'] },
  { he: ['הדסה'], en: ['Hadassah', 'Hadasa'] },
  { he: ['הילה'], en: ['Hila'] },
  { he: ['עירית'], en: ['Irit'] },
  { he: ['קרן'], en: ['Keren'] },
  { he: ['ליאת'], en: ['Liat'] },
  { he: ['לימור'], en: ['Limor'] },
  { he: ['מירב', 'מרב'], en: ['Meirav', 'Merav'] },
  { he: ['מיטל'], en: ['Meital'] },
  { he: ['מורן'], en: ['Moran'] },
  { he: ['נועה'], en: ['Noa'] },
  { he: ['נילי'], en: ['Nili'] },
  { he: ['נורית'], en: ['Nurit'] },
  { he: ['עופרה'], en: ['Ofra'] },
  { he: ['אורלי'], en: ['Orly'] },
  { he: ['אסנת'], en: ['Osnat', 'Asenath'] },
  { he: ['רינה'], en: ['Rina'] },
  { he: ['רונית'], en: ['Ronit'] },
  { he: ['שרית'], en: ['Sarit'] },
  { he: ['שני'], en: ['Shani'] },
  { he: ['שלומית'], en: ['Shlomit'] },
  { he: ['שושנה'], en: ['Shoshana', 'Shoshanna', 'Susanna', 'Susannah'] },
  { he: ['סיגל'], en: ['Sigal'] },
  { he: ['טליה'], en: ['Talia'] },
  { he: ['תמי'], en: ['Tami', 'Tammi'] },
  { he: ['טובה'], en: ['Tova', 'Tovah'] },
  { he: ['צופיה'], en: ['Tzofia', 'Zofia'] },
  { he: ['ירדנה'], en: ['Yardena'] },
  { he: ['עדי'], en: ['Adi'] },
  { he: ['חן'], en: ['Chen', 'Hen'] },
  { he: ['מלכה'], en: ['Malka'] },
  { he: ['מרגלית'], en: ['Margalit'] },
  { he: ['ניצן'], en: ['Nitzan'] },
  { he: ['ספיר'], en: ['Sapir'] },
  { he: ['שירה'], en: ['Shira'] },
  { he: ['שירי'], en: ['Shiri'] },
  { he: ['סיון'], en: ['Sivan'] },
  { he: ['תהלה', 'תהילה'], en: ['Tehila', 'Tehilla'] },
  { he: ['ירדן'], en: ['Yarden'] },
  { he: ['חגית'], en: ['Hagit'] },
  { he: ['הדס'], en: ['Hadas'] },
  { he: ['גולדה'], en: ['Golda'] },
  { he: ['נחמה'], en: ['Nechama'] },
  { he: ['סימה'], en: ['Sima'] },
  { he: ['ורד'], en: ['Vered'] },
  { he: ['זהבה'], en: ['Zehava', 'Zahava'] },
  { he: ['נוגה'], en: ['Noga'] },
  { he: ['אורית'], en: ['Orit'] },
  { he: ['אורנה'], en: ['Orna'] },
  { he: ['עינת'], en: ['Einat'] },
  { he: ['סמדר'], en: ['Smadar'] },
  { he: ['אביטל'], en: ['Avital'] },
  { he: ['יפה'], en: ['Yaffa', 'Jaffa'] },
  { he: ['תקוה', 'תקווה'], en: ['Tikva', 'Tikvah'] },
  { he: ['גאולה'], en: ['Geula', 'Geulah'] },
];

const MAX_OPTIONS = 4;

function foldKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '');
}

const NAME_INDEX = new Map<string, string[]>();
for (const entry of NAME_ENTRIES) {
  for (const en of entry.en) NAME_INDEX.set(foldKey(en), entry.he);
}

interface WordResult {
  options: string[];
  from: SpellSource;
}

const DIGRAPHS: Record<string, [string, number][]> = {
  sh: [['ש', 0]],
  tz: [['צ', 0]],
  ts: [['צ', 0]],
  ch: [['ח', 0], ['כ', 1]],
  ph: [['פ', 0]],
  th: [['ת', 0], ['ט', 1]],
  kh: [['כ', 0], ['ח', 1]],
  ck: [['ק', 0]],
  ee: [['י', 0], ['יי', 1]],
  ea: [['י', 0]],
  oo: [['ו', 0], ['וו', 1]],
  ou: [['ו', 0], ['או', 1]],
  oa: [['ו', 0]],
  ai: [['יי', 0], ['י', 1]],
  ay: [['יי', 0], ['י', 1]],
  ey: [['יי', 0], ['י', 1]],
  ei: [['אי', 0], ['י', 1]],
  oy: [['וי', 0]],
  au: [['או', 0]],
};

const CONSONANTS = new Set('bcdfghjklmnpqrstvwxyz'.split(''));
const FINAL_FORMS: Record<string, string> = { כ: 'ך', מ: 'ם', נ: 'ן', פ: 'ף', צ: 'ץ' };

function collapse(word: string): string {
  let out = '';
  for (const ch of word) {
    if (out !== '' && out[out.length - 1] === ch && CONSONANTS.has(ch)) continue;
    out += ch;
  }
  return out;
}

function charOptions(word: string, i: number): [string, number][] {
  const ch = word[i];
  const last = i === word.length - 1;
  switch (ch) {
    case 'a':
      if (i === 0) return [['א', 0], ['', 1]];
      if (last) return [['ה', 0], ['א', 1], ['', 1]];
      return [['', 0], ['א', 1]];
    case 'e':
      if (i === 0) return [['א', 0], ['ע', 1]];
      if (last) return [['ה', 0], ['א', 1], ['', 1]];
      return [['', 0], ['א', 1], ['י', 2]];
    case 'i':
      if (i === 0) return [['אי', 0], ['א', 1]];
      return [['י', 0], ['', 1]];
    case 'o':
      if (i === 0) return [['או', 0], ['א', 1]];
      return [['ו', 0], ['', 1]];
    case 'u':
      if (i === 0) return [['או', 0], ['א', 1]];
      return [['ו', 0], ['', 1]];
    case 'h':
      if (i === 0) return [['ה', 0], ['ח', 1]];
      return [['ה', 0], ['', 1]];
    case 'c': {
      const next = word[i + 1] ?? '';
      return next !== '' && 'eiy'.includes(next) ? [['ס', 0], ['כ', 1]] : [['ק', 0], ['כ', 1]];
    }
    case 'b': return [['ב', 0]];
    case 'd': return [['ד', 0]];
    case 'f': return [['פ', 0]];
    case 'g': return [['ג', 0]];
    case 'j': return [['ג', 0]];
    case 'k': return [['ק', 0], ['כ', 1]];
    case 'l': return [['ל', 0]];
    case 'm': return [['מ', 0]];
    case 'n': return [['נ', 0]];
    case 'p': return [['פ', 0]];
    case 'q': return [['ק', 0]];
    case 'r': return [['ר', 0]];
    case 's': return [['ס', 0]];
    case 't': return [['ט', 0], ['ת', 1]];
    case 'v': return [['ו', 0], ['ב', 1]];
    case 'w': return [['ו', 0]];
    case 'x': return [['קס', 0]];
    case 'y': return [['י', 0]];
    case 'z': return [['ז', 0], ['צ', 1]];
    default: return [['', 0]];
  }
}

function finalize(word: string): string {
  if (word === '') return word;
  const chars = [...word];
  const lastCh = chars[chars.length - 1];
  const final = FINAL_FORMS[lastCh];
  if (final) chars[chars.length - 1] = final;
  return chars.join('');
}

const MAX_STATES = 32;

function prune(states: { he: string; cost: number }[]): { he: string; cost: number }[] {
  const best = new Map<string, number>();
  const order: string[] = [];
  for (const st of states) {
    const known = best.get(st.he);
    if (known === undefined) {
      best.set(st.he, st.cost);
      order.push(st.he);
    } else if (st.cost < known) {
      best.set(st.he, st.cost);
    }
  }
  return order
    .map((he) => ({ he, cost: best.get(he)! }))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, MAX_STATES);
}

function transliterateWord(text: string): string[] {
  const word = collapse(text.toLowerCase().replace(/[^a-z]/g, ''));
  if (word === '') return [];
  let states: { he: string; cost: number }[] = [{ he: '', cost: 0 }];
  let i = 0;
  while (i < word.length) {
    const pair = word.slice(i, i + 2);
    const digraph = DIGRAPHS[pair];
    const step = digraph ? 2 : 1;
    const choices = digraph ?? charOptions(word, i);
    const next: { he: string; cost: number }[] = [];
    for (const st of states) {
      for (const [he, cost] of choices) next.push({ he: st.he + he, cost: st.cost + cost });
    }
    states = prune(next);
    i += step;
  }
  return prune(states.map((st) => ({ he: finalize(st.he), cost: st.cost })))
    .map((st) => st.he)
    .filter((he) => he !== '')
    .slice(0, MAX_OPTIONS);
}

function combine(choices: string[][]): string[] {
  const base = choices.map((c) => c[0]).join(' ');
  const out = [base];
  const seen = new Set([base]);
  for (let i = 0; i < choices.length && out.length < MAX_OPTIONS; i++) {
    for (let j = 1; j < choices[i].length && out.length < MAX_OPTIONS; j++) {
      const words = choices.map((c) => c[0]);
      words[i] = choices[i][j];
      const option = words.join(' ');
      if (seen.has(option)) continue;
      seen.add(option);
      out.push(option);
    }
  }
  return out;
}

function resolveWord(text: string): WordResult {
  const listed = NAME_INDEX.get(foldKey(text));
  if (listed) return { options: [...listed], from: 'name_list' };
  if (/[-–]/.test(text)) {
    const pieces = text.split(/[-–]/).filter((p) => p !== '');
    if (pieces.length > 1) {
      const results = pieces.map(resolveWord);
      if (results.every((r) => r.options.length > 0)) {
        return {
          options: combine(results.map((r) => r.options)),
          from: results.every((r) => r.from === 'name_list') ? 'name_list' : 'transliteration',
        };
      }
    }
  }
  return { options: transliterateWord(text), from: 'transliteration' };
}

// Reads English letters as Hebrew: a known English spelling of a common name comes from
// the name list, anything else is spelled by rule. Options are best first, at most 4,
// and a multi-word input varies one word at a time.
export function spell(latin: string): SpellResult {
  const pieces = latin.trim().split(/\s+/).filter((part) => part !== '');
  const resolved: WordResult[] = [];
  for (const part of pieces) {
    const result = resolveWord(part);
    if (result.options.length > 0) resolved.push(result);
  }
  if (resolved.length === 0) return { from: 'transliteration', options: [] };
  return {
    from: resolved.every((r) => r.from === 'name_list') ? 'name_list' : 'transliteration',
    options: combine(resolved.map((r) => r.options)),
  };
}
