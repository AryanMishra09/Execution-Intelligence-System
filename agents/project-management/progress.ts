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
  const useful = !repeated && !(VAGUE.test(update) && facts < 2);
  const ask = useful ? [] : [
    ...(PRODUCT.test(update) && !repeated ? [] : ['What is finished, and where can it be seen?']),
    ...(REMAINING.test(update) && !repeated ? [] : ['What remains, and what is the next step?']),
    ...(DATE.test(update) && !repeated ? [] : ['When will it be ready, and is anything blocking you?']),
  ];
  return { useful, repeated, ask };
}
