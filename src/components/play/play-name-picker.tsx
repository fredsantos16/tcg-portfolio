"use client";

import { useId, useMemo, useRef, useState } from "react";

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
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const selected = value;
  const filled = selected.length >= maxSelected;
  const searching = query.trim().length > 0;
  const showSearch = !filled;
  const showList = showSearch && (focused || searching);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("en");
    if (!q) {
      return options;
    }
    return options.filter((name) => name.toLocaleLowerCase("en").includes(q));
  }, [options, query]);

  const canAddCustom =
    searching &&
    !options.some(
      (name) =>
        name.toLocaleLowerCase("en") === query.trim().toLocaleLowerCase("en"),
    );

  function closeList() {
    setQuery("");
    setFocused(false);
    inputRef.current?.blur();
  }

  function toggle(name: string) {
    if (!multiple) {
      onChange([name]);
      closeList();
      return;
    }
    if (selected.includes(name)) {
      onChange(selected.filter((entry) => entry !== name));
      closeList();
      return;
    }
    if (selected.length >= maxSelected) {
      return;
    }
    onChange([...selected, name]);
    closeList();
  }

  function addCustom() {
    const name = query.trim();
    if (!name) {
      return;
    }
    if (!multiple) {
      onChange([name]);
      closeList();
      return;
    }
    if (selected.includes(name) || selected.length >= maxSelected) {
      return;
    }
    onChange([...selected, name]);
    closeList();
  }

  return (
    <fieldset
      className="space-y-2"
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && event.currentTarget.contains(next)) {
          return;
        }
        setFocused(false);
      }}
    >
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
      ) : null}
      {showSearch ? (
        <>
          <input
            ref={inputRef}
            className="input-field w-full"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setFocused(true)}
            placeholder="Pesquisar ou escrever o nome"
            aria-label={label}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
          />
          {showList ? (
            <ul
              id={listId}
              role="listbox"
              className="max-h-64 overflow-auto rounded-xl border border-border bg-surface"
            >
              {filtered.map((name) => {
                const active = selected.includes(name);
                return (
                  <li key={name}>
                    <button
                      type="button"
                      className={`flex min-h-11 w-full items-center px-3 text-left text-sm ${
                        active
                          ? "bg-brand-aquamarine/40 font-semibold"
                          : "hover:bg-nav-hover"
                      }`}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => toggle(name)}
                    >
                      {name}
                    </button>
                  </li>
                );
              })}
              {filtered.length === 0 && !canAddCustom ? (
                <li className="px-3 py-3 text-sm text-muted">
                  Nenhum nome encontrado.
                </li>
              ) : null}
              {canAddCustom ? (
                <li>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center px-3 text-left text-sm hover:bg-nav-hover"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={addCustom}
                  >
                    Usar «{query.trim()}»
                  </button>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="text-sm text-muted">Toca no campo para pesquisar.</p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted">Toca no nome para o remover.</p>
      )}
    </fieldset>
  );
}
