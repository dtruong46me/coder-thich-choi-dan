"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onValue: (value: string) => void; multiline?: boolean };

/**
 * Text field inside an editor block. It keeps its own copy of the text: block attributes
 * come back a moment later, and a late controlled value would break the caret and
 * Vietnamese or Japanese input methods.
 */
export function Field({ value, onValue, multiline, ...rest }: Props) {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  useEffect(() => {
    // A parent may store the text trimmed; that is still what was typed here.
    if (value === sent.current || value === sent.current.trim()) return;
    sent.current = value;
    setText(value);
  }, [value]);
  const props = {
    ...rest,
    value: text,
    onChange: (e: { target: { value: string } }) => {
      setText(e.target.value);
      sent.current = e.target.value;
      onValue(e.target.value);
    },
  };
  return multiline ? <textarea rows={1} spellCheck={false} {...(props as object)} /> : <input {...props} />;
}
