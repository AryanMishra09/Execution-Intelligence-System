# Payment Integration: Technical Specification

| Field | Value |
|---|---|
| Document ID | SPEC-PAY-001 |
| Version | 1.0.0 |
| Status | Approved |
| Owner | Ananya Iyer, Architect |
| Reviewer | Rohan Desai, Technical Lead |
| Last updated | 18 December 2026 |
| Related documents | PRD-ONB-001 |

## 1. Purpose

This document describes how the onboarding service takes a customer's first payment through SamplePay.

## 2. Components

| Component | Responsibility |
|---|---|
| Mobile app | Collects the payment method and shows the payment status |
| Onboarding service | Creates the payment, stores its status and receives provider updates |
| SamplePay | Processes the payment and returns the result |

## 3. Payment flow

1. The app asks the onboarding service to start a payment.
2. The service creates a payment record with the status `created`.
3. The service sends the payment request to SamplePay.
4. SamplePay returns the result, or sends it later as a webhook.
5. The service updates the payment record, and the app shows the status.

## 4. Payment statuses

| Status | Meaning |
|---|---|
| `created` | The payment record exists, but nothing has been sent |
| `processing` | The request was sent and the result is not known yet |
| `succeeded` | The payment is complete |
| `failed` | The payment did not complete |

## 5. Failure types

| Failure | Returned as |
|---|---|
| Provider did not respond in time | `timeout` |
| Provider had an internal error | `provider_error` |
| Insufficient balance | `insufficient_funds` |
| Card blocked or expired | `card_declined` |

## 6. Retry behaviour

Not specified. See PRD-ONB-001, ONB-06.

## 7. Security

- Card details go directly from the app to SamplePay. The onboarding service never receives them.
- The service verifies the signature on every webhook.
- Provider credentials are kept in the environment, not in the repository.

## 8. Change history

| Version | Date | Change | Approved by |
|---|---|---|---|
| 1.0.0 | 18 December 2026 | First approved version | Rohan Desai |
