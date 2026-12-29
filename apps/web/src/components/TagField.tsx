import type { KeyboardEvent } from "react";
import { mergeTags } from "../lib/tags";
import { Icon } from "./ui/Icon";

interface TagFieldProps {
  tags: string[];
  /** Tags already used in this workspace, offered as one-tap suggestions. */
  known: string[];
  onChange: (tags: string[]) => void;
  /** Typed but not added yet. The form owns it, so saving can include it. */
  text: string;
  onTextChange: (text: string) => void;
}

export function TagField({ tags, known, onChange, text, onTextChange }: TagFieldProps) {
  const typed = text.trim().toLowerCase();
  const suggestions = known.filter((tag) => !tags.includes(tag) && tag.includes(typed)).slice(0, 6);

  function add(raw: string) {
    onChange(mergeTags(tags, raw));
    onTextChange("");
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && typed && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      add(text);
    } else if (event.key === "Backspace" && !text && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor="secret-tags" className="label">Tags</label>
      <div className="field flex flex-wrap items-center gap-1.5 !px-2.5 !py-2">
        {tags.map((tag) => (
          <span key={tag} className="flex h-7 items-center gap-1 rounded-full bg-white/[0.12] pl-3 pr-1 text-[13px]">
            {tag}
            <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/15">
              <Icon name="close" className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id="secret-tags"
          value={text}
          maxLength={40}
          autoComplete="off"
          placeholder={tags.length === 0 ? "Type a tag, then Enter" : ""}
          onKeyDown={onKeyDown}
          onBlur={() => typed && add(text)}
          onChange={(event) => (event.target.value.includes(",") ? add(event.target.value) : onTextChange(event.target.value))}
          className="h-7 min-w-32 flex-1 bg-transparent px-1.5 outline-none placeholder:text-faint"
        />
      </div>
      {suggestions.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggestions.map((tag) => (
            <button key={tag} type="button" aria-label={`Add tag ${tag}`} onMouseDown={(event) => event.preventDefault()} onClick={() => add(tag)} className="chip !h-7 !px-2.5 !text-xs">
              {tag}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
