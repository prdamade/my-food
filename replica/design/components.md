# Components

Built in `app/src/components/ui.tsx`. Colours, type, spacing and corners come from `app/src/design/tokens*.json`.
Icons: Lucide (open licence). Type: the iPhone's system font. App icon: drawn for this app.

| component | variants | states | screen reader |
| --- | --- | --- | --- |
| Button | primary, secondary, text, danger | default, pressed, disabled, loading | role, label, busy and disabled |
| IconButton | plain, filled | default, pressed | label required; 44 pt target |
| Field | any keyboard | default, hint, error | label, error announced |
| Notice | any tone, optional action | n/a | announced as an alert |
| Stepper | with or without a unit | default, at minimum | "Less" and "More" plus the item name |
| Plate | n/a | empty, partial, full, over target | one sentence with left, eaten and target |
| MacroBars | n/a | empty, partial, full | one sentence per macro |
| MacroLine | n/a | n/a | read as text |
| Meal row | photo, no photo | analysing, draft, saved, failed | name, calories, state |

Still to build with their screens: option card, number picker, quiz progress, restaurant row, pick card, source badge,
plan card, tab bar, chart, chips, search field.
