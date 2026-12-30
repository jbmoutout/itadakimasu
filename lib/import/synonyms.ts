import { normalizeName } from "../seasons/match";

/**
 * One shop item, one name. Recipe sites disagree (spring onion / green onion,
 * toban djan / doubanjiang), and every extra name is an extra line on the
 * shopping list and a missed match in the planner.
 */
const SAME_PRODUCT: Record<string, string[]> = {
  // British, American and Japanese names
  "green onion": ["spring onion", "scallion", "cebette", "ciboule"],
  "bell pepper": ["capsicum"],
  shrimp: ["prawn"],
  chili: ["chili pepper"],
  "chili flake": ["red pepper flake", "crushed red pepper", "crushed red pepper flake"],
  "chili oil": ["la yu", "layu", "rayu"],
  "corn starch": ["cornstarch", "cornflour", "corn flour", "fécule de maïs", "maïzena"],
  "ground meat": ["mince", "minced meat"],
  "tokyo negi": ["negi", "shiraga negi", "long green onion"],
  daikon: ["daikon radish"],
  doubanjiang: ["toban djan", "tobanjan", "doubanjan"],
  "shichimi togarashi": ["shichimi"],
  katsuobushi: ["bonito flake", "dried bonito flake"],
  aburaage: ["abura age", "deep fried tofu", "deep fried tofu pouch", "rectangular aburaage"],
  dashi: ["dashi stock", "dashi broth", "bonito broth"],
  "dashi powder": ["dashi soup mix", "dashi granule"],
  "imitation crab": ["imitation crabmeat", "imitation crab meat", "imitation crab stick", "kanikama"],
  "bok choy": ["shanghai bok choy", "pak choi"],
  "shiso leaf": ["shiso"],
  edamame: ["edamame bean"],
  corn: ["corn kernel"],
  // Same thing, longer or shorter wording
  rice: ["white rice", "riz"],
  "sesame seed": ["white sesame seed"],
  nori: ["nori seaweed"],
  panko: ["panko breadcrumb", "panko bread crumb"],
  breadcrumb: ["bread crumb"],
  "udon noodle": ["udon", "dried udon noodle"],
  "soba noodle": ["soba", "dried soba", "dried soba noodle", "buckwheat noodle"],
  "ramen noodle": ["ramen"],
  "harusame noodle": ["harusame"],
  "dried wakame": ["dried wakame seaweed"],
  "dried hijiki": ["dried hijiki seaweed"],
  bacon: ["applewood smoked bacon"],
  parsley: ["italian parsley", "flat leaf parsley"],
  lemon: ["lemon wedge"],
  kombu: ["used kombu"],
  egg: ["fried egg", "soft egg", "boiled egg", "soft boiled egg", "hard boiled egg", "poached egg", "ramen egg", "jaune d'oeuf", "d'oeuf", "oeuf"],
  // French; produce comes from the season calendar's French names
  salt: ["sel"],
  pepper: ["poivre"],
  water: ["eau"],
  sugar: ["sucre"],
  flour: ["farine"],
  oil: ["huile"],
  "olive oil": ["huile d'olive"],
  "sesame oil": ["huile de sésame"],
  "soy sauce": ["sauce soja"],
  "rice vinegar": ["vinaigre de riz"],
  butter: ["beurre"],
  milk: ["whole milk", "lait"],
  clove: ["whole clove"],
  honey: ["miel"],
  mushroom: ["champignon"],
  "green bean": ["haricot vert"],
  chicken: ["poulet"],
  beef: ["boeuf"],
  pork: ["porc"],
  "pork belly": ["poitrine de porc"],
  "ground pork": ["porc haché", "viande de porc hachée"],
  "ground beef": ["boeuf haché", "viande de boeuf hachée"],
  "potato starch": ["fécule de pomme de terre"],
};

const CANONICAL = new Map<string, string>(
  Object.entries(SAME_PRODUCT).flatMap(([name, others]) => others.map((o): [string, string] => [normalizeName(o), name])),
);

const GROUND_MEAT = /^(?:minced (beef|pork|chicken|turkey|lamb|veal)|(beef|pork|chicken|turkey|lamb|veal) mince)$/;

/** The app's name for a product, or undefined when this name has no synonym. */
export function canonicalName(name: string): string | undefined {
  const meat = name.match(GROUND_MEAT);
  return meat ? `ground ${meat[1] ?? meat[2]}` : CANONICAL.get(name);
}
