"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A text box with suggestions, styled like Select. People can pick a
 * suggestion or type their own text. Whatever is in the box is the value, so
 * there is only ever one answer.
 */
export function Combobox({
  label,
  value,
  placeholder,
  options,
  onChange,
  maxLength,
  disabled,
}: {
  /** Read by screen readers; not shown. */
  label: string;
  value: string;
  placeholder?: string;
  options: string[];
  onChange: (value: string) => void;
  maxLength?: number;
  disabled?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // True while the list is narrowed to what's typed. Clicking the box shows
  // every suggestion, even when it already holds one.
  const [filtering, setFiltering] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const query = value.trim().toLowerCase();
  const shown = filtering && query ? options.filter((o) => o.toLowerCase().includes(query)) : options;
  const listVisible = open && shown.length > 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (!listVisible || active < 0) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [listVisible, active]);

  function showAll() {
    setFiltering(false);
    setActive(options.findIndex((o) => o.toLowerCase() === query));
    setOpen(true);
  }

  function choose(text: string) {
    onChange(text);
    setOpen(false);
    inputRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const last = shown.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) showAll();
        else setActive((i) => Math.min(last, i + 1));
        return;
      case "ArrowUp":
        e.preventDefault();
        if (open) setActive((i) => Math.max(0, i - 1));
        return;
      case "Enter":
        if (open) {
          e.preventDefault();
          if (listVisible && active >= 0 && shown[active]) choose(shown[active]);
          else setOpen(false);
        }
        return;
      case "Escape":
        if (open) {
          e.preventDefault();
          setOpen(false);
        }
        return;
      case "Tab":
        setOpen(false);
        return;
    }
  }

  /** Bolds the part of a suggestion that matches what was typed. */
  function highlight(text: string) {
    const at = filtering && query ? text.toLowerCase().indexOf(query) : -1;
    if (at < 0) return text;
    return (
      <>
        {text.slice(0, at)}
        <span className="font-semibold text-ink">{text.slice(at, at + query.length)}</span>
        {text.slice(at + query.length)}
      </>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <div
        className={`field flex cursor-text items-center gap-2 transition-colors hover:border-ink-faint focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)] ${
          listVisible ? "border-accent" : ""
        } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
        onClick={() => {
          if (disabled) return;
          inputRef.current?.focus();
          if (!open) showAll();
        }}
      >
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={listVisible}
          aria-controls={`${id}-list`}
          aria-activedescendant={listVisible && active >= 0 ? `${id}-${active}` : undefined}
          className="min-w-0 flex-1 bg-transparent placeholder:text-ink-faint disabled:cursor-not-allowed"
          placeholder={placeholder}
          value={value}
          maxLength={maxLength}
          autoComplete="off"
          spellCheck={false}
          // The box around the input shows focus, so the page-wide focus outline is turned off here.
          style={{ outline: "none" }}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.value);
            setFiltering(true);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        {/* One icon at a time: a clear button once there's text, otherwise the dropdown arrow. */}
        {value && !disabled ? (
          <button
            type="button"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
              setFiltering(false);
              setActive(-1);
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="-my-1 -mr-1 grid size-6 shrink-0 place-items-center rounded-full text-ink-faint transition-colors hover:bg-raised hover:text-ink"
          >
            <svg viewBox="0 0 20 20" aria-hidden className="size-3.5">
              <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        ) : (
          <svg
            viewBox="0 0 20 20"
            aria-hidden
            className={`size-4 shrink-0 text-ink-faint transition-transform ${listVisible ? "rotate-180" : ""}`}
          >
            <path
              d="M5 7.5l5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>

      {listVisible && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="menu-in absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-lg"
        >
          {shown.map((text, i) => {
            const isSelected = text.toLowerCase() === query;
            return (
              <li
                key={text}
                id={`${id}-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(text)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[0.9375rem] ${
                  i === active ? "bg-raised" : ""
                } ${isSelected ? "font-semibold text-accent-ink" : filtering && query ? "text-ink-soft" : "text-ink"}`}
              >
                <span className="min-w-0 flex-1 truncate">{highlight(text)}</span>
                {isSelected && (
                  <svg viewBox="0 0 20 20" aria-hidden className="size-4 shrink-0 text-accent">
                    <path
                      d="M4 10.5l4 4 8-9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
