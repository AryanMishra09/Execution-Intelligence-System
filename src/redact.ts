/**
 * Removes credentials and card numbers from text before it is stored, logged or sent to a model.
 * It finds known formats only. It cannot recognise every kind of personal data.
 */
const SECRETS: [RegExp, string][] = [
  [/\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[A-Za-z0-9_-]{30,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[A-Z0-9]{16}|ya29\.[A-Za-z0-9_-]{10,}|GOCSPX-[A-Za-z0-9_-]{10,})/g, '[credential removed]'],
  [/\b(bearer\s+)[A-Za-z0-9._~+/-]{16,}=*/gi, '$1[credential removed]'],
  // The name can be part of a longer one, such as DB_PASSWORD. After "=" any value is removed.
  [/\b([\w-]*(?:password|passcode|passwd|api[ _-]?key|secret|token)["']?\s*=\s*["']?)(?!\[credential)[^\s"',;}]+/gi, '$1[credential removed]'],
  [/\b([\w-]*(?:password|passcode|passwd)["']?(?:\s+is)?\s*:\s*["']?)(?!\[credential)[^\s"',;}]+/gi, '$1[credential removed]'],
  // "API key: Ananya has to send it" and "the secret is that ..." are normal speech, so here the value needs a digit or a great length.
  [/\b([\w-]*(?:api[ _-]?key|secret|token)["']?(?:\s+is)?\s*:\s*["']?)(?=[^\s"',;}]*\d|[^\s"',;}]{16})(?!\[credential)[^\s"',;}]+/gi, '$1[credential removed]'],
  [/\b((?:password|passcode|api key|secret|token)\s+is\s+)(?=\S*\d)\S+/gi, '$1[credential removed]'],
];
const DIGITS = /\b\d(?:[ -]?\d){12,}\b/g;

/** Real card numbers pass the Luhn check. Most order numbers do not. */
function luhn(digits: string): boolean {
  return [...digits].reverse().map(Number).reduce((sum, d, i) => sum + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d), 0) % 10 === 0;
}
/** Other numbers can stand next to a card number, such as its expiry date. So every row of whole groups is tested. */
function withoutCard(text: string): string {
  const groups = text.split(/[ -]/);
  for (let from = 0; from < groups.length; from++) {
    for (let to = groups.length; to > from; to--) {
      const digits = groups.slice(from, to).join('');
      if (digits.length >= 13 && digits.length <= 19 && /^(4|5[1-5]|2[2-7]|3[47]|6)/.test(digits) && luhn(digits)) return '[card number removed]';
    }
  }
  return text;
}
export const redact = (text: string): string => SECRETS.reduce((t, [pattern, by]) => t.replace(pattern, by), text).replace(DIGITS, withoutCard);

/** The same for every text inside a message. */
export function redactAll<T>(value: T): T {
  if (typeof value === 'string') return redact(value) as T;
  if (Array.isArray(value)) return value.map(redactAll) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactAll(v)])) as T;
  return value;
}
