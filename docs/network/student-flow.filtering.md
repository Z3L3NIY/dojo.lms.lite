# Student flow HAR filtering

`student-flow.unique.har` is derived from the already-recorded local synthetic student journey in `/tmp/dojo-ui-raw.har`. It retains ordinary page and JSON API exchanges for course search, sign-in, enrollment, lesson progress, homework, exercise attempts, and sign-out.

Requests are deduplicated by HTTP method, canonical URL, and request body. Query parameters are retained except volatile Next.js `_rsc` values, which are removed for canonicalization and output. Entries are grouped by method and endpoint path, preserving first-seen group order and original order within each group.

Static JavaScript, CSS, font, HMR, code-runner and unknown upgrade traffic is removed. Rendered HTML and RSC response bodies are omitted because development payloads can expose module paths or internal identifiers; their status and content type remain. Safe JSON business responses are retained. Cookie and authorization headers, cookies, set-cookie headers, password/token/secret fields, and email identifiers are removed or redacted throughout. No requests were made, replayed, or discovered during this processing.
