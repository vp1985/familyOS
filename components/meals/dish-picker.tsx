"use client";

import { useRef } from "react";
import { FormField, SelectField } from "@/components/ui/form-field";
import { isQuick, MAX_SERVINGS, parseServings, scaleIngredients } from "@/lib/dish-input";
import { ratingSummary } from "@/lib/dish-ratings";

type Dish = { id: string; name: string; ingredients: string | null; note: string | null; servings: number; minutes: number | null; ratings: { rating: number }[] };

const normalize = (text: string | null) => (text ?? "").replace(/\r\n?/g, "\n");

/** Füllt Gericht, Notiz und Zutaten im selben Formular und rechnet die Zutaten auf die Portionen um. Danach lässt sich alles noch ändern. */
export function DishPicker({ dishes, servings, ingredients }: { dishes: Dish[]; servings: number; ingredients: string | null }) {
  // Umgerechnet wird immer vom Ausgangstext, sonst sammeln sich Rundungen an. Von Hand geänderte Zutaten bleiben stehen.
  const base = useRef({ text: normalize(ingredients), servings });
  const filled = useRef(normalize(ingredients));
  const groups = [{ label: "⚡ Schnell", dishes: dishes.filter(isQuick) }, { label: "Weitere", dishes: dishes.filter((dish) => !isQuick(dish)) }];

  function setField(form: HTMLFormElement, name: string, value: string) {
    const field = form.elements.namedItem(name);
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
  }
  function read(form: HTMLFormElement, name: string) {
    const field = form.elements.namedItem(name);
    return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.value : "";
  }

  return (
    <div className="grid grid-cols-[1fr_6.5rem] items-start gap-3">
      <SelectField
        label="Aus euren Rezepten"
        defaultValue=""
        disabled={dishes.length === 0}
        hint={dishes.length === 0 ? "Noch keine Rezepte gespeichert." : "Füllt Gericht, Notiz und Zutaten aus."}
        onChange={(event) => {
          const dish = dishes.find(({ id }) => id === event.target.value);
          const form = event.target.form;
          if (!dish || !form) return;
          base.current = { text: normalize(dish.ingredients), servings: dish.servings };
          filled.current = scaleIngredients(base.current.text, dish.servings, parseServings(read(form, "servings")) ?? dish.servings);
          setField(form, "dishName", dish.name);
          setField(form, "note", dish.note ?? "");
          setField(form, "ingredients", filled.current);
        }}
      >
        <option value="">Auswählen …</option>
        {groups.map((group) => group.dishes.length > 0 ? (
          <optgroup key={group.label} label={group.label}>
            {group.dishes.map((dish) => <option key={dish.id} value={dish.id}>{[dish.name, ratingSummary(dish.ratings)].filter(Boolean).join("  ")}</option>)}
          </optgroup>
        ) : null)}
      </SelectField>
      <FormField
        label="Portionen"
        name="servings"
        type="number"
        min={1}
        max={MAX_SERVINGS}
        defaultValue={servings}
        required
        onChange={(event) => {
          const next = parseServings(event.target.value);
          const form = event.target.form;
          if (!next || !form || read(form, "ingredients") !== filled.current) return;
          filled.current = scaleIngredients(base.current.text, base.current.servings, next);
          setField(form, "ingredients", filled.current);
        }}
      />
    </div>
  );
}
