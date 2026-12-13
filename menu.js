/* The site menu: one small dropdown shared by every page. */
(() => {
  const menu = document.querySelector(".menu");
  if (!menu) return;
  const toggle = menu.querySelector(".menu-toggle");
  const list = menu.querySelector(".menu-list");
  if (!toggle || !list) return;

  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    list.hidden = !open;
  };

  toggle.addEventListener("click", () => setOpen(list.hidden));

  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target)) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || list.hidden) return;
    setOpen(false);
    toggle.focus();
  });

  list.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
})();
