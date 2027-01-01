"use client";

import { SelectField } from "@/components/ui/form-field";

type Dish = { id: string; name: string; ingredients: string | null; note: string | null; isQuick: boolean };

/** Füllt Gericht, Notiz und Zutaten im selben Formular. Danach lässt sich alles noch ändern. */
export function DishPicker({ dishes }: { dishes: Dish[] }) {
  const groups = [{ label: "⚡ Schnell", dishes: dishes.filter((dish) => dish.isQuick) }, { label: "Weitere", dishes: dishes.filter((dish) => !dish.isQuick) }];
  return (
    <SelectField
      label="Lieblingsgericht"
      defaultValue=""
      hint="Füllt Gericht, Notiz und Zutaten aus."
      onChange={(event) => {
        const dish = dishes.find(({ id }) => id === event.target.value);
        const form = event.target.form;
        if (!dish || !form) return;
        for (const [name, value] of Object.entries({ dishName: dish.name, note: dish.note, ingredients: dish.ingredients })) {
          const field = form.elements.namedItem(name);
          if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value ?? "";
        }
      }}
    >
      <option value="">Auswählen …</option>
      {groups.map((group) => group.dishes.length > 0 ? (
        <optgroup key={group.label} label={group.label}>
          {group.dishes.map((dish) => <option key={dish.id} value={dish.id}>{dish.name}</option>)}
        </optgroup>
      ) : null)}
    </SelectField>
  );
}
