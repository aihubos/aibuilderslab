(() => {
  const save = document.querySelector("[data-save-contact]");
  if (!save) return;

  save.addEventListener("click", async (event) => {
    const href = save.getAttribute("href");
    if (!href || !window.fetch || !window.Blob) return;
    event.preventDefault();
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) throw new Error("vcard");
      const text = await response.text();
      const blob = new Blob([text], { type: "text/vcard;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "jeremy-lee.vcf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      window.location.href = href;
    }
  });
})();
