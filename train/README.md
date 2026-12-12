# Berthway

Standalone train-planning prototype. The Node server serves the website and proxies route search, PNR and seat availability to the unofficial RailKit SDK. It includes an experimental two- or three-leg split search for a specified train (at most three intermediate stations). It does not book tickets, calculate chart times, or exhaustively find all split-ticket routes. Verify all results with official Indian Railways/IRCTC. The provider's free tier is limited; split searches may use up to ten provider requests each and can quickly exhaust a free quota. PNR results may contain sensitive information, so do not share them.

## Run

Requires Node.js 20 or newer. From `train/` run `npm ci`, configure `RAILKIT_API_KEY` as a secret environment variable, then `npm start`. Open the server URL. Do not put the key in HTML, source control, or client-side code. Without a key the server reports that data is not configured.

For a public deployment use a Node-compatible host with HTTPS, set its root directory to `train`, build command `npm ci`, start command `npm start`, and set `RAILKIT_API_KEY` in the host's private environment settings. The host must support a persistent Node web service; static-only hosting does not run the backend. The in-memory request limiter is only a basic safeguard and does not provide reliable protection on multi-instance or reverse-proxy deployments. Before public launch add host-level rate limiting and abuse protection, a privacy policy, and verify provider terms, quota, deployment limits, and data accuracy. Never expose the API key. 

Run `npm test` for local smoke tests. Live responses require a valid key and were not verified by the tests.

## Chart vacancy

The optional chart vacancy tab uses the independent irctc.dev service. Set `IRCTC_API_KEY` as a separate private environment variable on the host; the RailKit key cannot be used for it. This provider reports post-chart vacancy and chart status, not a guaranteed future chart-preparation time. Check the provider's current terms, credits and access before using it. Live responses have not been verified.

## Request cache

Route, train schedule and seat availability results are cached in server memory for up to 60 seconds, and identical concurrent requests share one upstream call. Cache entries are bounded and never stored on disk. PNR and chart vacancy are not cached. This is per-process, and does not replace shared rate limiting, privacy controls or official verification. Failed responses are not cached.
