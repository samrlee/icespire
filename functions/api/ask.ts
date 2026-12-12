// POST /api/ask — "Ask the Chronicle".
//
// A Cloudflare Pages Function. It retrieves the handful of published entries
// that bear on a question, hands only those to Llama 3.3 70B through the
// Workers AI binding, and returns the answer with the entries it drew from.
//
// Three things shape this file, all of them measured rather than assumed
// (see docs/ROADMAP.md for the probe results):
//
//  - The model's context window is 24,000 tokens and Cloudflare counts
//    `max_tokens` against it: exceed the sum and the call fails 413/5021.
//    The whole campaign is ~27,600 real tokens, so it does NOT fit; retrieval
//    is what makes this work at all, not an optimisation.
//  - Retrieval also makes it cheap. Observed cost is ~124 Neurons per
//    question at these prompt sizes, so the free 10,000/day is ~80 questions.
//  - There is no API key anywhere here. The binding is the credential, so
//    there is nothing to leak and nothing to rotate.
//
// Spoiler-safety is inherited, not re-implemented: the model can only ever see
// documents that /search-index.json was allowed to contain, and that index is
// built from published entries only (src/lib/search-index.ts).

import { buildAskContext } from '../../src/lib/ask-context.ts';
import { index } from '../../src/lib/search-rank.ts';
import { retrieveAsk } from '../../src/lib/ask-retrieval.ts';
import { acceptsAskOrigin, AskBodyTooLarge, readAskBody } from '../../src/lib/ask-request.ts';
import type { Indexed, SearchDoc } from '../../src/lib/search-rank';
import { corpusVersion, EVIDENCE_RULES, safeSourceHref, withDeadline } from '../../src/lib/ask-safety.ts';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

/** Measured ceiling for MODEL: input + max_tokens must stay under this. */
const CONTEXT_LIMIT = 24_000;
const MAX_OUTPUT = 400;
/** Room for the system rules, the question, and estimate drift. */
const SAFETY_MARGIN = 1_500;
/**
 * What we will actually spend on retrieved entries. Five typical entries run
 * ~5,000 tokens, so 12,000 is roomy; the ceiling is what keeps us legal if
 * MAX_OUTPUT or the budget is ever raised without re-checking the arithmetic.
 */
const CONTEXT_BUDGET = Math.min(12_000, CONTEXT_LIMIT - MAX_OUTPUT - SAFETY_MARGIN);

const MAX_QUESTION_CHARS = 400;
const MAX_ENTRIES = 5;

const NOT_RECORDED = 'The chronicle does not record that.';

// Three failure modes pull against each other here, and the wording is tuned
// for all of them. Too loose and the model answers from its knowledge of the
// published module, telling players what is inside places they have never
// found. Too strict and it refuses questions the chronicle plainly answers
// because the reader said "the mine" where the recap says "the ruin" — which
// is exactly what the first live question did. And given licence to say what
// is missing, it will hedge a good answer by opening with a disclaimer that
// its own next sentence contradicts, which reads as evasion on a page whose
// whole job is to be the record.
const SYSTEM_RULES = [
  EVIDENCE_RULES,
  'You are the chronicler of a Dungeons & Dragons campaign website.',
  'Answer using ONLY the chronicle entries given below.',
  'For questions about the last or latest session, name its session number from the supplied entry.',
  'Never invent names, events, places, or details, and never use knowledge of the',
  'published Dragon of Icespire Peak module — if it is not in the entries, it has',
  'not happened to this party yet and must not be mentioned.',
  'Readers rarely use the chronicle\'s exact words. Match on meaning rather than',
  'wording: if the entries describe what was asked about under another name, that',
  'is an answer, and you should give it.',
  'When the entries answer the question, answer it directly. Never open by saying',
  'what the chronicle does not record, and never hedge an answer you can give.',
  'What someone is recorded saying or intending is an answer about their reasons,',
  'not a gap in the record.',
  `Only when the entries cover none of it, say "${NOT_RECORDED}", and then add one`,
  'sentence on what they do record nearby, if anything is close.',
  'Never speculate about what happens next or about what the party has not found.',
  'Be concise: three sentences at most, in the past tense, no headings or lists.',
].join(' ');

interface AiBinding {
  run(
    model: string,
    input: { messages: { role: string; content: string }[]; max_tokens?: number }
  ): Promise<{ response?: string; usage?: Record<string, unknown> }>;
}

interface Env {
  AI?: AiBinding;
}

