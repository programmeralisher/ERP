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

/** The theme last used on this device, so the app can open in it straight away. */
export const LAST_THEME_KEY = "erp-theme:last";

/**
 * Runs in <head> before the first paint. Without it the app opens in the default
 * green and switches once the shop has loaded.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{
var t=localStorage.getItem(${JSON.stringify(LAST_THEME_KEY)});
var bar=${JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, t.bar])))}[t];
if(!bar)return;
var r=document.documentElement;
r.dataset.theme=t;
r.classList.toggle("dark",t==="dark");
r.style.colorScheme=t==="dark"?"dark":"light";
var m=document.createElement("meta");
m.name="theme-color";
m.content=bar;
document.head.appendChild(m);
}catch(e){}})()`;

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
