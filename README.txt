STRIDE — FOCUS & HEALTH

A working first version of the daily dashboard and scoring model.

RUN LOCALLY
Requires Node.js 22 or later. No dependency installation is needed.
  npm start
Open http://127.0.0.1:4173
  npm test
Runs 20 scoring, streak, freeze, nutrition, and time-zone checks.

WHAT WORKS
Four capped scoring pillars; manual focus, workout, cardio, food and step logs;
distraction deductions and pending evidence requests; a persistent 25/50 minute
focus timer; history and filtering; per-day locked macro targets; weekly splits;
4 AM local scoring days; streak boosts and earned monthly freezes; JSON export;
responsive dashboard; sample friend rankings and member comparisons.

STORAGE AND SCOPE
Logs are stored in localStorage on the current browser and origin. Nothing syncs
between browsers or devices. The hosted Site is owner-private. Other league
members are explicitly sample data. Start my own day removes sample activity
from this browser and starts a personal workspace. There is no live league,
server authentication, automated app monitoring, food search, external health
sync, or independent evidence review in this first version. All real logs and
timer activity remain self-reported. Client-side records are editable by the
browser owner and must not be treated as tamper-resistant.

PROVISIONAL RULES
Focus: earn 5 points/hour, capped at 30 before deductions. Distracting use
deducts 5 points/hour. Focus cannot be negative. This resolves the brief's
ambiguous baseline as earned focus points, rather than awarding free points.
Training: 15 points for the scheduled workout or recovery plan, plus up to
10 points for 30 minutes of dedicated cardio.
Nutrition: equally weight calories, protein, carbs and fat. Each gets full credit
within 5% of its target and falls linearly to zero at 25% deviation, in either
direction. Defaults are demonstration values, not personalized health advice.
Movement: 2 points per 1,000 steps, capped at 20. Daily totals replace snapshots.
No active-calorie bonus is awarded. Cardio and steps have their separate caps.
Round each pillar to one decimal, sum base points, then round the streak bonus
to one decimal and add it. This makes displayed totals reconcile.
Consistency: at least 70 base points extends a streak. Every 7 active streak
days adds 5%, capped at 15%. An incomplete current day waits until reset before
breaking the streak. A freeze preserves length without counting as an active
day or awarding points. Earn one per 7 qualifying days in the current month,
up to two; unused freezes expire monthly. Apply freezes before the daily reset.
Daily targets are snapshotted on day creation; changes apply to new scoring days.
The time zone is captured from the browser on first setup. Time-zone travel
changes and league-wide synchronization need an explicit future policy.

NEXT BUILD PHASE
1. Add server identity, durable users/groups/memberships, invitations and access.
2. Move all authoritative scoring and day closure to the server. Keep append-only
   activity events, source provenance, scoring-rule versions and audit history.
3. Enforce unique (user, provider, source_event_id), idempotent imports, immutable
   day targets, controlled goal changes and independent evidence review.
4. Hevy: keep API credentials on the server; import workouts, match scheduled
   routines and deduplicate by workout ID. Docs: https://developers.hevy.com/
5. Apple Health: use an authorized Apple-platform HealthKit companion; aggregate
   overlapping phone/watch step sources before syncing scoring-day totals.
   https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data
6. Nutrition: add FoodData Central search and serving conversions through a
   server-held key. Docs: https://fdc.nal.usda.gov/api-guide/
7. Add deterministic league tie rules, a late-sync correction window, approval
   roles, server time-zone enforcement, and data retention/deletion policies.

FILES
dist/index.html, styles.css, app.mjs: application and responsive interface.
dist/scoring.mjs: pure scoring and time-zone model.
tests/scoring.test.mjs: meaningful boundary and anti-double-counting checks.
server.mjs: development-only static server. The hosted Site serves dist directly.
.openai/hosting.json: identity and static publication configuration.
