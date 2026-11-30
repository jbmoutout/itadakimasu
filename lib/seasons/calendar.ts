/**
 * Seasonal produce calendar for France — the single source of truth for
 * ingredient seasonality. The DB `IngredientSeason` rows are derived from this
 * file by `npm run seasons:link`; never edit those rows by hand.
 *
 * Based on the mangerbouger.fr calendar (see scripts/scraped-seasonal-data.json),
 * hand-corrected: fixed mistranslations (ail, raisin, pêche de vigne, pied de
 * mouton), filled month gaps, merged duplicates, dropped imports, and added
 * produce common in this recipe collection (daikon, napa cabbage, kabocha…).
 *
 * Two kinds of entries:
 * - `months`: grown in France in those months (1–12). Outside them the
 *   ingredient is "out of season".
 * - `yearRound: true`: produce that's always available (storage crops,
 *   cultivated mushrooms, imports). Neutral — never helps or hurts a recipe.
 *
 * `aliases` are matched after normalisation (lowercase, no accents, singular),
 * and include the French name so French-language recipes match too.
 */

export interface SeasonalEntry {
  key: string;
  fr: string;
  months: number[];
  aliases?: string[];
}

export interface YearRoundEntry {
  key: string;
  fr?: string;
  yearRound: true;
  aliases?: string[];
}

export type CalendarEntry = SeasonalEntry | YearRoundEntry;

const AUTUMN_WINTER = [1, 2, 3, 10, 11, 12];

