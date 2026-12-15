# Work sticky bar layout

## Goal

Put hold clock controls and Log set in the sticky bar; move outcome/adjust alternatives into the scrollable exercise row.

## Sticky bar

**Timed holds**

1. Pause/Restart · Stop  
2. Log set  

**Rep sets:** Log set only.

## Exercise body row

Swap · Easier · Skip today · Never again · Couldn't finish · Skip set  

## Unchanged

- Pause ↔ Restart (not Unpause)  
- Stop freezes and pastes elapsed  
- Skip set vs Skip today remain distinct handlers  

## Modules

- `src/ui/sessionChalk.ts` — `workActionsHtml`, `workAdjustHtml`  
- `src/styles/session.css` — two-line sticky stack  
- Tests under `tests/ui/settingsAndReview.test.ts`, `sessionWorkAdjustMarkup.test.ts`, `sessionScreen.test.ts`
