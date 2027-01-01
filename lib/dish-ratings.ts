export const dishRatings = [
  { value: 3, icon: "😋", label: "Lecker" },
  { value: 2, icon: "🙂", label: "Geht so" },
  { value: 1, icon: "👎", label: "Mag ich nicht" },
] as const;

type Rated = { rating: number }[];

const count = (ratings: Rated, value: number) => ratings.filter(({ rating }) => rating === value).length;

/** 0 nimmt die Bewertung zurück, alles Unbekannte ist ungültig. */
export function parseRating(value: unknown): number | null {
  return ["0", "1", "2", "3"].includes(String(value)) ? Number(value) : null;
}

/** „😋 2 · 👎 1“, leer ohne Bewertung. */
export const ratingSummary = (ratings: Rated) => dishRatings.map(({ value, icon }) => ({ icon, total: count(ratings, value) })).filter(({ total }) => total > 0).map(({ icon, total }) => `${icon} ${total}`).join(" · ");

/** Mehr Leute mögen es, als es nicht mögen. */
export const isPopular = (ratings: Rated) => count(ratings, 3) > count(ratings, 1);
