import { loadSiteConfig } from "./core/data.js";
import { getActiveSeason } from "./services/season-repository.js";
import { renderHome } from "./pages/pages.js";
import { initNavigation } from "./core/navigation.js";

const app = document.querySelector("#app");

Object.keys(localStorage)
  .filter(k => k.startsWith("furwards:v1:"))
  .forEach(k => localStorage.removeItem(k));

async function init() {
  try {
    const [config, season] = await Promise.all([loadSiteConfig(), getActiveSeason()]);
    document.title = `${config.brand} — ${season.year}`;
    document.querySelector("#current-year").textContent = new Date().getFullYear();
    initNavigation();

    const { initAuthWidget } = await import("./features/auth/auth-widget.js");
    await initAuthWidget();

    const { getMyVotes } = await import("./services/vote-service.js");
    const myVotes = await getMyVotes(season.id).catch(() => ({}));

    app.innerHTML = renderHome({ config, season });
    document.querySelector(".footer-year").textContent =
      `© ${new Date().getFullYear()} ${config.brand}`;
    document.querySelectorAll("[data-nav]").forEach(link => {
      link.classList.toggle("active", link.hash === location.hash || (!location.hash && link.hash === "#home"));
    });

    const { initNominationList } = await import("./features/nomination-list.js");
    initNominationList(season, myVotes);

    const { initVoting } = await import("./features/voting.js");
    initVoting(season, myVotes);
  } catch (error) {
    console.error(error);
    app.innerHTML = `<section class="container page-top"><h1>Не удалось загрузить страницу</h1><p>Проверьте JSON-файлы в папке data и запустите сайт через локальный HTTP-сервер.</p></section>`;
  }
}

init();