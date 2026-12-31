import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

interface PromptResult {
  description: string;
  messages: { role: 'user'; content: { type: 'text'; text: string } }[];
}

interface PromptConfig {
  title: string;
  description: string;
  argsSchema: Record<string, z.ZodTypeAny>;
}

function addPrompt<Args>(
  server: McpServer,
  name: string,
  config: PromptConfig,
  handler: (args: Args) => PromptResult,
): void {
  const register = (server as unknown as {
    registerPrompt: (promptName: string, promptConfig: unknown, callback: (args: unknown) => unknown) => unknown;
  }).registerPrompt.bind(server);
  register(name, config, handler as (args: unknown) => unknown);
}

const simchaArgs = {
  names: z.string().describe('One to five Hebrew names, comma or + separated, e.g. חיים + שרה'),
  occasion: z.string().optional().describe('Kind of simcha, e.g. bar-mitzvah, wedding or birthday'),
  date: z.string().optional().describe('Civil date of the simcha as YYYY-MM-DD, e.g. 2026-03-15'),
};
type SimchaPromptArgs = z.infer<z.ZodObject<typeof simchaArgs>>;

const dafArgs = {
  name: z.string().optional().describe('A Hebrew name, e.g. משה'),
};
type DafPromptArgs = z.infer<z.ZodObject<typeof dafArgs>>;

export function registerPrompts(server: McpServer): void {
  addPrompt<SimchaPromptArgs>(
    server,
    'vort_for_a_simcha',
    {
      title: 'A vort for a simcha',
      description: 'Prepares a gematria vort for a simcha from the names, with the occasion and date when given.',
      argsSchema: simchaArgs,
    },
    (args) => ({
      description: 'A vort for a simcha',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'I need a vort for a simcha.',
              `Names: ${args.names}`,
              `Occasion: ${args.occasion ?? 'a simcha'}`,
              `Date: ${args.date ?? 'not given'}`,
              '',
              'Use the simcha_vort tool with these names, the occasion and the date. Names may be written in Hebrew or in English; whenever an English spelling is read as Hebrew, tell the user which spelling was assumed and offer the other spellings when they change the number. Then write a real vort in a simple, friendly shape: the idea in a sentence or two, the best single match with its value, source and English pasuk, why the name and the phrase connect, and a short warm takeaway. Keep it short and fun — one strong match, not a list of statistics. Quote every source together with the pasuk, mention rarity in one plain sentence, make clear it is a suggested reading and not a proof, and do not claim a match says something about the person. End by offering to show more: other matches, the sources, or the full list.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  addPrompt<DafPromptArgs>(
    server,
    'daf_and_parsha',
    {
      title: 'Daf and parsha',
      description: 'What is on today\'s daf and this week\'s parsha, made personal with a name when given.',
      argsSchema: dafArgs,
    },
    (args) => ({
      description: 'Today\'s daf and this week\'s parsha',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'Tell me what is on today\'s daf and this week\'s parsha.',
              args.name ? `My name is ${args.name}.` : '',
              `Use the gematria_today tool${args.name ? ' with q set to my name' : ''}. If the name is written in English, tell me which Hebrew spelling was assumed. Answer like a person: start with today's parsha and daf and the find of the day in a few short, simple sentences, quoting each source with its pasuk. Keep extra details out and offer them at the end as follow-ups. Never compute gematria yourself.`,
            ]
              .filter(Boolean)
              .join('\n'),
          },
        },
      ],
    }),
  );
}
