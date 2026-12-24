/** The reporting standard in the Project Management SOP, as plain rules. The same update always gets the same answer. */
export type Progress = { useful: boolean; repeated: boolean; ask: string[] };

const VAGUE = /\b(in progress|on ?going|being done|almost (complete|done|finished|there)|nearly (complete|done|finished)|will (finish|be done|complete) soon|working on it|on track|making progress|good progress|(going|doing) (well|fine|good)|no issues|still on it)\b/i;
const PRODUCT = /https?:\/\/|\b[A-Z]{2,}-[A-Z0-9-]*\d+\b|\bsection \d|\bpull request\b|\bbranch\b|\bdraft(ed)?\b/i;
const REMAINING = /\b(remain\w*|left to do|still (needs?|open|missing|to do)|next|not yet|then I)\b/i;
const DATE = /\b(\d{1,2}:\d{2}|\d{4}-\d{2}-\d{2}|today|tomorrow|monday|tuesday|wednesday|thursday|friday)\b/i;

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const numbers = (s: string) => new Set(s.match(/\d+/g) ?? []);

export function evaluateProgress(update: string, earlier: string[]): Progress {
  const now = words(update);
  const repeated = earlier.some((old) => {
    const before = words(old);
    const shared = [...now].filter((w) => before.has(w)).length;
    // Both directions: "the table is finished" is news after "the table is not finished yet, two rows are left".
    return now.size > 0 && shared / now.size >= 0.8 && shared / before.size >= 0.8 && [...numbers(update)].every((n) => numbers(old).has(n));
  });
  const facts = [PRODUCT, REMAINING, DATE].filter((p) => p.test(update)).length;
  // Without a work product, a next step or a time, nobody can check the update, whatever words it uses.
  const useful = !repeated && facts > (VAGUE.test(update) ? 1 : 0);
  const ask = useful ? [] : [
    ...(PRODUCT.test(update) && !repeated ? [] : ['What is finished, and where can it be seen?']),
    ...(REMAINING.test(update) && !repeated ? [] : ['What remains, and what is the next step?']),
    ...(DATE.test(update) && !repeated ? [] : ['When will it be ready, and is anything blocking you?']),
  ];
  return { useful, repeated, ask };
}

/** Rules for a text about tests. They look at each part of a sentence alone, so "The fix is in, not tested yet" has no evidence. */
const NOT_DONE = /\b(no|not|without|never|haven't|didn't|isn't|wasn't)\b.{0,25}\btest|\buntested\b/i;
const PLANNED = /\b(will|going to|to be|needs?( to)?|has to|have to|must|please|should|can you|could you|ready for|waiting for|before)\b.{0,25}\btest|\btest(s|ing|ed)?\b.{0,20}\b(missing|later|tomorrow|pending|outstanding|to do|will|should|follows?)\b/i;
const NO_FAILURE = /\bno\b.{0,20}\b(fail(ed|ing|ures?|s)?|errors?)\b/i;
const EMPTY = /^\W*(none|no|nothing|n\/?a|later|tbd|not( \w+){0,3}|)\W*$/i;
const parts = (text: string) => text.split(/[.;,!?\n]+/);
const claims = (part: string) => !EMPTY.test(part) && !PLANNED.test(part) && (NO_FAILURE.test(part) || !NOT_DONE.test(part));
/** The field for test evidence. It does not need the word "test". */
export const isEvidence = (text: string): boolean => parts(text).some(claims) && !parts(text).some((p) => NOT_DONE.test(p) && !NO_FAILURE.test(p));
/** Does a free text say how the work was tested? The reviewer judges the content. */
export const hasTestEvidence = (text: string): boolean => parts(text).some((p) => /\btest(s|ed|ing)?\b|\bci\b/i.test(p) && claims(p));
