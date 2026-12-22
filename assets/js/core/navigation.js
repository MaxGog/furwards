export function initNavigation() {
  const button = document.querySelector("#menu-toggle");
  const nav = document.querySelector("#main-nav");
  const updateActiveLink = () => {
    const currentHash = location.hash || "#home";
    nav.querySelectorAll("a").forEach(link => {
      link.classList.toggle("active", link.hash === currentHash);
    });
  };
  button.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    button.setAttribute("aria-expanded", String(isOpen));
  });
  nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
    nav.classList.remove("open");
    button.setAttribute("aria-expanded", "false");
  }));
  window.addEventListener("hashchange", updateActiveLink);
  updateActiveLink();
}
