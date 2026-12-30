export const INSTRUCTIONS = [
  'This server answers gematria questions from an index of Tanach, the daf, and the Kitzur Baal HaTurim. Shared rules for every tool:',
  'Where a tool accepts an English spelling (Moshe, Sarah), it is read as Hebrew and the answer says in assumed which spelling it assumed: always tell the user the assumed spelling and offer the other spellings it lists, because the spelling changes the number. Solve equations, letter skips and the Baal HaTurim word search still need Hebrew letters.',
  'Values are standard gematria unless a tool names another method.',
  'Quote sources together with the pasuk.',
  'A match with a difference, or listed under nearest, is only close: say by how much, and never present it as equal.',
  'Never compute gematria yourself — ask a tool, even for a name you think you know.',
  'A match is only a word or phrase with the same number. Do not claim a match means something about the person.',
  'combine_names can make almost any names match something: say that, and prefer the plainest result.',
  'Rarity is reported beside every match: when someone is impressed by a common match, say how common it is.',
].join('\n');
