# Itadakimasu App Surface Map

Snapshot of the current product surface, architecture, and supporting pipelines so work can resume quickly.

## Stack

- Next.js 14 App Router
- React client-heavy pages
- Prisma + PostgreSQL
- JWT auth via `jose`
- Anthropic Claude (`CLAUDE_MODEL` in `app/lib/anthropic.ts`) as the fallback for pages without structured recipe data
- Cheerio for metadata scraping
- Playwright for seasonal-data scraping
- Chrome extension for bookmark import

Key files:
- `app/page.tsx`
- `app/recipes/page.tsx`
- `app/weekly-planner/page.tsx`
- `prisma/schema.prisma`
- `lib/prisma.ts`
- `app/lib/anthropic.ts`

## Main Product Areas

### 1. Cooking / Saved Lists

Route:
- `/`

Files:
- `app/page.tsx`
- `app/components/shopping/SavedLists.tsx`

Purpose:
- Load the user's saved lists
- Show ingredients and recipes for the active list
- Let the user check off ingredients
- Let the user mark recipes as done / star them / remove them
- Suggest additional recipes based on ingredient overlap

Important behavior:
- Redirects to `/recipes` if there are no usable saved lists
- Optimistic ingredient check/uncheck in the UI
- Unstarred recipe removal shows a 5-second "Miam miam ?" rating prompt before final removal

### 2. Recipe Library

Route:
- `/recipes`

Files:
- `app/recipes/page.tsx`
- `app/components/recipes/RecipeCard.tsx`
- `app/components/recipes/AddRecipeForm.tsx`
- `app/components/layout/BottomOverlay.tsx`
- `app/components/common/DeleteConfirmationModal.tsx`

Purpose:
- Browse saved recipes
- Search recipes
- Infinite scroll through recipe pages
- Select multiple recipes
- Bulk add to list / star / delete
- Add recipe by URL
- Remove duplicate recipes

Important behavior:
- Search is debounced
- Pagination is server-backed
- Recipe selection drives the bottom action bar
- Add-by-URL creates a bare recipe row; enrichment is not automatically chained in the web flow

### 3. Weekly Planner

Route:
- `/weekly-planner`

Files:
- `app/weekly-planner/page.tsx`
- `app/components/recipes/WeeklyPlanner.tsx` — state, API calls, localStorage
- `app/components/planner/PlanView.tsx`, `PlanRow.tsx`, `PlanHistory.tsx` — presentational

Purpose:
- Generate a 5-recipe weekly plan from the user's library (deterministic scoring, no LLM)
- Show planner history
- Add one or all recipes to the list, or swap one
- Clear planner history

Important behavior:
- Accept writes planner history and adds the recipe to a saved list; it stays in the plan
- Swap replaces one recipe (kept ones stay), recorded as `rejected`
- Each card lists perishables it shares with the rest of the week
- The current plan persists in localStorage for 7 days

### 4. Auth Shell

Files:
- `app/components/auth/AuthScreen.tsx`
- `app/components/auth/Login.tsx`
- `app/components/auth/Signup.tsx`

Purpose:
- Shared login/signup screen shown by main pages when no token is present

### 5. Shared Layout

Files:
- `app/layout.tsx`
- `app/components/layout/Header.tsx`
- `app/components/common/LoadingOverlay.tsx`

Purpose:
- Fixed header with nav to Cooking / Recipes / Weekly Planner
- Global page wrapper and loading UI

## Core User Journeys

### Auth

Flow:
1. User signs up or logs in
2. API returns JWT
3. Web app stores it in `localStorage`

APIs:
- `POST /api/auth/signup`
- `POST /api/auth/login`

### Add Recipe From Web App

Flow:
1. User enters URL in `AddRecipeForm`
2. `app/recipes/page.tsx` calls `POST /api/import-recipe` with `final: true`
3. The recipe is saved with its title, image and ingredients; if the site blocks our server, only the link is saved

### Add Recipes To Saved List

Flow:
1. User selects recipes in `/recipes`
2. Bottom overlay calls `handleAddToList`
3. Page fetches `GET /api/saved-lists`
4. Page posts selected IDs to `POST /api/saved-lists`
5. Backend totals recipe ingredients into `SavedIngredient` (`lib/lists/sync.ts`)
6. User is redirected back to `/`

### Cooking / List Completion

