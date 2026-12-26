import * as React from "react";
import { DateField } from "./date-field";
import { NumberField } from "./number-field";
import { TextInput } from "./text-input";

/** One input for every form. Dates and amounts get our own field, never the browser's. */
function Input(props: React.ComponentProps<"input">) {
  if (props.type === "date") return <DateField {...props} />;
  if (props.type === "number") return <NumberField {...props} />;
  return <TextInput {...props} />;
}

export { Input };
