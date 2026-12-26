import { castVote } from "../services/vote-service.js";

function waitForTransition(element, propertyName, fallbackDuration) {
  return new Promise(resolve => {
    let timeoutId;
    const finish = () => {
      element.removeEventListener("transitionend", onTransitionEnd);
      window.clearTimeout(timeoutId);
      resolve();
    };
    const onTransitionEnd = event => {
      if (event.target === element && event.propertyName === propertyName) finish();
    };
    element.addEventListener("transitionend", onTransitionEnd);
    timeoutId = window.setTimeout(finish, fallbackDuration);
  });
}

export function initVoting(season, myVotes = {}) {
  const panel = document.querySelector("#nominees-panel");
  const status = document.querySelector("#vote-status");
  const dialog = document.querySelector("#vote-dialog");
  const dialogStatus = dialog.querySelector("#vote-dialog-status");
  const spinner = dialog.querySelector(".vote-dialog-spinner");
  const successMark = dialog.querySelector(".vote-dialog-check");
  const closeButton = dialog.querySelector(".vote-dialog-close");
  let votePending = false;

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (votePending) event.preventDefault();
  });

  panel.addEventListener("click", async event => {
    const button = event.target.closest("[data-vote]");
    if (!button || !panel.contains(button)) return;

    const { categoryId, nomineeId } = button.dataset;
    // Читаем из myVotes, а не из localStorage
    if (votePending || myVotes[categoryId]) return;

    const card = button.closest(".fursona-card");
    const categoryButtons = [...panel.querySelectorAll("[data-vote]")]
      .filter(otherButton => otherButton.dataset.categoryId === categoryId);
    categoryButtons.forEach(categoryButton => {
      categoryButton.disabled = true;
    });
    card.classList.add("is-opening");
    status.textContent = "";
    spinner.hidden = false;
    successMark.hidden = true;
    closeButton.hidden = true;
    dialogStatus.textContent = "Засчитываем голос…";
    votePending = true;

    try {
      await waitForTransition(card.querySelector(".fursona-foil"), "transform", 900);
      dialog.showModal();
      await castVote({ seasonId: season.id, categoryId, nomineeId });

      // ← УДАЛЕНО: saveVote(...) — больше не нужен, голос уже в БД.
      // Обновляем локальную карту, чтобы повторный клик в этой сессии не прошёл
      myVotes[categoryId] = nomineeId;

      categoryButtons.forEach(otherButton => {
        const isSelected = otherButton.dataset.nomineeId === nomineeId;
        const otherCard = otherButton.closest(".fursona-card");
        otherButton.setAttribute("aria-pressed", String(isSelected));
        otherButton.querySelector(".vote-label").textContent = isSelected ? "Голос учтён" : "Голос закрыт";
        otherButton.disabled = true;
        otherCard.classList.toggle("has-vote", isSelected);
        otherCard.classList.toggle("is-open", isSelected);
      });
      card.classList.remove("is-opening");
      card.classList.add("is-open", "has-vote");
      status.textContent = `Голос за «${card.querySelector("h3").textContent}» засчитан.`;
      spinner.hidden = true;
      successMark.hidden = false;
      dialogStatus.textContent = "Голос учтён.";
      closeButton.hidden = false;
    } catch (error) {
      console.error(error);
      card.classList.remove("is-opening");
      spinner.hidden = true;
      successMark.hidden = true;
      closeButton.hidden = false;

      const message = mapVoteError(error);
      dialogStatus.textContent = message;
      status.textContent = message;

      if (!String(error?.message ?? "").includes("already voted")) {
        categoryButtons.forEach(b => { b.disabled = false; });
      }
    } finally {
      votePending = false;
    }
  });
}

function mapVoteError(error) {
  const msg = String(error?.message ?? "");
  if (msg.includes("Authentication required")) return "Войдите, чтобы проголосовать.";
  if (msg.includes("Season not found")) return "Сезон не найден.";
  if (msg.includes("Voting is not open")) return "Голосование не открыто.";
  if (msg.includes("Voting has not started")) return "Голосование ещё не началось.";
  if (msg.includes("Voting has ended")) return "Голосование уже закончилось.";
  if (msg.includes("Category is not active")) return "Эта категория сейчас неактивна.";
  if (msg.includes("Nominee is not available")) return "Этот участник недоступен.";
  if (msg.includes("already voted")) return "Вы уже голосовали в этой категории.";
  return "Не удалось отправить голос. Попробуйте ещё раз.";
}