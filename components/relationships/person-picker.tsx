"use client";

import { useState } from "react";
import { FormField, SelectField } from "@/components/ui/form-field";

/** Eine vorhandene Person wählen oder eine neue anlegen. Gegenstück am Server: `saveToPerson`. */
export function PersonPicker({ people, label = "Person" }: { people: Array<{ id: string; name: string }>; label?: string }) {
  const [contactId, setContactId] = useState("");
  return (
    <>
      {people.length > 0 ? (
        <SelectField label={label} name="contactId" value={contactId} onChange={(event) => setContactId(event.target.value)}>
          <option value="">Neue Person</option>
          {people.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </SelectField>
      ) : null}
      {contactId === "" ? <FormField label="Name" name="name" placeholder="z. B. Oma Inge" minLength={2} maxLength={80} required /> : null}
    </>
  );
}
