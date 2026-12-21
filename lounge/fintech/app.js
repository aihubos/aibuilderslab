(function () {
  const els = document.querySelectorAll(".fade-in");

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.16, rootMargin: "0px 0px -8% 0px" }
    );
    els.forEach((el) => io.observe(el));
  } else {
    els.forEach((el) => el.classList.add("is-visible"));
  }

  // If a section never intersects (full-page capture, odd viewports), reveal it anyway.
  setTimeout(() => {
    document.querySelectorAll(".fade-in").forEach((el) => el.classList.add("is-visible"));
  }, 1200);

  document.querySelectorAll(".acc-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".acc-item");
      const panel = item.querySelector(".acc-panel");
      const willOpen = !item.classList.contains("open");

      document.querySelectorAll(".acc-item.open").forEach((openItem) => {
        if (openItem !== item) {
          openItem.classList.remove("open");
          openItem.querySelector(".acc-btn").setAttribute("aria-expanded", "false");
          openItem.querySelector(".acc-panel").hidden = true;
        }
      });

      item.classList.toggle("open", willOpen);
      btn.setAttribute("aria-expanded", String(willOpen));
      panel.hidden = !willOpen;
    });
  });
})();
