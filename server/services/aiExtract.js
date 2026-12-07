'use strict';
/**
 * Optional AI-assisted academic-calendar extraction using the Claude API.
 * Disabled unless AI_EXTRACTION_ENABLED=true (or ANTHROPIC_API_KEY is set). The result is never
 * trusted blindly: calendar.js checks every quote against the document and every date for
 * validity, and an Admin must review and confirm before anything is saved.
 */
const config = require('../config');

const KINDS = ['SEMESTER_START', 'SEMESTER_END', 'NEXT_SEMESTER_START', 'CLASS_END', 'EXAM', 'HOLIDAY', 'RESULT', 'OTHER'];
const MAX_CHARS = 400000; // calendars are a few pages; larger inputs are refused rather than truncated

const SYSTEM_PROMPT = `You extract dates from an official academic calendar of Pabna University of Science and Technology (Bangladesh).
Report only what the document states. Never infer, estimate or invent a date: when the document does not state a value, return null.
Dates in these documents are written day first (for example 12/01/2025 or 12 January 2025). Return every date as YYYY-MM-DD.
For every event, copy into source_text the exact text from the document that contains its date.
Kinds: SEMESTER_START (start of the semester or of its classes), SEMESTER_END (end of the semester), NEXT_SEMESTER_START (start of the next semester),
CLASS_END (last day of classes), EXAM (examinations, tests, viva), HOLIDAY (holidays, vacations, closures), RESULT (result publication), OTHER (anything else).
When a line gives a range, put the first day in start_date and the last day in end_date.
When something is unclear (a date without a year, two statements that disagree, a day/month order you cannot tell), leave the value null and explain it in notes.`;

function enabled() { return !!config.AI.enabled; }

function schemaFor(z) {
  const Event = z.object({
    kind: z.enum(KINDS),
    title: z.string(),
    start_date: z.string().describe('YYYY-MM-DD, exactly as stated in the document'),
    end_date: z.string().nullable().describe('YYYY-MM-DD for the last day of a range, otherwise null'),
    source_text: z.string().describe('Verbatim text from the document that contains this date'),
  });
  return z.object({
    semester_start: z.string().nullable(),
    semester_end: z.string().nullable(),
    next_semester_start: z.string().nullable(),
    events: z.array(Event),
    notes: z.array(z.string()),
  });
}

/**
 * @returns {{ data: object, model: string, fallbackUsed: boolean }}
 * Throws an Error with a user-facing message when the extraction cannot be used.
 */
async function extractCalendar(text, { semesterLabel = '' } = {}) {
  if (!enabled()) throw new Error('AI-assisted extraction is not enabled on this server.');
  if (!text || !text.trim()) throw new Error('The document has no readable text.');
  if (text.length > MAX_CHARS) throw new Error('The document is too long for AI-assisted extraction. Use the rule-based extraction and correct the preview.');

  const sdk = require('@anthropic-ai/sdk');
  const Anthropic = sdk.default ?? sdk;
  const { z } = require('zod');
  const { betaZodOutputFormat } = require('@anthropic-ai/sdk/helpers/beta/zod');
  const { zodOutputFormat } = require('@anthropic-ai/sdk/helpers/zod');
  const schema = schemaFor(z);
  const client = new Anthropic(); // credentials: ANTHROPIC_API_KEY, or an `ant auth login` profile

  const base = {
    model: config.AI.model,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: `Semester: ${semesterLabel || 'not stated'}\n\n<document>\n${text}\n</document>` }],
  };

  let response;
  try {
    // Server-side refusal fallback is enabled by default: if the model declines, the API re-runs
    // the request on a fallback model inside the same call.
    response = await client.beta.messages.parse({
      ...base,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: betaZodOutputFormat(schema) },
    });
  } catch (e) {
    if (e instanceof Anthropic.BadRequestError) {
      // Retry once on the standard endpoint (no fallback) in case the beta options are unavailable.
      try {
        response = await client.messages.parse({ ...base, output_config: { effort: 'high', format: zodOutputFormat(schema) } });
      } catch (e2) { throw friendly(e2, Anthropic); }
    } else throw friendly(e, Anthropic);
  }

  if (response.stop_reason === 'refusal') throw new Error('The AI service declined to process this document. Use the rule-based extraction.');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI response was incomplete. Use the rule-based extraction.');
  if (!response.parsed_output) throw new Error('The AI response could not be read. Use the rule-based extraction.');
  const fallbackUsed = (response.usage && Array.isArray(response.usage.iterations) ? response.usage.iterations : [])
    .some(entry => entry.type === 'fallback_message');
  return { data: response.parsed_output, model: response.model, fallbackUsed };
}

function friendly(e, Anthropic) {
  let msg;
  if (e instanceof Anthropic.AuthenticationError) msg = 'AI extraction failed: the server is not authorised for the Claude API (check ANTHROPIC_API_KEY).';
  else if (e instanceof Anthropic.RateLimitError) msg = 'AI extraction failed: the AI service is busy. Try again in a few minutes.';
  else if (e instanceof Anthropic.APIConnectionError) msg = 'AI extraction failed: the AI service could not be reached.';
  else if (e instanceof Anthropic.APIError) msg = `AI extraction failed (AI service error ${e.status || ''}).`.replace(' )', ')');
  else msg = `AI extraction failed: ${e.message}`;
  const err = new Error(msg); err.cause = e;
  return err;
}

module.exports = { enabled, extractCalendar, KINDS, SYSTEM_PROMPT };
