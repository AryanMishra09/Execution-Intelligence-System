# Release Approval: Standard Operating Procedure

| Field | Value |
|---|---|
| Document ID | SOP-REL-001 |
| Version | 1.0.0 |
| Status | Approved |
| Owner | Rohan Desai, Technical Lead |
| Approver | Meera Kulkarni, Product Manager |
| Effective date | 1 December 2026 |
| Next review | 1 March 2027 |

## 1. Purpose

This procedure makes sure that every release is tested, approved by a named person and reversible.

## 2. Scope

It applies to every release that customers can see. It does not cover changes to test environments.

## 3. Responsibilities

| Role | Responsibility |
|---|---|
| Technical Lead | Prepares the release and the rollback plan |
| QA Engineer | Confirms the test results |
| Product Manager | Gives final approval |

## 4. Procedure

1. The Technical Lead opens a release request with the list of changes.
2. The QA Engineer attaches the test results and lists any known defects.
3. The Technical Lead attaches the rollback plan.
4. The Product Manager approves or rejects the request in writing.
5. The Technical Lead releases only after approval.
6. The team checks the release for one hour and records the result.

## 5. Rules

- Silence is not approval.
- The person who wrote a change cannot be its only reviewer.
- An automated agent may prepare a release request. It may not approve one.
- A release with a known payment defect needs approval from both the Product Manager and the Architect.

## 6. Exceptions

For an urgent fix, the Technical Lead may release with verbal approval from the Product Manager. The written approval must follow within one working day.

## 7. Records

Keep the release request, test results, approval and one-hour check for one year.
