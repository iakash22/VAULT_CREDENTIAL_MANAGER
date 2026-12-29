import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
}

export function Select({ label, value, onChange, options }: SelectProps) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [place, setPlace] = useState<CSSProperties>({});
  const selected = options.find((option) => option.value === value);

  useLayoutEffect(() => {
    if (!open) {
      return undefined;
    }
    const position = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      const below = window.innerHeight - rect.bottom - 16;
      const up = below < 200 && rect.top > below;
      setPlace({
        left: rect.left,
        width: rect.width,
        maxHeight: Math.min(288, up ? rect.top - 16 : below),
        ...(up ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
      });
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !listRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    listRef.current?.children[cursor]?.scrollIntoView({ block: "nearest" });
  }, [cursor, open]);

  function show() {
    setCursor(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  }

  function pick(index: number) {
    const option = options[index];
    if (option) {
      onChange(option.value);
    }
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    const moves: Record<string, () => void> = {
      ArrowDown: () => setCursor((current) => Math.min(options.length - 1, current + 1)),
      ArrowUp: () => setCursor((current) => Math.max(0, current - 1)),
      Home: () => setCursor(0),
      End: () => setCursor(options.length - 1),
      Enter: () => pick(cursor),
      " ": () => pick(cursor),
      Escape: () => setOpen(false),
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      move();
    }
  }

  return (
    <div>
      <span id={`${id}-label`} className="label">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-activedescendant={open ? `${id}-${cursor}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className="field flex items-center justify-between gap-3 text-left"
      >
        <span id={`${id}-value`} className="truncate">{selected?.label ?? "Choose"}</span>
        <Icon name="updown" className="h-4 w-4 text-faint" />
      </button>
      {open
        ? createPortal(
            <ul
              ref={listRef}
              id={`${id}-list`}
              role="listbox"
              aria-labelledby={`${id}-label`}
              style={place}
              className="glass glass-float pop scroll !fixed z-[60] rounded-2xl p-1.5"
            >
              {options.map((option, index) => (
                <li
                  key={option.value}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={option.value === value}
                  onMouseEnter={() => setCursor(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(index)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm ${index === cursor ? "bg-white/[0.12] text-fg" : "text-mute"}`}
                >
                  <span className="truncate">{option.label}</span>
                  {option.value === value ? <Icon name="check" className="h-4 w-4 text-accent-300" /> : null}
                </li>
              ))}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