Flow:
1. `/` fetches `GET /api/saved-lists`
2. `SavedLists.tsx` renders ingredients + recipes
3. Ingredient toggle calls `PATCH /api/saved-lists`
4. Star calls `PATCH /api/recipes/[recipeId]/star`
5. Remove calls `DELETE /api/saved-lists/[listId]/recipes/[recipeId]`

### Weekly Planning

Flow:
1. User clicks Generate Plan
2. `POST /api/weekly-planner` scores every recipe (season + history + starred) and returns the top 5
3. Accept calls `POST /api/weekly-plan-history` with `accepted`, then adds to saved list
4. Swap calls `POST /api/weekly-planner/swap` with `{ planIds, replaceId }` and gets the updated plan back

### Bookmark Import Via Chrome Extension

Flow (`chrome-extension/background.js`):
1. A bookmark is added or moved into a folder named `MIAM`; if the page is open, its HTML is captured from the tab
2. 30 seconds later (also at Chrome start and every 30 minutes) the worker compares the folder with the bookmarks it has already handled
3. Each new one goes to `POST /api/import-recipe`. When our server is blocked by the site it answers `needs-pages`, and the extension sends the page as read by Chrome
4. Bookmarks that were in MIAM before the first run are listed in the popup, not imported unasked. Recipes deleted in the app don't come back unless bookmarked again

## API Surface

### Auth

- `POST /api/auth/signup`
  - Body: `{ email, password }`
  - Creates user, hashes password, returns JWT

- `POST /api/auth/login`
  - Body: `{ email, password }`
  - Validates credentials, returns JWT

### Recipes

- `GET /api/suggestions`
  - Recipes to add to the current list, different on each call (`lib/planner/suggest.ts`): 2 best fits by the planner's scoring with extra jitter, and 2 drawn at random from mains and sides with no planner history in 4 weeks and nothing out of season

- `POST /api/import-recipe`
  - Body: `{ url, title?, pages?: { url, html }[], final? }`
  - Saves the recipe with metadata and ingredients. Returns `status`: `imported`, `exists`, `saved-without-ingredients`, or `needs-pages` with the `urls` our server couldn't read (nothing saved)

- `POST /api/import-recipe/missing`
  - Body: `{ urls }`
  - Returns the ones not in the caller's library

- `GET /api/recipes`
  - Query: `page`, `search`
  - Returns paginated recipes with nested ingredients

- `POST /api/recipes`
  - Body: `{ url, title, description, image, ingredients[] }`
  - Creates the recipe; ingredients get the same clean-up as an import

- `DELETE /api/recipes/[recipeId]`
  - Takes the recipe off its lists, then deletes it with its ingredients and planner history

- `PATCH /api/recipes/[recipeId]/star`
  - Toggles `recipe.starred`

- `POST /api/recipes/remove-duplicates`
  - Deduplicates a user's recipes by exact URL

- `POST /api/rating`
  - Legacy star-toggle route

### Saved Lists / Cooking

- `GET /api/saved-lists`
  - Returns the newest list with recipes and ingredients

- `POST /api/saved-lists`
  - Body: `{ recipeIds, listId? }`
  - Creates a new list or appends recipes to an existing list; ingredients follow (`lib/lists/sync.ts`)

- `PATCH /api/saved-lists`
  - Body: `{ ingredientId, checked }`
  - Updates one saved ingredient's checked state

- `GET /api/saved-lists/[listId]`
  - Returns a single saved list with nested relations

- `POST /api/saved-lists/[listId]/recipes`
  - Body: `{ recipeIds }`
  - Adds recipes to an existing list

- `DELETE /api/saved-lists/[listId]/recipes/[recipeId]`
  - Removes one recipe from one saved list

### Weekly Planner

- `POST /api/weekly-planner`
  - Body: `{ userId }`
  - Builds a 5-recipe plan from the user's main dishes (no LLM call)

- `POST /api/weekly-planner/swap`
  - Body: `{ planIds: number[], replaceId: number }`
  - Replaces one recipe, chosen against the kept ones; returns the full plan

- `POST /api/weekly-plan-history`
  - Body: `{ userId, recipeId, status }`
  - Records `accepted`, `rejected`, or `suggested`

- `POST /api/weekly-planner/reset`
  - Body: `{ userId }`
  - Deletes planner history

- `GET /api/weekly-planner/reset?userId=...`
  - Returns used recipes / planner history view data

### Ingredients / Metadata

