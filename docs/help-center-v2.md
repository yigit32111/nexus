# Help Center 2.0 — Human-assisted

The FAQ can be read without signing in. Signed-in users can submit support requests and bug reports and see the status of their own requests and one final administrator response. In Admin Center > Support Management, administrators on the server allowlist can view open and under-review requests, mark them under review and resolve them with a response. Responses to resolved requests cannot be changed. There is no multi-message chat, email notification or AI customer service.

Request titles contain 3–100 characters and descriptions 10–2,000 characters. Each user can submit three new requests per 24 hours and have five open at once, with atomic user locking and duplicate submission protection using the same request ID. The list is limited to the first 50 results. The server session determines identity; user IDs are not accepted from the client. Direct client database access is disabled. User text is displayed only as plain text and is never sent to a model or external service.

## Setup
Do not apply the setup in production until isolated Support CI and Release CI have completed. After tests pass, the authorized business administrator separately evaluates installation of `supabase/setup/support-v2.sql`. Setup creates no real requests or subscriptions. If the table is missing, support APIs return 503. When an account is deleted, request rows are removed through the foreign key; legal retention and data request processes must also be defined by the business representative. Support data may be sensitive, so passwords, API keys, card details and private chats must not be included in support requests.

Live customer support service levels, privacy notices and data request handling require approval from the responsible adult business representative. Sales and payment collection are not enabled.
