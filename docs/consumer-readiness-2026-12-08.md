# Stride: the path to a consumer app

Research and code review dated **December 8, 2026**. Scope: a U.S. consumer wellness app, initially for adults in small friend circles, with U.S. restaurant and Indian food coverage. Prices are USD before tax. Proposed targets, effort estimates, and product decisions below are recommendations, not measured results or external benchmarks.

## 1. The decision

**Run a small, supported web beta before investing in a full native launch. Keep the current backend and scoring core; build the mobile client with React Native and Expo after validating the daily loop.** Start the iOS Screen Time feasibility work early because it has an external approval dependency.

Stride has enough working functionality to test whether friends return together. It is not ready for an unrestricted public consumer launch. The largest gaps are account lifecycle and privacy, tester access, circle safety controls, integration permissions, and the cost of reconstructing entire histories on every dashboard refresh. A new camera feature would not resolve those gaps.

The first release should answer one question: **Will a small group keep using one shared daily score to follow through on focus, movement, training, and food logging?** Recruit 20–50 consenting adult testers in 5–10 existing friend groups. Resolve the blockers in section 3 before inviting them. Keep support personal while learning where logging becomes work.

Recommended sequence:

1. Finish the accessible, quiet web experience and the beta safety/reliability work.
2. Run a four-week cohort with transparent scoring and no cash prizes.
3. Build native step sync and a dependable mobile timer; reuse the API and deterministic rules.
4. Add app blocking only after an entitlement/device spike works. Treat camera sessions as an optional experiment.
5. Consider charging after retention, licensing, account deletion, and store compliance are demonstrated.

No provider approval, legal clearance, native entitlement, or store acceptance has been obtained as part of this research. The existing private Site audience has been preserved.

## 2. What changed in the interface

The redesigned Today screen presents a focus timer, four compact daily progress rows, and a small circle summary. It replaces the competing score hero, repeated explanations, dense card grid, and prominent secondary metrics. Nutrition details, challenges, milestones, rules, source metadata, and advanced settings are available through navigation or disclosures.

The palette is mostly neutral with one purple accent. Desktop has a restrained sidebar; mobile has four main navigation items and a More menu. Food search starts with a query and a collection filter; provider selection and lengthy source descriptions are secondary. Historical menu years and relevant source caveats remain visible.

This is a presentation change. The 100-point base, pillar caps, nutrition tolerances, 4 AM reset, earned freezes, and streak calculations are unchanged. The browser checks covered desktop and phone layouts, navigation, a complete timer session, food search and portions, settings, and insights. The existing 47 automated tests passed. This is not a complete accessibility or security certification.

The next UX improvements should be short onboarding, a clear missing-data state, resilient saving, and a useful empty circle. Preserve the simpler home screen as those capabilities arrive.

## 3. Code findings and launch blockers

This is a scoped source review of the current repository, not a penetration test or a production load test. P0 means resolve before adding external beta users unless the affected feature is disabled. P1 means resolve before broad public/mobile release. These recommendations are not implemented by the visual redesign.

| Priority | Finding in this app | Why it matters | Required outcome |
| --- | --- | --- | --- |
| P0 | The hosted Site is private; a circle invite only joins an app league. | An invited friend can still be blocked at the hosting gate. | Provision every beta tester's Site access, or move to a consumer host with its own authentication before open acquisition. Test the complete invitation using a second account. |
| P0 | No account-deletion flow was found; activity removal is a soft delete. | Removing one log, disconnecting a source, and deleting an account have different effects. | Ship authenticated account deletion, retention rules, and a public request route. Include connections, meals, reviews, membership, backups, and derivatives. |
| P0 | Hevy disconnect deletes a credential but keeps imported activity and its audit trail. | Current provider terms require deletion of Hevy data when integration access ends, except legally required retention. | Agree the approved use and deletion semantics with Hevy; align the implementation or disable the connector for external testers. |
| P0 | No leave-circle, member-removal, ownership-transfer, block, or report endpoints were found. | Users cannot reliably exit an unwanted group or address abusive names/evidence. | Add exit and revocation controls, a support/report route, and a minimal moderation process. |
| P0 | The dashboard loads complete histories for each member of the selected circle. | A 50-member circle causes many queries, large reads, and repeated computation. | Query bounded periods and server-side summaries; measure realistic circles before inviting groups. |
| P0 | The live restaurant source has a restricted free license and a small shared request budget. | Monetization or growth can invalidate the free-use assumptions; concurrent testers can exhaust the connector. | Keep open catalog search as default, expose a graceful limit state, and disable or license live menus before exceeding permitted use. |
| P0 | No user-facing privacy, terms, consent inventory, or consumer support pages were found in the reviewed app. | The app stores sensitive food, movement, and workout information. | Publish accurate policies, explain circle sharing before joining, and establish a monitored support contact and incident process. |
| P1 | Native HealthKit/Health Connect sync is absent; health import is browser file import. | It is not the automatic, background step experience consumers will expect. | Implement native permission, aggregation, source reconciliation, and late-data handling. Keep file/manual fallback. |
| P1 | The history queries have ascending hard limits; export also caps audit results. | After sufficient use, recent activity can disappear from reconstructed state and exports can silently be incomplete. | Cursor pagination, bounded views, complete streamed exports, and tests above each old limit. |
| P1 | Day locks allow little reconciliation for delayed provider data; the scoring zone is fixed. | Late watch sync, edits, travel, and reset boundaries can produce surprising results. | Document settlement and travel rules, distinguish pending from settled scores, and version any rule change. |
| P1 | No CI configuration, offline outbox, or launch monitoring was found. | Device/network failures and regressions are difficult to detect and recover from. | Automated checks, staging, redacted telemetry, retryable writes, backups, a restore drill, and rollback procedures. |