interface FunctionContext {
  request: Request;
  env: Env;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

// Kept warm across requests on the same isolate; the index only changes on a
// deploy, which starts a new one.
let cachedIndex: Indexed[] | null = null;
let cachedVersion = '';

async function loadIndex(request: Request): Promise<Indexed[]> {
  if (cachedIndex) return cachedIndex;
  const res = await fetch(new URL('/search-index.json', request.url).toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`index fetch failed: ${res.status}`);
  const raw = (await res.json()) as SearchDoc[];
  if (!Array.isArray(raw) || raw.some(doc => !doc || !safeSourceHref(doc.href)
    || typeof doc.text !== 'string' || typeof doc.title !== 'string' || typeof doc.kind !== 'string'
    || ['sub', 'summary', 'parentTitle', 'sceneLabel'].some(field => doc[field as keyof SearchDoc] !== undefined && typeof doc[field as keyof SearchDoc] !== 'string')
    || (doc.sessionNumber !== undefined && (!Number.isSafeInteger(doc.sessionNumber) || doc.sessionNumber < 0))
    || (doc.currentState !== undefined && typeof doc.currentState !== 'boolean'))) throw new Error('Invalid source index');
  cachedVersion = await corpusVersion(raw);
  // Ordinary questions use linked parts; numbered overviews can use a recap's
  // authored summary. Keep both available without supplying duplicate prose.
  cachedIndex = index(raw);
  return cachedIndex;
}

export const onRequestPost = async (context: FunctionContext): Promise<Response> => {
  const { request, env } = context;

  // Same-origin only. Not a security boundary on its own — it just keeps the
  // endpoint from being trivially embedded in someone else's page.
  if (!acceptsAskOrigin(request)) {
    return json({ error: 'Cross-origin requests are not accepted.' }, 403);
  }

  if (!env.AI) {
    return json(
      { error: 'The chronicler is not configured on this deployment.' },
      503
    );
  }

  let question = '';
  try {
    const body = await readAskBody(request);
    if (body && typeof body === 'object' && !Array.isArray(body) && 'question' in body) {
      question = typeof body.question === 'string' ? body.question.trim() : '';
    }
  } catch (error) {
    if (error instanceof AskBodyTooLarge) {
      return json({ error: 'The question request is too large.' }, 413);
    }
    return json({ error: 'Expected a JSON body.' }, 400);
  }

  if (question.length === 0) return json({ error: 'Ask something first.' }, 400);
  if (question.length > MAX_QUESTION_CHARS) {
    return json({ error: `Keep it under ${MAX_QUESTION_CHARS} characters.` }, 400);
  }

  let docs: Indexed[];
  try {
    docs = await loadIndex(request);
  } catch {
    return json({ error: 'The chronicle could not be read just now.' }, 502);
  }

  const { hits, terms } = retrieveAsk(docs, question, MAX_ENTRIES);

  // Nothing relevant: say so rather than asking a model to confirm it. Honest,
  // instant, and it spends no Neurons on questions the chronicle can't answer.
  if (hits.length === 0) {
    return json({ answer: NOT_RECORDED, sources: [], consulted: 0, corpusVersion: cachedVersion });
  }

  const { text, used, passages, tokens } = buildAskContext(hits, terms, CONTEXT_BUDGET);
  if (used.length === 0) {
    return json({ answer: NOT_RECORDED, sources: [], consulted: 0, corpusVersion: cachedVersion });
  }

  let answer: string;
  try {
    const result = await withDeadline(env.AI.run(MODEL, {
      messages: [
        { role: 'system', content: `${SYSTEM_RULES}\n\nCHRONICLE ENTRIES:\n\n${text}` },
        { role: 'user', content: question },
      ],
      max_tokens: MAX_OUTPUT,
    }), 20_000);
    answer = (result.response ?? '').trim();
  } catch {
    // Out of Neurons for the day, or the model is briefly unavailable. The
    // reader still has search, so point them at it rather than at an error.
    return json(
      { error: 'The chronicler is resting. Search still works — try the search results.' },
      503
    );
  }

  if (!answer) {
    return json({ error: 'The chronicler had nothing to say. Try rephrasing.' }, 502);
  }

  return json({
    answer,
    corpusVersion: cachedVersion,
    // Only the entries the model actually read, so a citation can't point at
    // something it never saw.
    sources: passages.map(({ doc, excerpt }) => ({ title: doc.title, kind: doc.kind, href: doc.href, excerpt })),
    consulted: used.length,
    contextTokens: tokens,
  });
};

// A bare GET is a person poking the URL, not the site calling it.
export const onRequestGet = (): Response =>
  json({ error: 'POST a JSON body of {"question": "..."} to ask.' }, 405);
