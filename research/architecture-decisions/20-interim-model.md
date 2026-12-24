# 20. An OpenAI model until a Claude key is available

**Status:** in use, awaiting approval. It replaces decision 8 for the time of this assignment.

**Options considered:** OpenAI with a key I already have, Claude with prepaid credit, Gemini on its free tier

**Chosen because:** The key existed, so nothing had to be bought. The model returns output that follows a JSON schema, which every step of the pipeline needs.

**Rejected because:**

- Claude: the default of the brief and still my recommendation. It needs prepaid credit, and I did not want to spend money without an answer to Q19
- Gemini: has a free tier. It would have needed a new account and another connection, with no gain for the main path

**Cost:** Only the use of an existing key. All answers are recorded, so tests and demonstrations cost nothing. About 2 hours for the connection.

**Risk and mitigation:** The scores say nothing about Claude. The model sits behind one interface, every event names its model, and the same test set can be run again with another provider.

**Verified on:** 24 December 2026, in use as `gpt-5.4-2026-03-05`. [Connection](../../integrations/ai/openai.ts), [first decision](../../docs/day2/01-decisions.md)

**Open question:** Q19
