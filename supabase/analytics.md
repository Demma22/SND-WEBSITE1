# Studio analytics

## Activation

1. In the site's Supabase project, run [migration 0006](migrations/0006_analytics.sql) once in the SQL editor. It creates two new tables. The existing studio access model assumes every authenticated account belongs to studio staff. Verify public account registration is disabled and review existing accounts before activation.
2. Deploy the site and Vercel functions together. The collector uses PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server. Never expose the service key in browser code.
3. In a private browser window allow analytics, open a sketchbook, turn a page and close it. In Studio open Analytics and select Today. Refresh to check the visit, book and spread. Decline in the footer to stop tracking.

## Interpretation

- Reporting begins after activation. Visitors are consenting browser profiles. A new tab or 30 minutes away can start a new visit. Returning visitors must have multiple visits inside the chosen window. Filters use calendar days in Kampala. Today is partial.
- The server records receipt time. Visible time includes idle time with the page open. Closing a tab or blocking requests can lose events. Two-page spreads split time evenly. A drop-off uses the last visible page, including for reads still in progress. Book titles and page numbers identify pages, so reordering pages can affect historical comparisons and older thumbnails may expire on rebuild.
- Checkout values use the USD estimate at the click. Repeated clicks count separately. A session with a cart balance and no subsequent cart checkout after 30 minutes is an estimated abandonment. Purchases completed outside the site require manual entry. Artwork enquiries are link clicks. Form totals count successful responses.
- Vercel supplies approximate city and country when available. The events table stores random browser and session identifiers, site paths and interaction details. The tracker does not submit raw IP addresses, message bodies, emails or full referrer URLs. Hosting logs are separate.
- The collector accepts public traffic. Set an appropriate rate limit on /api/analytics in hosting settings and review retention periodically. All time reads all retained events in batches. For heavy traffic, move aggregations into database reports. Deleting events removes them from historical reports.

Run local calculation and input tests with `node --test tests/analytics.test.js`.
