/**
 * Colour themes. The colours live in styles.css; to add a theme, add it here and
 * give it a [data-theme="id"] block there.
 */
export const THEMES = [
  // "light" and "dark" are the names already saved on users' devices.
  // `pdf` is the heading colour in PDFs; null prints plain black on white.
  {
    id: "light",
    label: "Green",
    dark: false,
    swatch: ["#ffffff", "#0f7c74"],
    bar: "#0f7c74",
    pdf: [15, 124, 116],
  },
  {
    id: "dark",
    label: "Dark green",
    dark: true,
    swatch: ["#10242a", "#4cc3b0"],
    bar: "#10242a",
    pdf: [15, 94, 87],
  },
  {
    id: "mono",
    label: "Black & white",
    dark: true,
    swatch: ["#000000", "#ffffff"],
    bar: "#000000",
    pdf: null,
  },
  {
    id: "purple",
    label: "Purple & white",
    dark: true,
    swatch: ["#1b0739", "#8755e6"],
    bar: "#1b0739",
    pdf: [109, 40, 217],
  },
  {
    id: "blue",
    label: "Blue & white",
    dark: true,
    swatch: ["#02123a", "#3773e8"],
    bar: "#02123a",
    pdf: [29, 78, 216],
  },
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
var theme=${JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, [t.bar, t.dark]])))}[t];
if(!theme)return;
var r=document.documentElement;
r.dataset.theme=t;
r.classList.toggle("dark",theme[1]);
r.style.colorScheme=theme[1]?"dark":"light";
var m=document.createElement("meta");
m.name="theme-color";
m.content=theme[0];
document.head.appendChild(m);
}catch(e){}})()`;

export function applyTheme(theme: ThemeId) {
  const { dark, bar } = THEMES.find((t) => t.id === theme)!;
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.dataset["theme"] = theme;
  root.style.colorScheme = dark ? "dark" : "light";

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.head.appendChild(document.createElement("meta"));
    meta.name = "theme-color";
  }
  meta.content = bar;
}