export const CALENDAR: CalendarEntry[] = [
  // ── Vegetables ────────────────────────────────────────────────
  { key: "artichoke", fr: "artichaut", months: [5, 6, 7, 8, 9] },
  { key: "asparagus", fr: "asperge", months: [4, 5, 6], aliases: ["green asparagus", "white asparagus"] },
  { key: "eggplant", fr: "aubergine", months: [6, 7, 8, 9], aliases: ["aubergine", "japanese eggplant", "chinese eggplant"] },
  { key: "beetroot", fr: "betterave", months: [1, 2, 3, 7, 8, 9, 10, 11, 12], aliases: ["beet"] },
  { key: "swiss chard", fr: "blette", months: [6, 7, 8, 9, 10, 11], aliases: ["chard", "blette"] },
  { key: "broccoli", fr: "brocoli", months: [6, 7, 8, 9, 10, 11], aliases: ["broccolini", "tenderstem broccoli"] },
  { key: "cardoon", fr: "cardon", months: [1, 2, 3, 11, 12] },
  { key: "celery", fr: "céleri branche", months: [6, 7, 8, 9, 10, 11], aliases: ["celery stalk", "celery rib"] },
  { key: "celeriac", fr: "céleri-rave", months: [1, 2, 3, 9, 10, 11, 12], aliases: ["celery root"] },
  { key: "cabbage", fr: "chou", months: AUTUMN_WINTER, aliases: ["green cabbage", "white cabbage", "savoy cabbage", "pointed cabbage", "chou vert"] },
  { key: "red cabbage", fr: "chou rouge", months: [1, 2, 3, 9, 10, 11, 12], aliases: ["purple cabbage"] },
  { key: "napa cabbage", fr: "chou chinois", months: [1, 2, 10, 11, 12], aliases: ["chinese cabbage", "hakusai", "chou chinois"] },
  { key: "brussels sprout", fr: "chou de bruxelles", months: AUTUMN_WINTER },
  { key: "cauliflower", fr: "chou-fleur", months: [1, 2, 3, 9, 10, 11, 12] },
  { key: "kohlrabi", fr: "chou-rave", months: [5, 6, 7, 8, 9, 10] },
  { key: "cucumber", fr: "concombre", months: [5, 6, 7, 8, 9, 10], aliases: ["japanese cucumber", "english cucumber", "persian cucumber"] },
  {
    key: "winter squash",
    fr: "courge",
    months: [1, 2, 9, 10, 11, 12],
    aliases: ["squash", "pumpkin", "kabocha", "kabocha squash", "butternut", "butternut squash", "red kuri squash", "potimarron", "potiron", "acorn squash", "spaghetti squash"],
  },
  { key: "zucchini", fr: "courgette", months: [5, 6, 7, 8, 9, 10], aliases: ["courgette", "summer squash"] },
  { key: "pattypan squash", fr: "pâtisson", months: [7, 8, 9] },
  { key: "watercress", fr: "cresson", months: [1, 2, 3, 4, 5, 10, 11, 12], aliases: ["cress"] },
  { key: "chinese artichoke", fr: "crosne", months: [1, 2, 3, 11, 12] },
  { key: "endive", fr: "endive", months: [1, 2, 3, 4, 10, 11, 12], aliases: ["belgian endive", "chicory"] },
  { key: "spinach", fr: "épinard", months: [1, 2, 3, 4, 5, 9, 10, 11, 12], aliases: ["baby spinach"] },
  { key: "fennel", fr: "fenouil", months: [5, 6, 7, 8, 9, 10, 11], aliases: ["fennel bulb"] },
  { key: "fava bean", fr: "fève", months: [5, 6, 7], aliases: ["broad bean"] },
  { key: "green bean", fr: "haricot vert", months: [6, 7, 8, 9, 10], aliases: ["haricot vert", "french bean", "string bean", "runner bean"] },
  { key: "lettuce", fr: "salade", months: [4, 5, 6, 7, 8, 9, 10, 11], aliases: ["iceberg lettuce", "romaine", "romaine lettuce", "butter lettuce", "little gem", "mesclun", "salad leaf", "mixed salad green"] },
  { key: "lamb's lettuce", fr: "mâche", months: AUTUMN_WINTER, aliases: ["corn salad", "mache", "lambs lettuce"] },
  { key: "corn", fr: "maïs", months: [7, 8, 9], aliases: ["sweet corn", "corn on the cob", "corn cob", "corn kernel"] },
  { key: "turnip", fr: "navet", months: [1, 2, 3, 4, 5, 10, 11, 12], aliases: ["baby turnip", "kabu"] },
  { key: "daikon", fr: "radis noir / daikon", months: AUTUMN_WINTER, aliases: ["daikon radish", "white radish", "mooli", "black radish", "radis noir"] },
  { key: "radish", fr: "radis", months: [3, 4, 5, 6, 7], aliases: ["red radish", "radis"] },
  { key: "parsnip", fr: "panais", months: AUTUMN_WINTER },
  { key: "leek", fr: "poireau", months: [1, 2, 3, 4, 9, 10, 11, 12], aliases: ["tokyo negi", "negi", "japanese leek", "long green onion", "welsh onion"] },
  { key: "pea", fr: "petit pois", months: [5, 6, 7], aliases: ["green pea", "garden pea", "petit pois"] },
  { key: "snow pea", fr: "pois gourmand", months: [5, 6, 7], aliases: ["mangetout", "sugar snap pea", "snap pea", "pois gourmand"] },
  { key: "bell pepper", fr: "poivron", months: [7, 8, 9, 10], aliases: ["red bell pepper", "green bell pepper", "yellow bell pepper", "capsicum", "green pepper", "red pepper", "shishito pepper", "padron pepper"] },
  { key: "tomato", fr: "tomate", months: [6, 7, 8, 9, 10], aliases: ["cherry tomato", "plum tomato", "roma tomato", "vine tomato", "beefsteak tomato", "grape tomato"] },
  { key: "sweet potato", fr: "patate douce", months: [1, 9, 10, 11, 12], aliases: ["japanese sweet potato", "satsumaimo", "patate douce"] },
  { key: "salsify", fr: "salsifis", months: [1, 2, 3, 11, 12] },
  { key: "jerusalem artichoke", fr: "topinambour", months: [1, 2, 3, 10, 11, 12], aliases: ["sunchoke"] },
  { key: "sorrel", fr: "oseille", months: [4, 5, 6, 7, 8, 9] },
  { key: "dandelion", fr: "pissenlit", months: [2, 3, 4] },
  { key: "basil", fr: "basilic", months: [6, 7, 8, 9], aliases: ["fresh basil", "thai basil"] },

  // ── Wild mushrooms (cultivated ones are year-round, below) ─────
  { key: "porcini", fr: "cèpe", months: [9, 10, 11], aliases: ["porcini mushroom", "cep", "cepe"] },
  { key: "chanterelle", fr: "girolle", months: [6, 7, 8, 9, 10], aliases: ["girolle"] },
  { key: "hedgehog mushroom", fr: "pied de mouton", months: [9, 10, 11, 12] },
  { key: "black trumpet", fr: "trompette de la mort", months: [9, 10, 11, 12], aliases: ["black trumpet mushroom", "horn of plenty"] },
  { key: "morel", fr: "morille", months: [3, 4, 5], aliases: ["morel mushroom"] },

  // ── Fruit ─────────────────────────────────────────────────────
  { key: "apple", fr: "pomme", months: [1, 2, 3, 4, 8, 9, 10, 11, 12], aliases: ["granny smith apple", "fuji apple"] },
  { key: "pear", fr: "poire", months: [1, 2, 3, 8, 9, 10, 11, 12], aliases: ["asian pear", "nashi pear"] },
  { key: "apricot", fr: "abricot", months: [6, 7, 8] },
  { key: "cherry", fr: "cerise", months: [5, 6, 7] },
  { key: "strawberry", fr: "fraise", months: [4, 5, 6, 7], aliases: ["wild strawberry", "fraise des bois"] },
  { key: "raspberry", fr: "framboise", months: [6, 7, 8, 9] },
  { key: "blackberry", fr: "mûre", months: [7, 8, 9] },
  { key: "blueberry", fr: "myrtille", months: [7, 8, 9] },
  { key: "blackcurrant", fr: "cassis", months: [6, 7, 8] },
  { key: "redcurrant", fr: "groseille", months: [6, 7, 8] },
  { key: "melon", fr: "melon", months: [6, 7, 8, 9], aliases: ["cantaloupe"] },
  { key: "watermelon", fr: "pastèque", months: [7, 8, 9] },
  { key: "peach", fr: "pêche", months: [6, 7, 8, 9], aliases: ["white peach", "yellow peach", "vine peach", "peche de vigne"] },
  { key: "nectarine", fr: "nectarine", months: [6, 7, 8, 9], aliases: ["brugnon"] },
  { key: "plum", fr: "prune", months: [7, 8, 9], aliases: ["mirabelle", "mirabelle plum", "greengage", "reine-claude", "quetsche", "quetsche plum"] },
  { key: "fig", fr: "figue", months: [7, 8, 9, 10] },
  // fr is not plain "raisin": ingredient names are English, where raisin = dried grape.
  { key: "grape", fr: "raisin de table", months: [8, 9, 10], aliases: ["table grape", "muscat grape"] },
  { key: "kiwi", fr: "kiwi", months: [1, 2, 3, 4, 11, 12], aliases: ["kiwifruit"] },
  { key: "quince", fr: "coing", months: [9, 10, 11] },
  { key: "persimmon", fr: "kaki", months: [10, 11, 12], aliases: ["kaki", "sharon fruit"] },
  { key: "chestnut", fr: "châtaigne", months: [9, 10, 11, 12], aliases: ["chataigne", "marron"] },
  { key: "rhubarb", fr: "rhubarbe", months: [4, 5, 6] },
  { key: "clementine", fr: "clémentine", months: [1, 2, 11, 12] },
  { key: "mandarin", fr: "mandarine", months: [1, 2, 11, 12], aliases: ["mandarin orange", "tangerine", "satsuma"] },
  { key: "orange", fr: "orange", months: [1, 2, 3, 4, 12] },
  { key: "blood orange", fr: "orange sanguine", months: [1, 2, 3] },
  { key: "grapefruit", fr: "pamplemousse", months: [1, 2, 3, 4, 11, 12], aliases: ["pomelo"] },

  // ── Year-round / neutral ───────────────────────────────────────
  // Listed explicitly so the matcher doesn't strip a word and land on
  // something seasonal ("water chestnut" → "chestnut"), and so the link
  // report can tell "deliberately neutral" from "not covered yet".
  { key: "onion", fr: "oignon", yearRound: true, aliases: ["yellow onion", "white onion", "red onion", "brown onion", "sweet onion", "oignon"] },
  { key: "green onion", fr: "oignon vert", yearRound: true, aliases: ["spring onion", "scallion", "cebette"] },
  { key: "shallot", fr: "échalote", yearRound: true },
  { key: "garlic", fr: "ail", yearRound: true, aliases: ["garlic clove", "ail"] },
  { key: "ginger", fr: "gingembre", yearRound: true, aliases: ["fresh ginger", "ginger root"] },
  { key: "potato", fr: "pomme de terre", yearRound: true, aliases: ["yukon gold potato", "russet potato", "new potato", "pomme de terre"] },
  { key: "carrot", fr: "carotte", yearRound: true },
  {
    key: "cultivated mushroom",
    yearRound: true,
    aliases: ["mushroom", "button mushroom", "cremini mushroom", "champignon", "shiitake", "shiitake mushroom", "shimeji", "shimeji mushroom", "enoki", "enoki mushroom", "king oyster mushroom", "oyster mushroom", "maitake", "maitake mushroom", "eryngii"],
  },
  { key: "lemon", fr: "citron", yearRound: true, aliases: ["citron"] },
  { key: "lime", fr: "citron vert", yearRound: true },
  { key: "avocado", fr: "avocat", yearRound: true },
  { key: "banana", fr: "banane", yearRound: true },
  { key: "bean sprout", yearRound: true, aliases: ["mung bean sprout", "soybean sprout"] },
  { key: "water chestnut", yearRound: true },
  { key: "komatsuna", yearRound: true },
  { key: "bok choy", yearRound: true, aliases: ["pak choi", "baby bok choy"] },
  { key: "fresh herb", yearRound: true, aliases: ["cilantro", "coriander", "parsley", "mitsuba", "shiso", "shiso leaf", "chive", "garlic chive", "mint", "dill"] },
  { key: "chili", yearRound: true, aliases: ["chili pepper", "chilli", "red chili", "green chili", "bird's eye chili", "thai chili"] },
];

export function isSeasonal(entry: CalendarEntry): entry is SeasonalEntry {
  return !("yearRound" in entry);
}
