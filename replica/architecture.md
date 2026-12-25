# Architecture: personal food app (rebuild of MenuFit + Cal AI core features)

For one person, installed privately on their own iPhone. Not sold and not listed on the App Store.

## Stack

| layer | choice | why |
| --- | --- | --- |
| iPhone app | Expo SDK 58 (React Native, TypeScript), Expo Router | builds for iPhone from Windows |
| builds | GitHub Actions on a Mac runner, unsigned `.ipa` | needs no Apple account to build; `.github/workflows/build-ipa.yml` |
| install | Sideloadly on Windows signs and installs the `.ipa` | works with a free Apple Account (lasts 7 days, then renew) or a paid one (1 year) |
| styling | tokens from replica-design, StyleSheet | no extra library |
| database, auth, files | Supabase (Postgres, email and password, private bucket) | one service for all three |
| server code | Supabase Edge Functions (TypeScript) | keeps the API keys off the phone |
| AI | Claude API, `claude-opus-5-6`, official `@anthropic-ai/sdk` | reads photos and menus, returns typed data |
| nearby restaurants | Google Places API (New) | worldwide name and location search |
| barcodes | Open Food Facts | free, no key |
| food search | USDA FoodData Central | free key, generic foods |
| restaurant nutrition | Claude web search on the restaurant's own site, else a labelled estimate | no licence deal needed |
| Apple Health | `@kingstinct/react-native-healthkit` | has an Expo config plugin |
| widget | `expo-widgets` | first-party |
| Watch app | `expo-apple-targets`, small SwiftUI app | Expo has no Watch support of its own |
| reminders | local notifications on the phone | no server or email needed |
| payments | demo store, no real money | nobody to charge |

FatSecret was rejected: most of its data may be kept for 24 hours only, and its free tier has no barcodes.

### What is fake on purpose

The trial, plans, purchase and restore screens all work, but against a demo store. No card, no charge.
The owner account is always unlocked. Selling the app later means swapping in StoreKit.

## Schema

See `schema.sql`. Tables: 24, plus one view (`daily_totals`). Access rules: row level security on every table.

- The phone reads and writes diary rows directly, limited to its own user.
- Menus, recommendations, deals, subscriptions and AI usage are written by the server only.
- Tested on an in-memory Postgres with stand-ins for Supabase auth and storage. Retest on the real project.

## API

Edge Functions. All need a signed-in user.

| method path | does | input | output | flow |
| --- | --- | --- | --- | --- |
| POST /make-plan | works out targets by formula, saves them | quiz answers | targets | F01 |
| POST /analyze-meal | photo, label or text to a draft meal | mode, photo path or text, request id | draft meal with items | F02, F04 |
| GET /food-barcode | looks up one scanned barcode | barcode | food or not found | F04 |
| GET /food-search | searches generic foods | query | foods | F04 |
| POST /restaurants-search | nearby or by name | location or query | places | F03 |
| POST /restaurant-menu | starts a menu lookup, or returns its state | place id | menu id, status, items | F03 |
| POST /scan-menu | printed menu photo to items | photo path, restaurant id (optional) | menu id, status, items | F06 |
| POST /picks | ranks a menu against what is left today | menu id, filters or targets | ranked picks | F03 |
| POST /healthify | suggests swaps that lower calories | menu item id | swaps, new macros | F05 |
| POST /menu-chat | answers a question about one menu | menu id, message | reply | F03 |
| POST /deals | finds current public offers with links | restaurant id | deals | F03 |
| POST /demo-subscription | trial, buy, cancel, restore | action, plan | subscription | F01, F08 |
| POST /redeem-referral | links an invited user | code | ok | F01 |
| POST /delete-account | deletes photos, then the user | confirmation | ok | F08 |

Database functions: `create_group(name, nickname)`, `join_group(code, nickname)`.
Everything else is a direct table read or write under row level security: meals, meal items, saved meals,
water, weight, exercise, reminders, preferences, targets, favourites, profile, group score.

Webhooks in: none. Webhooks out: none. Scheduled jobs: none.
A menu lookup still pending after 3 minutes is marked failed the next time it is read.

## How the main parts work

**Photo scan.** The phone shrinks the photo to about 1,000 px, strips its location, uploads it and creates the
meal as `analysing`. Claude returns items with amounts and a confidence. Code adds up the totals and rejects
impossible ones. The meal stays a draft until saved. If the scan fails, the photo and meal stay for a retry.

**Restaurant picks.** Claude finds the menu once and the result is reused for 30 days. An item is `official` only
with a link to the restaurant's own page. Everything else is `estimated` and says so. Code, not the AI, does the
ranking: calories and macros left today, goal, time of day, dislikes. Claude then writes how to order the top picks.

**Healthify.** Code recalculates each swap and drops any that does not lower calories.

**Claude calls.** Structured outputs, checking `stop_reason` before use. Server-side refusal fallback on.
Web search returns citations, which cannot be combined with structured output, so a lookup is two calls:
search first, then shape the result.

## The parts that bite

