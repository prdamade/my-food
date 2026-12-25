# Recon map: MenuFit + Cal AI, merged (iPhone)

Scope (confirmed, all 46 buildable features): know what to order at a restaurant, and log anything you eat, against one daily budget.
For: the owner only, private install, not for sale
Date: 2026-12-24

## Terms check

Both companies' terms define their website as part of the service and restrict this kind of use.

- MenuFit terms, section 11: no access "to develop, train or improve a competing product". No scraping.
- Cal AI terms, section 6: no reverse engineering or competitive analysis.

The MenuFit home page and links were read before its terms were opened. For Cal AI, only the home page's
links and the terms were read. After that, work moved to App Store listings and independent write-ups.
Do not use an account in either app for this project, and do not reopen either website for research.
This is a flag, not legal advice.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | MenuFit home page | https://menufit.com/ | read once, before terms; now off limits |
| 2 | MenuFit terms | https://menufit.com/terms-and-conditions/ | updated 2026-12-04 |
| 3 | MenuFit App Store | https://apps.apple.com/us/app/menufit/id6746144481 | 4.8, 55K ratings, v1.0.60, reviews |
| 4 | MenuFit UI breakdown | https://screensdesign.com/showcase/menufit-healthy-eating-out | 34 onboarding steps, hard paywall |
| 5 | Cal AI terms | https://www.calai.app/tos | updated 2025-11-28; site now off limits |
| 6 | Cal AI App Store | https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616 | 4.8, 381K ratings, reviews |
| 7 | Cal AI teardown | https://screensdesign.com/articles/cal-ai-onboarding-paywall-analysis/ | quiz to first scan |
| 8 | Cal AI walkthrough chapters | https://screensdesign.com/apps/cal-ai-calorie-tracker/ | chapter list only |
| 9 | Cal AI review | https://aumiqx.com/ai-tools/cal-ai-app-review-nutrition-tracker-2026/ | no proven accuracy figure |
| 10 | Cal AI removal by Apple | https://techcrunch.com/2026/04/21/apples-cal-ai-crackdown-signals-its-still-policing-the-app-store/ | seen as a search summary, not opened |

Not used: either app itself, help centers, walkthrough videos. Anything below marked "guess" needs that caveat.

## Core loop

Open the app, see what is left today, get a meal that fits (at a restaurant or by photo), log it in one tap.

MenuFit advises but does not clearly log. Cal AI logs but does not advise on what to order. The join is the product.

## Screens

These are the merged app's screens. "Seen in" says where the pattern was observed.

| ID | screen | how to reach | purpose | key components | seen in | states to build |
| --- | --- | --- | --- | --- | --- | --- |
| S01 | Welcome | first launch | promise, start, sign in | hero, buttons | Cal AI | default |
| S02 | Goal quiz | S01 | body metrics, goal, pace | progress bar, option cards, pickers | both | empty, filled, invalid |
| S03 | Food preferences | S02 | diet, dislikes, allergies | chips, search | MenuFit | empty, filled |
| S04 | Your plan | S03 | show and edit targets | macro cards, editor | both | building, ready, error |
| S05 | Sign up | S04 | create account | Apple button, email form | Cal AI | default, loading, error |
| S06 | Paywall | S05, gated features | trial and plans | plan cards, billed price, restore | both | loading, ready, purchasing, failed, subscribed |
| S07 | Today | tab | budget left and meals | ring, macro rings, week strip, meal rows | Cal AI | empty, loading, filled, over budget, offline |
| S08 | Add menu | plus button | choose how to log | action sheet | Cal AI | default |
| S09 | Camera | S08 | scan food, barcode, label | camera, mode switch, shutter, gallery | Cal AI | permission denied, ready, analysing, failed |
| S10 | Meal result | S09, S11, S15 | check, fix, save | macro cards, stepper, ingredient rows | Cal AI | draft, saving, saved, low confidence, error |
| S11 | Food search | S08 | find or type a food | search, rows, custom form | Cal AI | empty, results, none, error |
| S12 | Eat out | tab | nearby and search | search, restaurant rows, favourites | MenuFit | location denied, loading, filled, none, error |
| S13 | Restaurant | S12 | ranked picks | pick cards, filters, menu list | MenuFit | analysing, filled, no menu data, error |
| S14 | Menu scan | S13, S08 | read a printed menu | camera, item list | ours | permission denied, reading, filled, failed |
| S15 | Pick detail | S13 | macros, how to order, swaps, log | macro cards, steps, source badge | MenuFit | default, swapping, logged, error |
| S16 | Progress | tab | weight, calories, streak | charts, range switch | Cal AI | empty, filled |
| S17 | Log exercise or water | S08 | adjust the day | form, stepper | Cal AI | empty, saved, error |
| S18 | Profile and settings | tab | targets, prefs, Health, plan, delete | setting rows, switches | Cal AI | default, saving, error |

## Flows

