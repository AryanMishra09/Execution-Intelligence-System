# 18. GitHub repository with GitHub Actions

**Status:** in use, awaiting approval

**Options considered:** GitHub Actions, No automated checks

**Chosen because:** Tests run on every pull request, next to the code and documents.

**Rejected because:**

- No automated checks: errors could reach the frozen version

**Cost:** Free allowance. About 2 hours.

**Risk and mitigation:** A secret could be committed or printed. CI uses its own secret store and simulated mode.

**Verified on:** 24 December 2026, in use on every push. Basis: Brief, Section 7.2

**Open question:** Q2
