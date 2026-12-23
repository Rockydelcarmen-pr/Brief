import { THEMES, useTheme } from "../theme";

const LABEL = { light: "Light", dark: "Dark", system: "Match Windows" } as const;

export default function ThemePicker() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="theme-pick">
      <div className="seg" role="group" aria-label="Appearance">
        {THEMES.map((t) => (
          <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>
            {LABEL[t]}
          </button>
        ))}
      </div>
    </div>
  );
}