Evidence in the checkout:

- `app/api/[...path]/route.ts:4` accepts identity headers supplied by Sites dispatch. That is a hosting trust boundary. A standalone deployment must verify its own sessions/tokens and reject user-supplied identity headers; copying this handler to an unprotected public Worker is not an authentication migration.
- `core/api.mjs:52` creates time-window rate-limit rows; no expiry cleanup was found. Add bounded retention and cleanup.
- `core/api.mjs:64–69` reconstructs user state with 5,000 day rows and 50,000 activity rows, in ascending order. `:228` exports that state plus only 5,000 audit rows.
- `core/api.mjs:132–146` supports creating/joining circles and rotating codes; existing members are not removed by rotating an invite.
- `core/api.mjs:207–208` removes the Hevy connection without removing imported Hevy data. `:113` removes ordinary activity by marking it removed.
- `core/api.mjs:231–243` builds bootstrap by loading histories for circle members. Each other member adds profile/history queries before scoring.
- `package.json` pins `vinext` to `1.0.0-beta.5`. Inventory the framework's production support, dependency exposure, and rollback path before public scale. Do not change frameworks solely for novelty.

There are strong foundations to retain: per-account authorization, JSON/CSRF checks, parameterized SQL, encrypted integration credentials, immutable review decisions, hashed invitation codes, server-clock timers, locked day targets, source provenance, migration files, and integration tests. Their presence does not substitute for the missing lifecycle and operational controls.

## 4. The product to validate

### A specific initial audience

Start with friends who already study/work and exercise together. Recruit whole circles, not isolated signups. The promise is **a quick daily check-in and a fair, understandable comparison among friends**. Position Stride as an accountability companion. A restaurant database, workout tracker, camera recorder, and social network each create a separate business if pursued independently.

Public alternatives show that the individual pieces already exist:

| Product | Publicly described experience | Implication for Stride |
| --- | --- | --- |
| [Latent](https://trylatent.co/) | Camera/timelapse focus sessions, optional camera-off sessions, app blocking, and sharing. | Camera novelty alone is a weak reason to switch. Test whether combined daily accountability matters. |
| [Forest](https://www.forestapp.cc/) | A focus timer with a growing virtual forest and distraction controls. | Make starting and completing a session immediate and rewarding. |
| [HabitShare](https://habitshareapp.com/) | Social habit tracking with per-friend sharing and private habits by default. | Sharing control and a small trusted audience are part of the product, not an advanced setting. |
| [Hevy](https://developers.hevy.com/) | A workout ecosystem with integration access. | Complement an existing logger through an approved integration instead of duplicating its training product. |

These comparisons use first-party descriptions, not independent quality rankings. No market-size, conversion, or revenue claims are inferred from them.

### A smaller first-run experience

Aim for a useful first action in under two minutes; this is a proposed design target. Ask for a name and scoring time zone, explain the 4 AM boundary in one sentence, then offer Start focus or Join circle. Request health/camera permissions only when the feature is used. Let people inspect how sharing works before joining.

The current nutrition defaults are examples. They should not be presented as personalized recommendations. Let a user bring their own targets and explain how targets affect competition. If nutrition is optional, define a versioned circle-wide scoring mode before allowing mixed participation; silently scaling an individual's missing pillars would make comparisons misleading.

Keep the routine simple: start one session, confirm training/rest, add food, sync steps, see the circle. Return the user to Today after saving. Distinguish a true zero from not logged, permission unavailable, provider failed, and waiting to sync. Give users a direct way to correct today's mistake.

### Validate the game rules with real use

Six focus hours, 10,000 steps, precise macro targets, and equal daily expectations are game settings, not medical recommendations. Test them with people on rest days, with injuries/disabilities, shift work, variable appetites, and incomplete food data. Avoid weight-loss rankings, calorie-burn competitions, public shame, or money tied to unverifiable logs.

Keep source labels separate from points. A paid wearable, camera, or Hevy subscription should not buy a better multiplier. Document ties, freeze earning/expiry, planned recovery, cardio versus steps, and cross-time-zone rankings. Cardio and steps can reflect the same physical session: decide whether rewarding both capped behaviors is intentional and explain it. Excluding active calories alone does not remove every form of overlap.

Measure whether the existing nutrition tolerance is too precise for home recipes and restaurant portions. Changing it requires a new rule version and a clear start boundary for a circle. Do not retroactively rewrite a finished competition.

## 5. The mobile and backend approach

### Compare the realistic options

| Approach | Reuse | Native access | Recommendation |
| --- | --- | --- | --- |
| Responsive web / later PWA | Almost all current UI and backend. | Browser capabilities; no native HealthKit or iOS Screen Time integration. | Best immediate beta. Installation/offline behavior would still need implementation. |
| [Capacitor](https://capacitorjs.com/docs) | Much of the web UI, with a native plugin bridge. | Native features require maintained plugins or Swift/Kotlin work. | Reasonable if preserving the web UI is the overriding constraint; prototype the hardest plugins first. |
| [React Native + Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) | Backend, contracts, scoring concepts and compatible pure JS modules; the DOM/CSS UI must be rebuilt. | Custom native modules and configuration are possible in development builds. Expo Go alone is insufficient for arbitrary native integrations. | Preferred balance for iOS and Android after beta validation. |
| Native SwiftUI, then separate Android | Backend/API reuse; little UI reuse. | Direct access to Apple SDKs and extensions. | Reconsider if sophisticated iOS Screen Time/camera features become the main product. Costs more to cover both platforms. |

Apple evaluates minimum functionality; a thin website wrapper is not a guaranteed App Store path. Build useful device capabilities and a polished mobile experience. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

Cloud iOS/Android builds are available through Expo, so the Windows home PC can remain the development machine. Cloud building does not replace physical-device testing or local native debugging tools. Plan Apple signing/account setup and access to a Mac when diagnosing Xcode-specific issues. [Expo Build](https://docs.expo.dev/build/introduction/)

### Keep one authoritative service

Use a modular backend with a versioned API, one relational database for personal records, and static/object storage for the public food catalog. Microservices are unnecessary at this stage. Retain the shared scoring tests and move reusable pure logic into a package only when the native client needs it.

For a consumer host, introduce a stable internal user UUID mapped to identity-provider subjects. Do not use a Sites-specific user ID as the only permanent identity. Choose one authentication service after testing email recovery, Apple/Google sign-in, account linking, token revocation, deletion, and native deep links. Never merge accounts based solely on matching unverified email addresses. Preserve the existing private Site until migration is tested; use an explicit user-approved account-linking process for existing records.

Native clients should authenticate with short-lived tokens, use platform secure storage for refresh credentials, and never receive backend encryption keys or provider client secrets. Verify issuer/audience/signature server-side. Preserve origin/CSRF protections for browser cookie sessions. Evaluate Sign in with Apple requirements against the final login options instead of assuming every login configuration has the same rule. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Data and sync changes before scale

Add compact daily summaries indexed by user/day/rule version, plus bounded circle queries for today and the current week. Persist enough versioned inputs to recompute and explain a score. Fetch private history only for the signed-in user and requested interval. Paginate activity/audit views, and generate a complete export independently of UI page limits.

Use idempotency keys and durable native outbox entries for meal saves, training confirmations, and step updates. Display Pending / Saved / Needs attention. Preserve a failed draft through app restart. Reconcile a timed session against server timestamps when the app returns; do not depend on a JavaScript interval continuing while the phone is asleep. Test two devices finishing the same session and a request retried after the server committed but before the response arrived.

Represent imported data with provider/source IDs, update versions, observed/received timestamps, effective scoring day, and consent/connection references. Reconcile edits and deletions, not just new records. A provider outage must not erase saved data or silently award points. Store only the minimum raw provider data justified by the feature and its license.

### Steps and the 4 AM day

On iOS, request granular HealthKit access only when enabling step sync. HealthKit intentionally prevents an app from reliably distinguishing denied read access from an absence of data. The interface must offer troubleshooting/manual entry without accusing the user of inactivity. [HealthKit authorization](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data)

On Android, query the Health Connect aggregate step total for the scoring interval rather than summing every phone/watch record. Its Activity/Sleep aggregation handles overlapping sources using the user's priorities. Background and extended-history reads have separate permission requirements. [Health Connect aggregation](https://developer.android.com/health-and-fitness/health-connect/aggregate-data)

Do not hard-code the Android on-device steps source as the package name `android`: Google's current documentation describes changed device-specific source identifiers. Test supported OS/SDK variants and let the aggregate query include the appropriate sources. [Health Connect read-data documentation](https://developer.android.com/health-and-fitness/health-connect/read-data)

Define each day as 4 AM to the next 4 AM in the user's locked scoring zone, using timezone-aware instants. A daylight-saving day need not be 24 hours. Background delivery is opportunistic: do not assume a watch uploads at exactly reset. Proposed rule: show current scores as provisional; permit a clearly bounded reconciliation period for authenticated provider corrections, with an auditable reason and a settled indicator. Select and test the actual duration before release. Define how corrections affect a streak and weekly rank. Manual backdating must not inherit provider privileges.

Offer timezone changes through an explicit future-effective travel policy. Test east/west travel, DST, reinstall, revoked permission, duplicate writes from watches, manually entered health samples, and a disconnected device. Native provenance is stronger than a pasted file but does not prove an activity was honestly performed.

## 6. Food coverage, quality, and licenses

### What the catalog actually covers

The repository's December 7 manifest records **512,197 normalized entries**: 430,870 packaged groceries, 13,633 USDA general foods, 1,543 Indian dishes/staples, and 66,151 historical menu items from 96 U.S. chains. These are record counts, not a claim of unique current products or complete restaurant coverage. 494,862 have all four scoring nutrients and a confirmed unit. The remaining records need confirmation before they can support complete macro scoring. [Repository catalog documentation](https://github.com/asthanatanuj/stride-focus-health/blob/main/data/food-catalog/README.md)

The restaurant archive spans 2008–2018. It is useful as a reference but cannot substantiate a claim that a meal is on today's menu. Independent restaurants remain a large gap. Indian community recipes vary in preparation and portion; treat them as estimates, not laboratory measurements. The sources are [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/), [Challa / TheBarbellCrew](https://doi.org/10.5281/zenodo.24242844), [Katori](https://getkatori.com/data), and [MenuStat](https://doi.org/10.7910/DVN/K4NYTR). Preserve their distinct rights and attribution.

Do not market the database as all restaurants, all fast food, or fully accurate. A practical promise is broad U.S. foods plus Indian dishes, clearly dated menus, and an easy manual fallback. The previous dataset download remains separate from provider-restricted live results.

### A quality pipeline rather than just a larger number

1. Keep a source register with release, acquisition URL, checksum, license version, required credits, permitted retention, and next review date.
2. Preserve raw source IDs, raw/cooked distinctions, mass/volume/serving bases, and recipe yield. Never convert milliliters to grams without a justified density.
3. Keep unknown nutrients null. Do not invent zeroes or force label calories to equal rounded macro arithmetic.
4. Rank exact barcode/brand/portion matches, recent user choices, and complete records. Clearly separate current official menus, historical observations, and recipe estimates.
5. Add user portion corrections and a report-data-problem action. Keep personal corrections separate from the shared catalog until reviewed.
6. Maintain a repeatable benchmark of 100–200 actual beta searches, including regional Indian dishes, common U.S. chains, misspellings, serving sizes, and raw/cooked variants. Track successful logging and correction rates, not just search results returned.
7. Version snapshots, publish change counts, and retain prior versions for provenance. Move large catalog objects out of the application release archive when updates or deployment limits justify it.

The current projected catalog occupies roughly 229 MB of static assets, already close enough to the hosting archive budget to make deployment size an engineering concern. Do not put the full SQLite export into the personal-record D1 database or native application bundle by default. Use bounded queries/downloads and versioned assets; cache a small recent-food set on-device.

### Live provider boundaries

**HealthyFastFood:** its current free license permits personal/noncommercial and eligible pre-revenue beta use up to 1,000 MAU, with attribution and limited caching. It does not provide a free permanent redistributable menu database. Individual users' diary entries have a retention exception. Listed commercial options are a $199 snapshot and $399/year Live Sync; neither permits reselling the dataset or operating a competing nutrition API. Disable live menus or obtain the correct license before monetization or exceeding the free scope. [Data license](https://www.healthyfastfood.org/data-license)

The existing shared provider throttle is also a product limit. Do not interpret 1,000 permitted MAU as enough request capacity for any usage pattern. Request a commercial capacity quote only after measuring real searches; this research made no purchase.

**Open Food Facts:** the search endpoint is limited to 10 requests/minute/IP in its documentation. Keep explicit searches instead of search-as-you-type, identify the app, and use appropriate bulk exports for permitted bulk use. Its ODbL attribution/share-alike obligations need review before merging persistent product data into a redistributed database. Keeping live lookup separate simplifies the boundary; it does not remove obligations. [Official API documentation](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/)

USDA data is public domain under CC0, with source credit requested. Preserve credits for the Indian CC BY sources and disclose transformations. Recheck license versions during catalog updates rather than assuming an old approval covers new data. [USDA API guide](https://fdc.nal.usda.gov/api-guide/)

## 7. Hevy: a consumer integration needs a different plan

The current implementation accepts a personal key, encrypts it, and fetches a small recent workout list. It is useful for development but not the desired consumer onboarding experience. The public developer platform now documents OAuth. Integration creators require Hevy Pro; users of an approved integration do not. Public availability requires review, and leaderboard sharing needs an approved scope and clear disclosure. The terms restrict replacement workout trackers and require removing Hevy data when access ends, subject to legally required retention. Seek approval specifically for adherence calculation, displayed aggregates, and their retention; do not assume a derived score is exempt. [Hevy developer terms](https://developers.hevy.com/terms)

Recommended implementation after approval: server-side OAuth with validated state and registered redirects, minimum read scope, encrypted credentials, and synchronized refresh-token rotation. Use authenticated webhook verification, duplicate-safe processing, and a reconciliation job for missed updates. The current documentation describes one-hour access tokens, rotating single-use refresh tokens, HMAC webhook signatures, and a short response deadline; acknowledge promptly and process asynchronously. [Hevy authentication and webhooks](https://developers.hevy.com/authentication)

Map real workouts to adherence with user confirmation when matching is ambiguous. Handle edited/deleted workouts and pagination. Save only the fields needed for the approved feature. On disconnect, revoke/stop access, execute the agreed deletion policy, update affected scores consistently, and record a minimal permissible administrative event. An immutable audit system must still support lawful deletion/redaction of health details.

Until this is approved and implemented, keep manual training confirmation available and disable the Hevy connector for external beta users if its permitted scope is uncertain. No application or message to Hevy has been sent.

## 8. Camera and app blocking

Latent's public description supports the feasibility of camera/timelapse accountability, camera-off timers, and blocking. It does not establish that its camera proves attention or reveal its private implementation. Build an independent, transparent version if testers want it. [Latent](https://trylatent.co/)

Start with an optional foreground phone-on-desk mode: a visible camera preview, explicit permission, a recording indicator, local-only timelapse generation, and an obvious delete button. Keep recordings off by default, out of analytics, and unshared unless the user deliberately chooses otherwise. Do not upload raw video for a first beta. A regular timer remains fully usable without a camera.

Presence, face orientation, and gaze estimates cannot establish productive work. Reading downward, writing, accessibility differences, lighting, and a second screen all create misleading signals. Do not deduct points automatically or label a user dishonest based on those signals. Any later model would require consent, device/battery tests, documented limitations, and representative evaluation. Face recognition/identity templates add unnecessary sensitivity to this feature.

A browser timer used on a work computer must continue while the user works in an editor or another tab. A phone camera mode deliberately kept in the foreground is a different interaction. Explain that distinction rather than using page visibility as universal evidence of distraction. Do not promise background camera capture or continual JavaScript execution on locked phones.

iOS app blocking should use Apple's supported Screen Time frameworks and appropriate extensions. Distribution requires Apple's Family Controls entitlement approval, including applicable extension targets. Build a signed-device spike early and submit a truthful entitlement request; successful development use is not distribution approval. [Apple Family Controls entitlement](https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement)

Recommended order: reliable timer, native step sync, optional blocking, then optional camera. Each should have its own measured adoption and failure rate. Camera access should never be required to earn the same base focus points.

## 9. Privacy, safety, and store readiness

### Treat wellness data as sensitive from the beginning

Food diaries, workout routines, steps, focus history, evidence links, and friendship graphs can reveal personal patterns. Define a data inventory for each field: purpose, source, visibility, processor, retention, export behavior, and deletion behavior. Prefer daily step aggregates over raw movement streams; collect no GPS for the proposed features. Keep private notes and food details out of circle payloads.

A consumer wellness app is not automatically a HIPAA-covered provider. That does not remove health privacy obligations. The FTC's Health Breach Notification Rule can apply to health apps drawing identifiable information from multiple sources, including consumer-entered data and APIs. Unauthorized disclosures can count as breaches, not only hacking. Obtain a coverage assessment and create an incident response/notification process before wider launch. [FTC health breach guidance](https://www.ftc.gov/business-guidance/resources/complying-ftcs-health-breach-notification-rule-0)

For Washington users, assess the My Health My Data Act, including its consent, deletion, and separate health-data privacy notice requirements where applicable. The Attorney General explains that small businesses and certain out-of-state services can be in scope. Have counsel map the actual audience and processing against relevant U.S. state laws; a generic privacy-policy generator is not that assessment. [Washington Attorney General guidance](https://www.atg.wa.gov/protecting-washingtonians-personal-health-data-and-privacy)

For the first beta, use an adult-only policy with honest age screening, no medical treatment claims, no health-data advertising, no public discovery, and no paid competition. This is a scope recommendation, not a claim that selecting an age gate eliminates all youth obligations. Avoid session replay, food search strings, evidence URLs, or exact health values in general analytics. Record event types and coarse timings instead.

### Deletion, sharing, and support

Account creation on Apple platforms requires an in-app path to initiate account deletion; deactivation alone is insufficient. Define what is deleted, when, how provider access is ended, and any justified retention. [Apple account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)

Google Play requires applicable apps to offer both an in-app deletion path and an external web resource so people can request deletion without reinstalling. Link this publicly and make it usable. [Google account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)

Implement deletion as a retryable, tracked process: reauthenticate, revoke sessions/connections, remove or redact owned records and shared personal content, notify relevant processors, handle backup retention/restoration, and confirm completion. Document how removing a member's data changes old standings. A blanket promise to retain every audit event forever conflicts with this requirement and some provider terms.

Circle names, display names, challenges, and submitted evidence are user-generated content even without a public feed. Add reporting, blocking, contact information, and proportionate moderation controls for the store experience. Do not fetch arbitrary evidence URLs server-side; if later adding previews, defend against server-side request forgery and unsafe content. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

Create an operational support inbox, a report workflow, and an owner escalation path. Use a nickname by default and disclose exactly which aggregates are shared. Allow leaving, removing abusive members, and revoking invites. Do not automatically publish food diaries or camera media.

### Store submission preparation

Prepare accurate privacy labels/Data Safety answers from the processor and SDK inventory. Google requires a Health apps declaration for applicable apps, including testing tracks; classify fitness/activity and nutrition features accurately. A published privacy policy and justified, minimal health permissions are part of the work. [Google Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291), [Google Health Content and Services policy](https://support.google.com/googleplay/android-developer/answer/16679511?rd=2)

Prepare working review access, clear permission explanations, support and deletion URLs, screenshots of real behavior, and notes explaining integrations. Avoid unsupported attention/medical accuracy claims. Check the final monetization and login flows against the applicable storefront rules at submission time; do not add a payment link assuming it is permitted everywhere.

Newer personal Google Play developer accounts require a closed test with at least 12 continuously opted-in testers for 14 days before applying for production access. Passing the period is not automatic production approval. Start recruitment early. [Google production-access testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)

## 10. Reliability, security, and operations

### Remove the expensive bootstrap path

The first performance task is the existing per-member history reconstruction. Test 10- and 50-member circles with at least 90 days of realistic data, then longer history beyond the old query limits. Record query count, rows scanned, response size, CPU, latency, and error rate. Reuse daily summaries and invalidate them on accepted corrections; do not merely cache private bootstrap responses globally.

For a standalone Cloudflare deployment, D1 currently allows 50 queries per Worker invocation on Free and 1,000 on Paid, with a 500 MB/10 GB per-database size limit respectively. The current member loop can exceed the free query budget at a much smaller size than the app's 50-member cap. A D1 batch has distinct invocation counting semantics, but batching alone does not remove the cost of loading everyone's history. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)

Proposed initial service targets: 99.5% successful API availability over a month, p95 ordinary saves below one second excluding external providers, p95 warm dashboard below two seconds on the beta data fixture, and zero silently lost acknowledged writes. These are engineering targets to validate, not measured current performance. Track slow provider requests separately and set explicit timeouts/retries.

### A practical release pipeline

Use pull-request CI for the existing suite, a production build, static checks appropriate to the code, migration validation, and a few browser journeys that protect signing in, starting/finishing a timer, saving a meal, joining a circle, and deleting an account. Add tests for authorization boundaries, old-limit pagination/export, concurrency, deletion, provider revocation, native timezone intervals, and retry behavior as those features are built. Avoid a large suite of snapshot tests that merely reproduces the markup.

Maintain staging with isolated accounts/data and a distinct integration callback. Pin dependencies, review security advisories, remove unused scaffold packages when verified safe, and keep the deploy lockfile. A versioned release must point to its code, migration state, rule version, and catalog version. Practice rolling back application code with a forward-compatible schema.

Log request IDs, route, status, latency, error class, and provider availability without food names, access tokens, raw evidence, or health payloads. Alert on increased save failures, authentication failures, failed deletion jobs, sync backlog, and excessive database reads. Have a kill switch for each external integration. Monitor deployment size as the catalog grows.

### Security work to schedule

Use [OWASP MASVS](https://mas.owasp.org/MASVS/) as the mobile assessment framework for storage, crypto, authentication, network, platform behavior, code, resilience, and privacy. For this app, prioritize cross-account/circle access tests, secure credential storage, token refresh races, signed webhooks, invite abuse, safe links, and data leaking through logs/backups. Do not describe source labels or a server timer as cheating-proof security.

Keep the existing encryption key stable until a versioned rotation migration is designed. Add key IDs, rotation/recovery procedures, least-privilege production access, and a revoked-key drill. Secrets must stay out of Git, screenshots, exports, and client bundles. Test new authentication boundaries before moving away from Sites.

Define a recovery policy and perform an actual restore into an isolated database. D1 documents seven days of Time Travel on Free and 30 on Paid, but verify the managed host's available recovery controls instead of assuming direct Cloudflare account features are exposed. A proposed beta objective is recovery within one business day and no more than 24 hours of unrecoverable changes; tighten it as the audience grows. Deletion tombstones must prevent a restored backup from resurrecting deleted accounts. [D1 limits and recovery retention](https://developers.cloudflare.com/d1/platform/limits/)

### Accessibility and device checks

Target WCAG 2.2 AA for the web flows and test native equivalents with VoiceOver/TalkBack. Check keyboard operation, focus restoration after dialogs, screen-reader names, reduced motion, 200% text/zoom, error announcements, and charts that do not depend on color. WCAG's minimum target criterion is 24 CSS pixels with exceptions; aim for a more comfortable 44–48-pixel interaction area on phones. [W3C target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)

Check normal-text contrast against the 4.5:1 criterion, including muted labels, disabled states, placeholders, and purple progress text. Validate the actual color pairs rather than assuming a minimal aesthetic is accessible. [W3C contrast guidance](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html)

Test older and current physical phones, low-memory conditions, denied permissions, weak networks, Android back, iOS safe areas, long food names, one-handed logging, and repeated taps. The current browser checks are a useful start, not a replacement for this device matrix.

## 11. What can be free, and what will cost money

**A small web beta can have very low infrastructure cost. A public app is not cost-free to operate.** Do not host the production health-data service on the always-on home PC: it adds power/network failures, patching, backup, inbound-network, and operational responsibilities without improving the product. Keep it for development and use managed hosting for the service.

The current app uses managed Sites hosting. The standalone Cloudflare prices below are a possible future deployment budget; they are not a quote for the current Site, nor evidence that its billing or quotas match a direct Cloudflare account.

| Item | Verified public allowance/price | Planning implication |
| --- | --- | --- |
| Web app source, scoring, open food snapshot | No per-query commercial database fee for the current open snapshot, subject to its source licenses. | A paid food API is not required for basic search/logging. Hosting and maintenance still exist. |
| Workers Free | 100,000 requests/day; 10 ms CPU per invocation. | Possible for a bounded prototype after measurement; full-history scoring may not fit CPU limits. |
| Workers Paid | $5/month minimum, including 10 million requests and 30 million CPU ms/month; listed overages $0.30/million requests and $0.02/million CPU ms. | A useful low-cost baseline for a standalone service. |
| D1 Free | 5 million rows read/day, 100,000 written/day, 5 GB total storage; 500 MB per database. | Indexed bounded queries matter more than signup count. |
| D1 Paid | 25 billion reads, 50 million writes, and 5 GB storage included monthly; additional storage $0.75/GB-month. | Estimate index writes and scanned rows; do not count only returned records. |
| Expo Free | 15 Android plus 15 iOS builds/month in a low-priority queue; Update delivery to 1,000 MAU. | The Update quota limits that service, not the number of people allowed to run the app. |
| Apple Developer Program | $99/year in the U.S., subject to regional pricing/eligibility. | Budget for App Store distribution and normal signed cloud-build workflows. |
| Google Play developer account | $25 one-time registration fee. | Also allow time for identity/device verification and required testing. |
| Optional live restaurant data | Current listed commercial options $199 once or $399/year. | Optional; verify license and capacity before buying. |

Sources: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Expo pricing](https://expo.dev/pricing), [Apple enrollment](https://developer.apple.com/programs/enroll/), [Google Play registration](https://support.google.com/googleplay/android-developer/answer/6112435), [restaurant license](https://www.healthyfastfood.org/data-license).

### An explicit traffic model

Assume 20 API requests per daily active user, 30 days/month, 5 ms CPU/request, 100 database rows read/request, and two billable row writes/request including indexes. These are illustrative post-optimization assumptions, not current measurements. Static assets, provider calls, telemetry, email/auth, storage growth, and traffic bursts are not represented by this model.

| Daily active users | API requests/month | CPU ms/month | Rows read/month | Rows written/month |
| --- | --- | --- | --- | --- |
| 100 | 60,000 | 300,000 | 6 million | 120,000 |
| 1,000 | 600,000 | 3 million | 60 million | 1.2 million |
| 10,000 | 6 million | 30 million | 600 million | 12 million |

Under those assumptions, the paid Workers/D1 request and compute allowances could cover the modeled traffic at the $5 platform floor, before storage and other services. At 10,000 DAU the CPU model consumes the full included CPU budget, so there is no headroom. A 20 ms average at the same scale would use 120 million CPU ms: $1.80 CPU overage at the listed rate, but individual plan limits and real database/query patterns still matter. A benchmark, not this arithmetic, determines deployment suitability.

Set a small-beta operating target of roughly $5–25/month for a direct managed service, with a separate contingency. This is a planning range excluding labor, legal review, devices, taxes, domain, paid data, and premium auth/email/monitoring services. Native store accounts add at least $124 in first-year listed U.S. fees before those exclusions. Free tiers are useful for validation; do not promise permanently free operation.

### Video changes the model

Keep beta timelapses on-device. If future cloud clips average 5 MB per active user per day with a 30-day retention window, 1,000 DAU creates about 150 GB of stored video; 10,000 DAU about 1.5 TB. This is a sizing assumption, not a measured codec result.

R2 Standard includes 10 GB-month free and charges separately for operations, with no egress fee. Its announced storage increase from $0.015 to $0.0185/GB-month begins January 1, 2027 for new/restarted subscriptions; existing subscriptions transition March 15. At the higher rate, the example's storage alone is approximately $2.59 or $27.57/month after the 10 GB allowance. Upload/read operations, transcoding, thumbnails, abuse handling, backups, and authenticated sharing add costs and responsibilities. [R2 pricing and effective dates](https://developers.cloudflare.com/r2/pricing/)

## 12. Execution plan and acceptance gates

Effort below assumes one experienced full-time developer, access to test devices, prompt product decisions, and no major framework/integration setbacks. It is a planning sequence, not a delivery commitment. Provider approvals, legal review, tester recruitment, and store review run on external schedules. A dependable dual-platform launch can extend beyond eight weeks.

| Phase | Work | Exit evidence |
| --- | --- | --- |
| Week 1–2: beta foundation | Account lifecycle, tester access, privacy/support, circle exit/moderation controls, bounded summaries, complete export, error monitoring. Submit Hevy/Screen Time requests after preparing accurate descriptions. | Two independent accounts complete signup/join/save/leave/delete; no cross-account access; load fixture passes; restore drill recorded. Unsupported integrations disabled. |
| Week 3–4: supported web cohort | Recruit 5–10 circles; observe onboarding and meal logging; fix lost drafts, unclear rules, and search misses. Record private, minimal funnel events. | Four-week measurement is started, support issues classified, and the team can distinguish product abandonment from sync/access failures. |
| Week 3–6, gated spike: native | Build a small Expo development client with auth/deep links, server timer recovery, HealthKit/Health Connect, and offline outbox. Validate Screen Time separately. | Physical iOS/Android devices survive permission denial/revocation, lock/reopen, offline retry, duplicates, and 4 AM/DST boundaries. No dependence on an approved entitlement that is still pending. |
| Week 6–8+: release candidate | Finish native UI, deletion links, accessibility, store declarations, signed builds, support/incident procedures, controlled rollout and rollback. | Store checklist complete; required closed testing finished; crash/save/sync metrics stable; policies match real SDK behavior. Launch date follows approvals and evidence. |

Run the beta for a full four weeks even if native development starts earlier; the calendar rows intentionally overlap. Do not interpret week 4 as four weeks of cohort observation after a week-2 start.

### The first ten engineering tickets

| Order | Concrete deliverable | Acceptance criteria |
| --- | --- | --- |
| 1 | Account deletion and complete export | Export includes records beyond old limits. Deletion removes personal/shared data and provider access, has a visible status and web entry point, and remains deleted after a restore drill. |
| 2 | Beta identity/access flow | A second invited account reaches the app, joins the intended circle, recovers access, and cannot impersonate a supplied identity header. A documented consumer-auth migration path exists. |
| 3 | Circle membership and safety | Member can leave; owner can remove and transfer ownership; blocked users cannot use the relevant interaction paths; invite rotation/expiry and reports are tested. |
| 4 | Daily summaries and paginated history | Today/week query work is bounded; 50-member/90-day and long-history fixtures fit the chosen plan. Corrections invalidate the right summaries; ties match current scoring tests. |
| 5 | Integration permissions and deletion | Hevy-approved scope or disabled connector; provider lifecycle tests pass. Restaurant switch and license review are documented; attribution and fallbacks remain accessible. |
| 6 | Privacy, consent, support, analytics | Data inventory maps actual SDKs/processors; policies and health permissions agree; no sensitive values appear in telemetry; support/report requests have an owner. |
| 7 | Save resilience and offline recovery | A meal draft survives restart; retry after an ambiguous response creates one entry; pending/conflict/error states are understandable; timer completion survives two devices. |
| 8 | Native step sync and settlement | Phone/watch overlap is not blindly added; denied access is distinct in UX from a proven zero; late updates, source changes, deletion, DST, and scoring settlement have tests. |
| 9 | Release pipeline and recovery | CI checks and build pass; staging is isolated; alerts are exercised; app rollback and database restore are demonstrated with deletion preservation. |
| 10 | Store and accessibility release pass | Actual-device screen-reader/keyboard checks, real screenshots, review access, privacy disclosures, deletion URLs, signed builds, and required testing are complete. |

Camera, public feeds, an AI coach, cash challenges, and a custom exercise logger should wait until these tickets and the retention test justify more scope.

## 13. Measure whether it deserves a broader launch

Recruit a cohort explicitly for product learning, explain what data is collected, and keep health values out of the event stream. Track a short funnel: accepted invitation, successful account setup, circle joined, first valid activity, second active day, and weekly return. Separate access failures, provider outages, and unsuccessful food searches from voluntary abandonment.

Define activation as a user completing one legitimate log/session and joining or creating a circle with another activated member within 24 hours of setup. Report the component rates too; a useful solo user should not disappear from the analysis. Define D7 retention as an activated user recording a meaningful activity on days 6–8 after setup; D28 uses days 27–29. Keep the definition stable and disclose cohort size.

Measure circle health alongside individual retention: circles with at least two members active on three distinct days in a week, returning circle members, disputes per scored day, and how often a person must repair a log. For nutrition, track query-to-confirmed-meal success, time to log, portion corrections, and repeated unmatched dishes. For mobile, track save success, duplicate rate, pending outbox age, step disagreement reports, and battery complaints. Score maximization and raw session length alone are poor success measures.

Suggested decision gates are hypotheses: at least 70% of supported recruits can complete setup and a first log without a developer doing it for them; at least half of initial circles still have two participating people in week four; no unresolved data-loss/privacy incidents; and repeated interviews identify a benefit beyond an ordinary timer or group chat. Small cohorts cannot establish a reliable market-wide retention benchmark. Use the numbers and interviews to decide whether to simplify the rules, focus on one audience, or invest in acquisition.

Before a broad launch, require documented completion of the P0 items, native/store requirements for the chosen platforms, an end-to-end deletion/restore exercise, understandable source/scoring rules, provider/license clearance, and a supported rollback. Keep a staged rollout with the ability to pause invites or disable a failing integration.

## 14. Research boundaries and decisions still needed

Primary evidence came from the current app code and catalog manifest; official Apple, Google, Expo, Cloudflare, FTC, Washington AG, W3C, OWASP, and provider documentation; and first-party product descriptions linked next to the relevant findings. Pricing, quotas, policies, and third-party permissions can change. Recheck them at the purchase, provider submission, and store release milestones.

The work did not establish legal applicability for every state, audit third-party datasets against real restaurant labels, benchmark production traffic, obtain integration/entitlement approval, inspect competitors' private technology, or complete native-device certification. Those are explicit work items rather than assumptions of readiness.

The most useful next implementation milestone is **a safe 20–50-person web beta with account deletion, complete circle controls, bounded dashboard queries, and clear data permissions**. After that evidence, ship the smallest native app that materially improves the daily habit loop: automatic steps, reliable saving, and convenient focus sessions.
