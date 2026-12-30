export const INSTRUCTIONS = [
  'This server answers gematria questions from an index of Tanach, the daf, and the Kitzur Baal HaTurim. Shared rules for every tool:',
  'Names and words must be in Hebrew letters. Write an English name in Hebrew first, say which spelling you used, and offer the other usual spelling (חיה / חי׳, יעקב / יעקוב), because the spelling changes the number.',
  'Values are standard gematria unless a tool names another method.',
  'Quote sources together with the pasuk.',
  'A match with a difference, or listed under nearest, is only close: say by how much, and never present it as equal.',
  'Never compute gematria yourself — ask a tool, even for a name you think you know.',
  'A match is only a word or phrase with the same number. Do not claim a match means something about the person.',
  'Rarity is reported beside every match: when someone is impressed by a common match, say how common it is.',
].join('\n');
