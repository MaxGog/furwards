import { getPublicResults, isResultsPublished } from "../services/results-repository.js";

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function formatCount(n) {
    return new Intl.NumberFormat("ru").format(Number(n));
}

function renderTable(season, results) {
    // Индекс: nominee_id → display_name (для отображения)
    const nomineeName = new Map();
    for (const c of season.categories || []) {
        for (const n of c.nominees || []) {
            nomineeName.set(n.id, n.name);
        }
    }

    const byCategory = new Map();
    for (const r of results) {
        if (!byCategory.has(r.category_id)) byCategory.set(r.category_id, []);
        byCategory.get(r.category_id).push(r);
    }

    const blocks = (season.categories || []).map(category => {
        const rows = (byCategory.get(category.id) || [])
            .sort((a, b) => Number(b.vote_count) - Number(a.vote_count));
        if (!rows.length) return "";

        const total = rows.reduce((sum, r) => sum + Number(r.vote_count), 0);
        const leader = Number(rows[0].vote_count);
        const html = rows.map((r, i) => {
            const pct = total > 0 ? Math.round((Number(r.vote_count) / total) * 100) : 0;
            const isWinner = i === 0 && leader > 0 && Number(r.vote_count) === leader;
            return `
        <li class="result-row${isWinner ? " is-winner" : ""}">
          <span class="result-rank">${i + 1}</span>
          <span class="result-name">${escapeHtml(nomineeName.get(r.nominee_id) ?? "—")}</span>
          <span class="result-bar"><span style="width:${pct}%"></span></span>
          <span class="result-count">${formatCount(r.vote_count)}</span>
        </li>`;
        }).join("");

        return `
      <section class="result-category">
        <h3>${escapeHtml(category.title)}</h3>
        <ol class="result-list">${html}</ol>
      </section>`;
    }).join("");

    return blocks || `<p class="result-empty">В этом сезоне никто не получил голосов.</p>`;
}

export async function renderResultsPage({ season }) {
    const published = await isResultsPublished(season.id);
    if (!published) {
        return `<section class="container page-top">
      <h1>Результаты ещё не опубликованы</h1>
      <p>Голосование завершится, и результаты появятся здесь.</p>
    </section>`;
    }

    const results = await getPublicResults(season.id);
    return `<section class="container page-top">
    <div class="eyebrow">РЕЗУЛЬТАТЫ · ${escapeHtml(season.year)}</div>
    <h1>${escapeHtml(season.title)}</h1>
    <p>${escapeHtml(season.description ?? "")}</p>
    ${renderTable(season, results)}
  </section>`;
}