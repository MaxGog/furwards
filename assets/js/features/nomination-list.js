const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function renderNominee(nominee, category, index, selectedNomineeId) {
  const name = escapeHtml(nominee.name);
  const image = nominee.image
    ? `<img src="${escapeHtml(nominee.image)}" alt="" loading="lazy">`
    : `<span class="fursona-name-fallback">${name}</span>`;
  const voted = selectedNomineeId === nominee.id;
  const voteRecorded = Boolean(selectedNomineeId);
  const owner = nominee.ownerName
    ? `<p class="fursona-owner">${escapeHtml(nominee.ownerName)}</p>`
    : "";
  const description = nominee.description
    ? `<p class="fursona-description">${escapeHtml(nominee.description)}</p>`
    : "";
  const profile = nominee.profileUrl
    ? `<a class="fursona-link" href="${escapeHtml(nominee.profileUrl)}" target="_blank" rel="noopener noreferrer">Профиль ↗</a>`
    : "";

  return `<article class="fursona-card${voted ? " has-vote is-open" : ""}" data-nominee-card="${escapeHtml(nominee.id)}" data-name="${name}">
    <div class="fursona-foil" aria-hidden="true"><span>CLAY AWARDS · ${String(index + 1).padStart(2, "0")}</span></div>
    <div class="fursona-photo${nominee.image ? " has-image" : ""}" data-name="${name}">${image}</div>
    <div class="fursona-details">
      <div class="fursona-card-kicker">УЧАСТНИК</div>
      <h3>${name}</h3>
      ${owner}
      ${description}
      ${profile}
      <button class="vote-button fursona-vote" type="button" data-vote
        data-category-id="${escapeHtml(category.id)}"
        data-nominee-id="${escapeHtml(nominee.id)}"
        aria-pressed="${voted}"${voteRecorded ? " disabled" : ""}>
        <span class="vote-label">${voted ? "Голос учтён" : voteRecorded ? "Голос закрыт" : "Голосовать"}</span>
        <span class="vote-arrow" aria-hidden="true">↗</span>
      </button>
      <div class="fursona-reveal" aria-live="polite"><span aria-hidden="true">✓</span> Голос засчитан</div>
    </div>
  </article>`;
}

function renderNomination(category, year, myVotes) {
  const nominees = category.nominees || [];
  const selectedNomineeId = myVotes[category.id];
  const cards = nominees.map((nominee, index) =>
    renderNominee(nominee, category, index, selectedNomineeId)
  ).join("");

  return `<div class="nominees-heading">
    <div><div class="eyebrow">НОМИНАЦИЯ · ${escapeHtml(year)}</div><h2>${escapeHtml(category.title)}</h2></div>
    <span class="nominee-count">${nominees.length} ${nominees.length === 1 ? "участник" : "участников"}</span>
  </div>
  ${nominees.length
      ? `<div class="fursona-grid">${cards}</div>`
      : `<div class="nominees-empty">В этой номинации пока нет участников.</div>`}`;
}

export function initNominationList(season, myVotes = {}) {
  const panel = document.querySelector("#nominees-panel");
  const categoriesById = new Map(season.categories.map(category => [category.id, category]));

  panel.addEventListener("error", event => {
    const img = event.target;
    if (!img || img.tagName !== "IMG") return;
    const photo = img.closest(".fursona-photo");
    if (!photo) return;
    photo.classList.remove("has-image");
    photo.innerHTML = `<span class="fursona-name-fallback">${photo.dataset.name || ""}</span>`;
  }, true);

  document.querySelectorAll("[data-open-category]").forEach(button => {
    button.addEventListener("click", () => {
      const categoryId = button.dataset.openCategory;
      const category = categoriesById.get(categoryId);
      if (!category) return;

      const isAlreadyOpen = !panel.hidden && panel.dataset.categoryId === categoryId;
      document.querySelectorAll("[data-open-category]").forEach(item => {
        item.setAttribute("aria-expanded", String(!isAlreadyOpen && item === button));
        item.closest(".package-card").classList.toggle("is-selected", !isAlreadyOpen && item === button);
      });

      if (isAlreadyOpen) {
        panel.hidden = true;
        panel.replaceChildren();
        delete panel.dataset.categoryId;
        return;
      }

      panel.innerHTML = renderNomination(category, season.year, myVotes);
      panel.dataset.categoryId = categoryId;
      panel.hidden = false;
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}