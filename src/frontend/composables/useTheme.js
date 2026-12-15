import { ref, onMounted, onUnmounted } from "vue";
import { STORAGE } from "../utils/constants";

const STORAGE_KEY = STORAGE.THEME_PREFERENCE;
const themeChangeCallbacks = new Set();
let themeTransition;

const currentTheme = ref("auto");
let defaultTheme = "auto";

const normalizeTheme = (theme, fallback = "auto") => {
  const value = String(theme || "").trim().toLowerCase();
  if (value === "dark" || value === "light" || value === "auto") {
    return value;
  }
  return fallback === "dark" || fallback === "light" ? fallback : "auto";
};

// 跟随系统明暗偏好:浏览器/系统为暗色时返回 dark,否则返回 light
const getSystemTheme = () => {
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "dark";
};

const resolveTheme = (theme) => {
  if (theme === "auto") {
    return getSystemTheme();
  }
  return theme;
};

const applyTheme = (theme) => {
  const resolved = resolveTheme(theme);
  document.body.classList.remove("dark", "light");
  if (resolved !== "dark") {
    document.body.classList.add(resolved);
  }
  themeChangeCallbacks.forEach((cb) => cb(resolved));
};

// 模块级媒体查询监听器:仅注册一次,系统明暗变化且处于 auto 模式时实时切换
let systemThemeMediaQuery = null;
let systemThemeListener = null;
const ensureSystemThemeListener = () => {
  if (
    systemThemeMediaQuery ||
    typeof window === "undefined" ||
    !window.matchMedia
  ) {
    return;
  }
  systemThemeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  systemThemeListener = () => {
    if (currentTheme.value === "auto") {
      applyTheme("auto");
    }
  };
  // 兼容旧版 Safari:addListener 已废弃但部分浏览器仍需
  if (systemThemeMediaQuery.addEventListener) {
    systemThemeMediaQuery.addEventListener("change", systemThemeListener);
  } else if (systemThemeMediaQuery.addListener) {
    systemThemeMediaQuery.addListener(systemThemeListener);
  }
};
ensureSystemThemeListener();

export const useTheme = () => {
  const getPreferredTheme = () => {
    return normalizeTheme(localStorage.getItem(STORAGE_KEY), defaultTheme);
  };

  const setTheme = (theme) => {
    const normalizedTheme = normalizeTheme(theme);
    localStorage.setItem(STORAGE_KEY, normalizedTheme);
    currentTheme.value = normalizedTheme;
    applyTheme(normalizedTheme);
  };

  // Kerf opens the new palette from the button. Automatic changes stay instant.
  const switchTheme = (theme, event) => {
    const apply = () => setTheme(theme);
    if (!document.startViewTransition || document.hidden ||
        !window.matchMedia("(prefers-reduced-motion: no-preference)").matches ||
        resolveTheme(theme) === resolveTheme(currentTheme.value)) return apply();

    const rect = event?.currentTarget?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : innerWidth - 32;
    const y = rect ? rect.top + rect.height / 2 : 32;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const root = document.documentElement;
    themeTransition?.skipTransition();
    root.classList.add("kerf-theme-swap");
    const transition = document.startViewTransition(apply);
    themeTransition = transition;
    transition.ready.then(() => {
      root.animate({
        clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]
      }, { duration: 470, easing: "cubic-bezier(.3,.1,.2,1)", pseudoElement: "::view-transition-new(root)" });
    }).catch(() => {});
    const done = () => {
      if (transition !== themeTransition) return;
      root.classList.remove("kerf-theme-swap");
      themeTransition = null;
    };
    transition.finished.then(done, done);
  };

  const toggleTheme = () => {
    const themes = ["dark", "light", "auto"];
    const currentIndex = themes.indexOf(currentTheme.value);
    const nextIndex = (currentIndex + 1) % themes.length;
    setTheme(themes[nextIndex]);
    return themes[nextIndex];
  };

  const initTheme = () => {
    const saved = getPreferredTheme();
    currentTheme.value = saved;
    applyTheme(saved);
  };

  const onThemeChange = (callback) => {
    themeChangeCallbacks.add(callback);
    onUnmounted(() => themeChangeCallbacks.delete(callback));
  };

  onMounted(() => {
    initTheme();
  });

  return {
    currentTheme,
    setTheme,
    switchTheme,
    getPreferredTheme,
    applyTheme,
    toggleTheme,
    initTheme,
    onThemeChange,
  };
};

export const applyDefaultTheme = (theme) => {
  defaultTheme = normalizeTheme(theme);
  const effectiveTheme = normalizeTheme(localStorage.getItem(STORAGE_KEY), defaultTheme);
  currentTheme.value = effectiveTheme;
  applyTheme(effectiveTheme);
};

export default useTheme;
