export type CrtTheme = "GREEN" | "YELLOW" | "PURPLE" | "BLUE" | "RED";

export interface ThemePalette {
  id: CrtTheme;
  label: string;
  swatch: string;
  primary: string;
  primaryRgb: string;
  bg: string;
  surface: string;
  surfaceRaised: string;
}

export const CRT_THEMES: Record<CrtTheme, ThemePalette> = {
  GREEN: {
    id: "GREEN",
    label: "PHOSPHOR GREEN",
    swatch: "#33ff66",
    primary: "#33ff66",
    primaryRgb: "51, 255, 102",
    bg: "#0a0c0a",
    surface: "#0e130e",
    surfaceRaised: "#131b13",
  },
  YELLOW: {
    id: "YELLOW",
    label: "AMBER GOLD",
    swatch: "#ffd033",
    primary: "#ffd033",
    primaryRgb: "255, 208, 51",
    bg: "#0c0b08",
    surface: "#14120b",
    surfaceRaised: "#1c190f",
  },
  PURPLE: {
    id: "PURPLE",
    label: "VIOLET / PINK",
    swatch: "#e879f9",
    primary: "#e879f9",
    primaryRgb: "232, 121, 249",
    bg: "#0c080e",
    surface: "#140d17",
    surfaceRaised: "#1d1321",
  },
  BLUE: {
    id: "BLUE",
    label: "ICE CYAN",
    swatch: "#38bdf8",
    primary: "#38bdf8",
    primaryRgb: "56, 189, 248",
    bg: "#080b0e",
    surface: "#0c1218",
    surfaceRaised: "#111a22",
  },
  RED: {
    id: "RED",
    label: "CRIMSON",
    swatch: "#ff4d4d",
    primary: "#ff4d4d",
    primaryRgb: "255, 77, 77",
    bg: "#0e0808",
    surface: "#160c0c",
    surfaceRaised: "#1f1111",
  },
};

export const CRT_THEME_LIST: ThemePalette[] = [
  CRT_THEMES.GREEN,
  CRT_THEMES.YELLOW,
  CRT_THEMES.PURPLE,
  CRT_THEMES.BLUE,
  CRT_THEMES.RED,
];

export function normalizeTheme(value?: string | null): CrtTheme {
  if (
    value === "GREEN" ||
    value === "YELLOW" ||
    value === "PURPLE" ||
    value === "BLUE" ||
    value === "RED"
  ) {
    return value;
  }
  return "GREEN";
}

export function applyDocumentTheme(theme: CrtTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-crt-theme", theme);
}
