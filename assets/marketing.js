"use strict";

(function () {
document.documentElement.classList.add("js");

const mobileBreakpoint = window.matchMedia("(max-width: 767px)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const menuToggle = document.querySelector("[data-menu-toggle]");
const siteNav = document.querySelector("[data-site-nav]");

if (reduceMotion.matches) document.documentElement.classList.add("reduce-motion");

function setMenu(open, restoreFocus = false) {
  if (!menuToggle || !siteNav) return;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  siteNav.classList.toggle("is-open", open);
  siteNav.inert = mobileBreakpoint.matches && !open;
  document.body.classList.toggle("menu-open", open && mobileBreakpoint.matches);
  if (!open && restoreFocus) menuToggle.focus();
}

function syncMenuForViewport() {
  if (!siteNav || !menuToggle) return;
  if (mobileBreakpoint.matches) {
    siteNav.inert = menuToggle.getAttribute("aria-expanded") !== "true";
    return;
  }
  siteNav.inert = false;
  siteNav.classList.remove("is-open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "메뉴 열기");
  document.body.classList.remove("menu-open");
}

menuToggle?.addEventListener("click", () => {
  setMenu(menuToggle.getAttribute("aria-expanded") !== "true");
});

siteNav?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => setMenu(false));
});

mobileBreakpoint.addEventListener("change", syncMenuForViewport);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuToggle?.getAttribute("aria-expanded") === "true") {
    setMenu(false, true);
  }
});

syncMenuForViewport();
})();
