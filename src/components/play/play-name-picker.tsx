"use client";

import { useMemo, useState } from "react";

export function PlayNamePicker({
  label,
  options,
  value,
  onChange,
  multiple = false,
  maxSelected = 1,
}: {
  label: string;
  options: string[];
  value: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  maxSelected?: number;
}) {
  const [query, setQuery] = useState("");
  const selected = value;

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("en");
    const pool = q
      ? options.filter((name) => name.toLocaleLowerCase("en").includes(q))
      : options;
    return pool.slice(0, 12);
  }, [options, query]);

  function toggle(name: string) {
    if (!multiple) {
      onChange([name]);
      setQuery("");
      return;
    }
    if (selected.includes(name)) {
      onChange(selected.filter((entry) => entry !== name));
      return;
    }
    if (selected.length >= maxSelected) {
      return;
    }
    onChange([...selected, name]);
  }

  function addCustom() {
    const name = query.trim();
    if (!name) {
      return;
    }
    if (!multiple) {
      onChange([name]);
      setQuery("");
      return;
    }
    if (selected.includes(name) || selected.length >= maxSelected) {
      return;
    }
    onChange([...selected, name]);
    setQuery("");
  }

  return (
    <fieldset className="space-y-2">
      <legend className="field-label">{label}</legend>
      {selected.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {selected.map((name) => (
            <li key={name}>
              <button
                type="button"
                className="nav-pill nav-pill-active min-h-11"
                onClick={() =>
                  onChange(selected.filter((entry) => entry !== name))
                }
              >
                {name}
                <span className="sr-only">Remover</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Ainda nada escolhido.</p>
      )}
      <input
        className="input-field w-full"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Pesquisar ou escrever o nome"
        aria-label={label}
      />
      <ul className="max-h-40 overflow-auto rounded-xl border border-border bg-surface">
        {filtered.map((name) => {
          const active = selected.includes(name);
          return (
            <li key={name}>
              <button
                type="button"
                className={`flex min-h-11 w-full items-center px-3 text-left text-sm ${
                  active ? "bg-brand-aquamarine/40 font-semibold" : "hover:bg-nav-hover"
                }`}
                onClick={() => toggle(name)}
              >
                {name}
              </button>
            </li>
          );
        })}
        {query.trim() &&
        !options.some(
          (name) =>
            name.toLocaleLowerCase("en") === query.trim().toLocaleLowerCase("en"),
        ) ? (
          <li>
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm hover:bg-nav-hover"
              onClick={addCustom}
            >
              Usar «{query.trim()}»
            </button>
          </li>
        ) : null}
      </ul>
    </fieldset>
  );
}