- `GET /api/ingredients`
  - Returns all ingredients

- `POST /api/ingredients`
  - Creates ingredient if it does not already exist

## Data Model

Defined in `prisma/schema.prisma`.

### Main Models

- `User`
  - owns recipes, saved lists, weekly planner history

- `Recipe`
  - saved URL + metadata
  - unique per user on `(url, userId)`
  - has many `RecipeIngredient`
  - many-to-many with `SavedList`

- `Ingredient`
  - normalized ingredient entity
  - optional category/default unit/translated names
  - has season rows

- `RecipeIngredient`
  - join model carrying `quantity` and `unit`

- `SavedList`
  - user-owned cooking/shopping list

- `SavedIngredient`
  - aggregated ingredient attached to a saved list
  - always derived from the recipes on the list by `lib/lists`: amounts are totals, nothing outlives its recipes
  - carries quantity (0 = no amount, -1 = `unit` is the whole text), unit, category, checked state

- `IngredientSeason`
  - ingredient to month mapping for seasonality

- `WeeklyPlanHistory`
  - stores `accepted`, `rejected`, `suggested`

- `ShoppingList`
  - legacy JSON blob model, unused

## Supporting Pipelines

### 1. Ingredient Extraction Pipeline

Files:
- `lib/import/import-recipe.ts` — the whole import behind `/api/import-recipe` (scripts use `lib/import/extract.ts` directly)
- `lib/import/save.ts` — writes ingredients, links new ones to seasons, updates shopping lists with the recipe
- `lib/import/public-fetch.ts` — refuses to connect to internal network addresses, redirects included
- `lib/import/fetch.ts` — article URL first (print views are often bot-blocked), bot-challenge detection
- `lib/import/structured.ts` — WP Recipe Maker fields, schema.org JSON-LD, microdata
- `lib/import/normalize.ts` — shopping names ("thinly sliced pork belly" → "pork belly", "yellow onion" → "onion"), amounts, units
- `lib/import/synonyms.ts` — one name per product ("spring onion" → "green onion", "toban djan" → "doubanjiang"), French names. After changing it, run `npm run ingredients:tidy` to apply it to stored recipes
- `lib/import/claude.ts` — fallback: ingredient section only, `CLAUDE_MODEL` (Haiku) at low effort
- `lib/import/extract.ts` — orchestration, exclusions, merging repeats

