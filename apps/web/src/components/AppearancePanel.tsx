import { useState, type ReactNode } from "react";
import { useAppearance } from "../theme/appearanceContext";
import { isHex } from "../theme/color";
import { customPalette, DEFAULT_APPEARANCE, THEMES, type Appearance, type IconColor, type IconStyle, type Palette } from "../theme/themes";
import { Icon, TypeMark } from "./ui/Icon";
import { Surface } from "./ui/Surface";

const MODES: Array<[Appearance["mode"], string]> = [["dark", "Dark"], ["light", "Light"], ["system", "Match device"]];
const ICON_STYLES: Array<[IconStyle, string]> = [["line", "Line"], ["fine", "Fine"], ["bold", "Bold"], ["duotone", "Duotone"]];
const ICON_COLORS: Array<[IconColor, string]> = [["type", "By type"], ["theme", "Theme colour"], ["plain", "Plain"], ["custom", "My colour"]];

/** Every choice applies straight away, so the page itself is the preview. */
export function AppearancePanel() {
  const { appearance, update } = useAppearance();
  const changed = JSON.stringify(appearance) !== JSON.stringify(DEFAULT_APPEARANCE);

  return (
    <Surface label="Appearance" className="p-5 md:p-6 lg:col-span-2">
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Appearance</h2>
        {changed ? (
          <button type="button" onClick={() => update(DEFAULT_APPEARANCE)} className="btn btn-sm text-mute hover:text-fg">Reset</button>
        ) : null}
      </div>

      <Group legend="Colour theme">
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 xl:grid-cols-9">
          {THEMES.map((theme) => (
            <Option key={theme.id} name="theme" checked={appearance.theme === theme.id} onSelect={() => update({ theme: theme.id })} className="flex-col !items-stretch !p-1.5">
              <Swatch palette={theme} />
              <span className="px-1.5 pb-1">{theme.name}</span>
            </Option>
          ))}
          <Option name="theme" checked={appearance.theme === "custom"} onSelect={() => update({ theme: "custom" })} className="flex-col !items-stretch !p-1.5">
            <Swatch palette={customPalette(appearance.customColor)} />
            <span className="px-1.5 pb-1">My colour</span>
          </Option>
        </div>
        {appearance.theme === "custom" ? (
          <ColorInput id="custom-theme" label="Theme colour" value={appearance.customColor} onChange={(customColor) => update({ customColor })} />
        ) : null}
      </Group>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Group legend="Mode">
          <div className="flex flex-wrap gap-2">
            {MODES.map(([mode, label]) => (
              <Option key={mode} name="mode" checked={appearance.mode === mode} onSelect={() => update({ mode })}>{label}</Option>
            ))}
          </div>
        </Group>
        <Group legend="Icon style">
          <div className="flex flex-wrap gap-2">
            {ICON_STYLES.map(([iconStyle, label]) => (
              <Option key={iconStyle} name="icon-style" checked={appearance.iconStyle === iconStyle} onSelect={() => update({ iconStyle })}>
                <span data-icons={iconStyle} className="flex text-accent-300"><Icon name="shield" className="h-5 w-5" /></span>
                {label}
              </Option>
            ))}
          </div>
        </Group>
      </div>
      <Group legend="Icon colours">
        <div className="flex flex-wrap gap-2">
          {ICON_COLORS.map(([iconColor, label]) => (
            <Option key={iconColor} name="icon-color" checked={appearance.iconColor === iconColor} onSelect={() => update({ iconColor })} className="!pl-2">
              <span data-icon-color={iconColor} className="flex gap-1">
                <TypeMark type="password" size="sm" />
                <TypeMark type="env" size="sm" />
              </span>
              {label}
            </Option>
          ))}
        </div>
        {appearance.iconColor === "custom" ? (
          <ColorInput id="custom-icons" label="Icon colour" value={appearance.customIconColor} onChange={(customIconColor) => update({ customIconColor })} />
        ) : null}
      </Group>
      <p className="mt-6 text-sm leading-6 text-faint">Saved in this browser. Colours are adjusted where needed so text stays easy to read.</p>
    </Surface>
  );
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="mt-5 min-w-0">
      <legend className="label">{legend}</legend>
      {children}
    </fieldset>
  );
}

/** A real radio button under the glass, so arrow keys and screen readers work. */
function Option({ name, checked, onSelect, className = "", children }: { name: string; checked: boolean; onSelect: () => void; className?: string; children: ReactNode }) {
  return (
    <label
      className={`relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-4 py-1.5 text-sm font-medium transition-[background-color,box-shadow,color] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-300 ${
        checked ? "bg-white/[0.12] text-fg shadow-[inset_0_0_0_2px_rgb(var(--accent-400))]" : "text-mute shadow-[inset_0_0_0_1px_rgb(var(--line)/0.12)] hover:bg-white/[0.07] hover:text-fg"
      } ${className}`}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="absolute inset-0 cursor-pointer opacity-0" />
      {children}
    </label>
  );
}

function Swatch({ palette }: { palette: Palette }) {
  return (
    <span
      aria-hidden="true"
      className="block h-16 rounded-xl shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] sm:h-20"
      style={{
        background: `radial-gradient(38% 60% at 72% 22%, ${palette.glow}, transparent), radial-gradient(75% 95% at 18% 100%, ${palette.shade}, transparent), radial-gradient(90% 110% at 85% 85%, ${palette.body ?? palette.accent}, transparent), #0d1112`,
      }}
    />
  );
}

function ColorInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  // Holds a half-typed code; the saved colour only changes once the code is complete.
  const [draft, setDraft] = useState(value);
  const pick = (next: string) => {
    setDraft(next);
    if (isHex(next)) onChange(next.toLowerCase());
  };

  return (
    <div className="mt-3 flex items-center gap-3">
      <input id={id} type="color" aria-label={`Pick ${label.toLowerCase()}`} value={value} onChange={(event) => pick(event.target.value)} className="color-well" />
      <input
        type="text"
        aria-label={`${label} as a hex code`}
        value={draft}
        maxLength={7}
        spellCheck={false}
        onBlur={() => setDraft(value)}
        onChange={(event) => pick(event.target.value)}
        className="field !w-32 !py-2.5 font-mono !text-sm"
      />
      <span className="text-sm text-mute">Pick any colour, or type its code.</span>
    </div>
  );
}
