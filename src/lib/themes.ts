/**
 * Colour themes. The colours live in styles.css; to add a theme, add it here and
 * give it a [data-theme="id"] block there.
 */
export const THEMES = [
  // "light" and "dark" are the names already saved on users' devices.
  { id: "light", label: "Green", swatch: ["#ffffff", "#0f7c74"], bar: "#0f7c74" },
  { id: "dark", label: "Dark green", swatch: ["#10242a", "#4cc3b0"], bar: "#10242a" },
  { id: "mono", label: "Black & white", swatch: ["#ffffff", "#111111"], bar: "#111111" },
  { id: "purple", label: "Purple & white", swatch: ["#ffffff", "#7c3aed"], bar: "#7c3aed" },
  { id: "blue", label: "Blue & white", swatch: ["#ffffff", "#2563eb"], bar: "#2563eb" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const toThemeId = (value: string | null): ThemeId =>
  THEMES.find((t) => t.id === value)?.id ?? "light";

export function applyTheme(theme: ThemeId) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset["theme"] = theme;
  root.style.colorScheme = theme === "dark" ? "dark" : "light";

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.head.appendChild(document.createElement("meta"));
    meta.name = "theme-color";
  }
  meta.content = THEMES.find((t) => t.id === theme)!.bar;
}
