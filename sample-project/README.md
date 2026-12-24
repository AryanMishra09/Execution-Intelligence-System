# Sample project

Synthetic documents for the "Customer Onboarding" project in the brief (Section 3.4). The company, people and payment provider are invented.

| Document | Owner | Purpose in the demonstration |
|---|---|---|
| [Onboarding PRD](customer-onboarding/onboarding-prd.md) | Product Manager | Contains the outdated payment retry assumption (Section 5.2). Scenario A proposes the correction as a pull request. |
| [Payment integration specification](customer-onboarding/payment-integration-spec.md) | Architect | Has no retry rules yet (Section 6). Scenario A creates the task to add them. |
| [Release approval SOP](customer-onboarding/release-approval-sop.md) | Technical Lead | The approval process that the agents must respect. |

These are the approved versions at the start. A live run reads them here, through GitHub. Do not correct the retry assumption by hand, because the live Scenarios A to C depend on it. After a merge into `main`, restore them before the next live run. Tests and simulated runs use the fixed copies in `tests/fixtures/documents/`.
