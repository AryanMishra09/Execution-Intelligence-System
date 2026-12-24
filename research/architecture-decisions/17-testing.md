# 17. Vitest with simulated services

**Status:** in use, awaiting approval

**Options considered:** Vitest, Jest

**Chosen because:** It runs TypeScript directly and is the brief's first choice.

**Rejected because:**

- Jest: similar, with more setup for TypeScript modules

**Cost:** Free. About 8 hours across the window.

**Risk and mitigation:** Simulated services can differ from real ones. The live code is tested against a fake Google, GitHub and Fibery. `npm run test:live` checks the real test accounts and is started by hand.

**Verified on:** 24 December 2026, in use. Basis: Brief, Section 10.4

**Open question:** None
