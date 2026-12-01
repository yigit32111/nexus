# Payment Engine 2.0 — first verification increment
The signed webhook retains store, environment and account binding checks. The new pure payment decision validates refund amounts as safe integers; malformed/ambiguous refund notifications request retry rather than minting credits. Full refunds zero allowance; partial refunds calculate cumulative remaining allowance using integer arithmetic. The existing ledger uses least(previous allowance, new allowance) and sticky refund state to prevent delayed paid events restoring credit. No purchase, provider refund or payment configuration is performed.

Provider field references:
- https://docs.lemonsqueezy.com/api/subscription-invoices/the-subscription-invoice-object
- https://docs.lemonsqueezy.com/api/orders/the-order-object

Unit fixtures and isolated ledger tests are not live provider integration tests. An authorized adult merchant must verify signed first invoice, renewal, cancellation, payment failure/recovery, partial/full refunds, duplicate deliveries, reversed event order, and settlement in a separate test store/database before live sales. Real payment setup is unchanged.