- **Free signing:** 7-day expiry and 3 sideloaded apps at most. Not confirmed on a free account: Apple Health, the widget and the Watch app. Push and iCloud are not available.
- **Sign in with Apple:** left out for now, because it depends on what the signing account allows. Email and password works on any.
- **Time zones:** each entry stores a UTC time and the local date it was logged. Travel never moves a meal.
- **Retries:** ids are made on the phone, and each AI request has a unique id. A retry cannot log or bill twice.
- **Races:** a unique index allows one pending lookup per restaurant.
- **Spending:** `ai_calls` records each call. A daily cap (default $2) stops new calls. Set provider caps too.
- **Google storage rules:** only the place id is kept. Names are fetched live, with Google attribution.
- **Allergies:** items that may conflict are flagged, never called safe. Always ask the restaurant.
- **Calorie floor:** the database refuses targets under 1,200. Under-18s get no weight-loss plan.
- **Offline:** the diary is cached and entries queue. Scans and restaurant search need a connection.
- **Apple Health:** imported rows keep their Health id, so syncing twice adds nothing.
- **Privacy:** meal photos go to Claude after consent. This model requires 30-day data retention.
- **Sign-ups:** closed after the owner's account exists. Open them only to let a friend into a group.
- **Friends:** each friend's iPhone must be registered with the Apple account and needs a new build.
- **Watch app:** its plugin's author has not tested every target type, and there is no Mac here to debug on.

## What the owner must set up

Keys go into the services' own settings, never into chat or the code.

| account | needed at | cost |
| --- | --- | --- |
| Supabase | M1 | free tier |
| Claude Console API key | M1 | pay per use; roughly $0.04 per photo (estimate) |
| GitHub | M1 | free plan includes $12 of runner time a month, about 190 Mac minutes in a private repository |
| Apple Account | M1, for the first install | free, but the app must be renewed every 7 days. $99 a year makes that yearly |
| USDA FoodData Central key | M2 | free |
| Google Cloud with Places API (New) | M3 | 5,000 free Pro searches a month, then $32 per 1,000; needs a billing account |

The photo estimate assumes about 3,000 input and 1,500 output tokens at $4 and $20 per million.
Restaurant lookups cost more, because they search the web. Measure them in M3.

## Build order

| milestone | goal | screens | functions |
| --- | --- | --- | --- |
| M1 | Vertical slice: sign in, photograph a meal, fix it, see today's total on the real iPhone | S05, S07, S08, S09, S10 | analyze-meal |
| M2 | Onboarding and every way to log | S01, S02, S03, S04, S11, S18 | make-plan, food-barcode, food-search, delete-account |
| M3 | Eating out | S12, S13, S15 | restaurants-search, restaurant-menu, picks |
| M4 | Demo paywall | S06 | demo-subscription |
| M5 | Should-haves | S14, S16, S17 | scan-menu, healthify |
| M6 | Could-haves | S19 Deals, S20 Menu chat, S21 Groups, widget, Watch app | menu-chat, deals, redeem-referral |
| M7 | Fixes from replica-entrepreneur | to be decided | to be decided |

## Feature coverage

| feature | milestone |
| --- | --- |
| Goal quiz (sex age height weight activity goal pace) | M2 |
| Imperial and metric units | M2 |
| Diet preferences dislikes and allergies | M2 |
| Calculated daily calorie and macro plan | M2 |
| Edit any calorie or macro target | M2 |
| Sign up with Apple or email | M1 |
| Delete account and data in app | M2 |
| Daily dashboard with calorie and macro rings | M1 |
| Week strip to view other days | M2 |
| Photo meal scan with calorie and macro estimate | M1 |
| Review and correct a scan before saving | M1 |
| Edit ingredients and servings of a logged meal | M1 |
| Barcode scan | M2 |
| Text food search and manual entry | M2 |
| Nearby restaurants from location | M3 |
| Search restaurants by name | M3 |
| Ranked meal picks for my goal at a restaurant | M3 |
| Meal detail with macros and how to order steps | M3 |
| Mark nutrition as official or estimated | M3 |
| Picks use the calories and macros left today | M3 |
| Log a restaurant pick in one tap | M3 |
| Subscription with free trial and restore purchases | M4 |
| Paywall shows the billed amount most prominently | M4 |
| Calorie floor and medical and allergy disclaimers | M2 |
| Consent before photos go to a third-party AI | M1 |
| Healthify swaps for an order | M5 |
| Filter picks by breakfast lunch dinner food or drinks | M5 |
| Meal finder by calories and protein | M5 |
| Favourite restaurants | M5 |
| Scan a printed menu with the camera | M5 |
| Nutrition label scan | M5 |
| Saved meals and custom recipes | M5 |
| Describe a meal in text | M5 |
| Water logging | M5 |
| Exercise logging | M5 |
| Weight log and progress chart | M5 |
| Apple Health sync (steps weight energy) | M5 |
| Logging streak | M5 |
| Meal reminders | M5 |
| AI chat about a menu | M6 |
| Daily score 0 to 100 | M6 |
| Groups | M6 |
| Referral codes | M6 |
| Home screen widget | M6 |
| Apple Watch app | M6 |
| Deals freebies and BOGOs | M6 |
