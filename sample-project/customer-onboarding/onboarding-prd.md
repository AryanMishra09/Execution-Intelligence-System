# Customer Onboarding: Product Requirements

| Field | Value |
|---|---|
| Document ID | PRD-ONB-001 |
| Version | 1.2.0 |
| Status | Approved |
| Owner | Meera Kulkarni, Product Manager |
| Approver | Meera Kulkarni, Product Manager |
| Last updated | 14 December 2026 |
| Related documents | SPEC-PAY-001, SOP-REL-001 |

## 1. Purpose

New customers should be able to open an account, verify their identity and make their first payment without help from the support team.

## 2. Problem

Customers send identity documents by email today, and support enters the details by hand. This is slow, causes errors, and gives the customer no view of progress.

## 3. Goals

- A customer can complete onboarding in one session of about ten minutes.
- Support no longer collects documents by email.
- Every failed step tells the customer what happened and what to do next.

## 4. Out of scope

- Business accounts
- Payments in foreign currencies
- Changing payment details after onboarding

## 5. Requirements

### 5.1 Customer details and documents

| ID | Requirement |
|---|---|
| ONB-01 | The customer enters their name, address, phone number and email. |
| ONB-02 | The postcode must contain exactly six digits. |
| ONB-03 | The customer uploads one identity document as a photo or PDF. |
| ONB-04 | A rejected upload explains the reason and allows another attempt. |

### 5.2 First payment

| ID | Requirement |
|---|---|
| ONB-05 | The customer makes a first payment by card or bank transfer. |
| ONB-06 | The backend automatically retries failed SamplePay payments caused by timeouts or provider errors up to three times after the initial failure, scheduled at 1 minute, 5 minutes, and 15 minutes. The payment provider and the application do not own this retry logic. |
| ONB-07 | If the payment fails with insufficient balance, a blocked card, or a declined card, the customer sees a failure message and can choose another payment method. If a retried payment still fails, the customer sees a failure message and can choose another payment method. |
| ONB-08 | A customer is never charged twice for the same payment. All attempts for the same payment must use the same idempotency key, with one key per payment rather than one per attempt. |

### 5.3 Completion

| ID | Requirement |
|---|---|
| ONB-09 | The customer receives a confirmation email after a successful payment. |
| ONB-10 | Support can see which step a customer has reached. |

## 6. Assumptions

- The backend handles retries, as described in ONB-06.
- Customers complete onboarding on a phone.

## 7. Success measures

| Measure | Target |
|---|---|
| Customers who start and finish onboarding | 70% |
| Median time to complete | 10 minutes |
| Support requests per 100 new customers | Fewer than 5 |

## 8. Change history

| Version | Date | Change | Approved by |
|---|---|---|---|
| 1.0.0 | 16 November 2026 | First approved version | Meera Kulkarni |
| 1.1.0 | 30 November 2026 | Added support view (ONB-10) | Meera Kulkarni |
| 1.2.0 | 14 December 2026 | Selected SamplePay as the payment provider | Meera Kulkarni |