Pipeline:
1. Fetch the article (or the saved URL)
2. Structured data if present — no API call (≈70% of the current library: Just One Cookbook, WPRM sites)
3. Otherwise Claude on the ingredient section (Hiroko's Recipes and other plain pages)
4. Clean names, drop excluded pantry staples, merge repeated ingredients
5. Upsert ingredients (+ season rows) and recipe-ingredient joins

### 2. Metadata Pipeline

File:
- `lib/import/metadata.ts` (called by `lib/import/import-recipe.ts`)

Pipeline:
1. Use the page the import already read
2. Parse OG/twitter/title/description/image tags
3. Special-case WPRM print pages via the "Go Back" URL
4. Optionally persist metadata onto the recipe

### 3. Weekly Planner Pipeline

Files:
- `app/api/weekly-planner/route.ts`, `app/api/weekly-planner/swap/route.ts`
- `lib/planner/load.ts` — load candidates, filter, dedupe, format
- `lib/planner/features.ts` — reuse keys, proteins, dish types, main-dish/plannable filters
- `lib/planner/plan.ts` — greedy plan builder, shared-ingredient listing
- `lib/planner/score.ts` — season score
- `lib/weekly-plan-history.ts`
- `lib/weekly-planner-weights.ts`

Pipeline:
1. Load all user recipes with ingredients + seasons
2. Pool = main dishes only (drops sides, standalone sauces/dressings, how-tos, empty recipes), one per duplicated title
3. Base score = history weight + season score (in-season produce +8 each, max 3; out-of-season -25 each; pantry/year-round neutral)
   + health (`lib/planner/health.ts`): +3 per vegetable (max 3), -10 if none, -6 if deep-fried
4. Pick 4 mains greedily (5 if the library has no side dishes): each pick adds +6 per perishable already in the plan (max 2; staples like onion/garlic/ginger/green onion don't count), -10 per repeated protein, -20 per repeated dish type (curry, noodle, rice bowl, deep-fried…), -20 per meat meal beyond 2, +8 for the first fish meal, plus 0–15 random jitter
5. Add one side dish as the 5th recipe (`lib/planner/sides.ts`): side pool = plannable non-mains minus "Homemade …" components; score = history + season, +5 per vegetable the mains don't have (max 3), +6 per perishable shared with them (max 2), plus jitter
6. Store `suggested` history rows for all 5
7. Return planner cards (`kind: "main" | "side"`) with in/out-of-season lists and shared ingredients. Swapping the side brings another side; swapping a main brings another main

Weights in `lib/weekly-planner-weights.ts`:
- recently accepted: `-50`
- recently rejected: `-20`
- recently suggested: `-10`
- never used: `+30`
- starred: `+10`

### 4. Seasonal Data Pipeline

Files:
- `lib/seasons/calendar.ts` — hand-curated France calendar, source of truth
- `lib/seasons/match.ts` — ingredient name → calendar entry; in/out/neutral status
- `lib/seasons/link.ts` — sync one ingredient's `IngredientSeason` rows
- `scripts/link-seasons.ts` — `npm run seasons:link [-- --apply]`
- `scripts/scrape-mangerbouger.ts` + `scripts/scraped-seasonal-data.json` — reference scrape only, no DB writes

Pipeline:
1. Edit `lib/seasons/calendar.ts` (optionally diff against a fresh scrape)
2. `npm run seasons:link` to preview, `-- --apply` to write `IngredientSeason`
3. New ingredients are linked automatically on creation (extractor, ingredients API, maintenance scripts)

### 5. Ingredient Maintenance Scripts

Files:
- `scripts/refresh-all-ingredients.ts`
- `scripts/fix-missing-ingredients.ts`
- `scripts/clean-ingredients.ts`
- `scripts/clean-excluded-ingredients.ts`

## Chrome Extension Surface

Files:
- `chrome-extension/manifest.json`
- `chrome-extension/background.js`
- `chrome-extension/popup.js`
- `chrome-extension/popup.html`

Responsibilities:
- sign in from the popup and keep the JWT in Chrome storage
- import new `MIAM` bookmarks in the background, reading pages our server can't
- popup: status, retry unreadable pages, import or ignore older bookmarks
- badge: `!` when signed out, or the number of recipes that couldn't be read

## Cross-Cutting Architecture

### Auth Model

- Web app stores JWT in `localStorage`
- Pages manually attach `Authorization: Bearer ...`
- Middleware exists in `middleware.ts`, but only covers a small and partly outdated subset of API routes
- Some routes self-verify JWT
- Some routes trust `userId` from request body/query instead of authenticating it server-side

### State Management

- All state is local React state
- No global state library
- Parent pages own fetch/auth/loading state

### Navigation

- Fixed header nav across the main pages
- Several client-side redirects with `router.push()` based on app state

### Caching

- `/api/recipes` and `/api/saved-lists` set cache headers
- `/recipes` fetch also uses `force-cache` + `revalidate`

### Prisma Access

There are two Prisma singleton files:
- `lib/prisma.ts`
- `app/lib/prisma.ts`

Routes import both patterns inconsistently.

## Active vs Legacy Surface

### Clearly Active

- `/`
- `/recipes`
- `/weekly-planner`
- `SavedLists.tsx`
- `RecipeCard.tsx`
- `/api/saved-lists*`
- `/api/recipes*`
- `/api/import-recipe`
- `/api/weekly-planner`
- Chrome extension import flow

### Legacy / Partially Orphaned / Suspicious

- `app/components/shopping/ShoppingList.tsx` appears unused
- `app/components/recipes/RecipeList.tsx` appears unused
- `POST /api/rating` duplicates star-toggle behavior
- `ShoppingList` table: left from an older JSON-based list system, nothing reads or writes it

## Important Structural Observations

1. The current app's main model is:
   - `Recipe -> SavedList -> SavedIngredient`

2. An unused JSON `ShoppingList` table remains from an older version.

3. The extension and the web add-by-URL form share one import (`lib/import/import-recipe.ts`).

4. There is an architectural mismatch between:
   - current cooking/saved-list UX
   - planner context sourcing

## Good Next Review Angles

If resuming analysis later, the best next passes are:

1. Auth and trust boundary audit
2. UX/perf audit by surface
3. Current-vs-legacy cleanup map
4. Data integrity audit for saved-list aggregation and removal
5. Planner pipeline review, especially alternatives and checked-ingredient sourcing
