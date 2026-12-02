"use client";

import { useCallback, useEffect, useState } from "react";

type Theme = "dark" | "light";

const COOKIE_NAME = "jk_theme";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function readCookie(): Theme {
  if (typeof document === "undefined") return "dark";

  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${COOKIE_NAME}=`));

  return match?.split("=")?.[1] === "light" ? "light" : "dark";
}

function writeCookie(theme: Theme) {
  document.cookie = `${COOKIE_NAME}=${theme}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`;
}

function applyTheme(theme: Theme) {
  const html = document.documentElement;

  if (theme === "light") {
    html.classList.add("light");
    html.classList.remove("dark");
  } else {
    html.classList.add("dark");
    html.classList.remove("light");
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>("dark");

  useEffect(() => {
    const saved = readCookie();
    setThemeState(saved);
    applyTheme(saved);
  }, []);

  const setTheme = useCallback((nextTheme: Theme) => {
    setThemeState(nextTheme);
    writeCookie(nextTheme);
    applyTheme(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  return { theme, setTheme, toggleTheme };
}