```
F01 New user gets a plan
    S01 -> S02 -> S03 -> S04 -> S05 -> S06 -> S07
    number to beat: 34 onboarding steps (MenuFit, source 4). Target 12 or fewer.
    edge: under 18, unsafe pace, trial declined, purchase fails, sign-up fails after quiz

F02 Log a meal by photo
    S07 -> S08 -> S09 -> S10 -> S07
    target clicks: 4 (plus, scan, shutter, save)
    edge: camera denied, not food, blurry, offline, absurd total (a reviewer saw 27 million calories)

F03 Find what to order and log it
    S12 -> S13 -> S15 -> S07
    target clicks: 3 (restaurant, pick, log)
    edge: location denied, no menu data, breakfast item at dinner, allergy conflict, nothing fits budget

F04 Log by barcode, label or search
    S07 -> S08 -> S09 or S11 -> S10 -> S07
    edge: unknown barcode, wrong serving size, no results

F05 Make an order healthier
    S15 -> swaps -> S15
    edge: swap raises calories (reported in a MenuFit review); reject it

F06 Scan a printed menu
    S08 or S13 -> S14 -> S13 -> S15
    edge: unreadable menu, foreign language, no prices

F07 Track progress
    S16; S08 -> S17; S18 -> Apple Health
    edge: no data, Health declined, duplicate entries from Health

F08 Manage plan and account
    S18 -> targets, subscription, restore, delete account
    edge: expired subscription, delete while subscribed
```

Click targets are ours. The originals' own click counts were not measured.

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary, secondary, text, danger | default, pressed, disabled, loading | all |
| Option card | single, multi | default, selected | S02, S03 |
| Number picker | height, weight, age | default, invalid | S02, S18 |
| Progress bar | quiz | n/a | S02, S03 |
| Ring | large calories, small macro | empty, partial, full, over | S07 |
| Macro card | calories, protein, carbs, fat | default, editable | S04, S10, S15 |
| Meal row | photo, no photo | default, analysing, failed | S07, S11 |
| Restaurant row | nearby, favourite | default, closed | S12 |
| Pick card | ranked | default, allergy warning | S13 |
| Source badge | official, estimated | n/a | S10, S13, S15 |
| Plan card | monthly, yearly | default, selected | S06 |
| Camera frame | food, barcode, label, menu | ready, working, denied | S09, S14 |
| Tab bar with plus | n/a | default, active | S07, S12, S16, S18 |
| Chart | weight, calories | empty, filled | S16 |
| Chip, stepper, search field, toast, sheet, setting row, skeleton, empty state | n/a | standard | various |

## Inferred data model

```
Profile        user_id, birth_date, sex, height_cm, activity, goal, pace, units
               evidence: S02; confidence: high
Preference     user_id, kind (diet | dislike | allergy), value
               evidence: S03, source 4; confidence: high
Target         user_id, starts_on, calories, protein_g, carbs_g, fat_g, is_custom
               evidence: S04, source 7; confidence: high
Meal           id, user_id, eaten_at, name, source (photo | barcode | label | search | restaurant | manual),
               calories, protein_g, carbs_g, fat_g, servings, photo_path, status, menu_item_id
               evidence: S07, S10; confidence: high (menu_item_id is ours)
MealItem       id, meal_id, name, amount, unit, calories, protein_g, carbs_g, fat_g
               evidence: S10 ingredient list; confidence: high
SavedFood      id, user_id, name, items (json), macros
               evidence: source 8 "Creating a Custom Meal"; confidence: medium
Restaurant     id, place_id, name, lat, lng, chain_id
               evidence: S12; confidence: medium
MenuItem       id, restaurant_id or chain_id, name, meal_time, kind (food | drink), macros,
               nutrition_source (official | estimated), fetched_at
               evidence: S13; confidence: guess
Recommendation id, user_id, menu_item_id, score, reason, order_steps, created_at
               evidence: S13, S15; confidence: guess
Favourite      user_id, restaurant_id
               evidence: source 4; confidence: medium
WeightEntry, WaterEntry, ExerciseEntry   user_id, logged_at, amount, source (manual | health)
               evidence: source 8; confidence: medium
Subscription   user_id, product_id, status, trial_ends_at, renews_at
               evidence: S06; confidence: high
```

Relationships: User 1-1 Profile, User 1-n Target, User 1-n Meal, Meal 1-n MealItem,
Restaurant 1-n MenuItem, MenuItem 1-n Recommendation, User n-n Restaurant through Favourite.

## Feature matrix

See `features.csv`. Must: 25, should: 14, could: 7, skip: 3.

## Out of scope (cannot or should not be cloned)

- MenuFit's restaurant and menu database. Use a licensed nutrition API, plus AI estimates that are labelled.
- A licensed deals feed. The personal version finds public offers by web search instead.
- Names, logos, icons, copy, testimonials, user counts, restaurant logos and food photos.
- Any claim of proven accuracy. No independent accuracy figure was found for Cal AI either.

## Problems in the originals to design around

- MenuFit: a reviewer measured calorie errors of 28% and 40%, always too low.
- MenuFit: targets barely affect picks; picks ignore the time of day.
- Cal AI: wrong sodium and fibre from barcodes; meals lost after a slow scan.
- Cal AI: Apple pulled it in April 2026, citing a misleading paywall, then reinstated it.

## Size

Screens 18 at recon (21 after planning), flows 8, entities 14.

Hard parts:

1. Restaurant nutrition data. Coverage, licence terms and cost are all unknown until vendors quote.
2. Scan accuracy, with a correction step fast enough that people use it.
3. iPhone delivery from this Windows PC. It needs a cloud build service and a paid Apple Developer account.
   Camera, Apple Health and purchases need a real iPhone to test.

Size: L with every row. M for the 25 must-haves only.
