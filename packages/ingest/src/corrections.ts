/**
 * Footnotes that read "בספרי ספרד ואשכנז" (Sefard and Ashkenaz scrolls) give the
 * spelling this index uses. Each entry was read from Girsa's footnote of that
 * verse, one by one; `from` is the normalized word in the source text and `to`
 * is the marked spelling the footnote supplies.
 *
 * Not listed, and why:
 *  - numbers 25:11, 25:12: the footnote describes a small yud / a broken vav;
 *    the letters do not change.
 *  - deuteronomy 23:2: the footnote reads "בספרי ספרד ורוב ספרי אשכנז" (most
 *    Ashkenaz scrolls), not the Sefard-Ashkenaz reading the rule names.
 *  - every "בספרי תימן" and "בכתר ארם צובה" footnote: not the Ashkenaz reading.
 */
export interface FootnoteCorrection {
  from: string;
  to: string;
}

export const FOOTNOTE_CORRECTIONS: Record<string, FootnoteCorrection> = {
  'genesis 4:13': { from: 'מנשא', to: 'מִנְּשֽׂוֹא' },
  'genesis 7:11': { from: 'מעינת', to: 'מַעְיְנוֹת֙' },
  'genesis 9:29': { from: 'ויהיו', to: 'וַֽיְהִי֙' },
  'exodus 25:31': { from: 'תעשה', to: 'תֵּיעָשֶׂ֤ה' },
  'exodus 28:26': { from: 'האפד', to: 'הָאֵפ֖וֹד' },
  'numbers 1:17': { from: 'בשמת', to: 'בְּשֵׁמֽוֹת' },
  'numbers 10:10': { from: 'חדשיכם', to: 'חׇדְשֵׁכֶם֒' },
  'numbers 22:5': { from: 'בער', to: 'בְּע֗וֹר' },
};

/** Footnotes deliberately not applied, with the reason, for the build report. */
export const FOOTNOTES_NOT_APPLIED: Record<string, string> = {
  'numbers 25:11': 'small yud; letters unchanged',
  'numbers 25:12': 'broken vav; letters unchanged',
  'deuteronomy 23:2': 'reads בספרי ספרד ורוב ספרי אשכנז, "most Ashkenaz scrolls"',
};
