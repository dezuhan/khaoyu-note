// Local Workspace switcher: the global multi-board list for the local SQLite database. Local use is
// the only mode, so this popover never talks to a server; every row is a board stored on this device.
import { icon } from "./icons.js";

const MAX_VISIBLE_BOARDS = 8;

let popover = null;
let currentBoardId = "";

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function closePopover() {
  popover?.remove();
  popover = null;
}

async function currentBoard() {
  try {
    const { state } = await import("./store.js");
    return state.board?.id || "";
  } catch {
    return "";
  }
}

function ensurePopover(anchor) {
  closePopover();
  popover = document.createElement("section");
  popover.className = "mn-workspace-popover";
  popover.setAttribute("role", "menu");
  popover.setAttribute("aria-label", "Workspace");
  const rect = anchor?.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - 368, rect ? rect.left : 12));
  const top = Math.min(window.innerHeight - 80, (rect ? rect.bottom : 40) + 6);
  popover.style.left = `${left}px`;
  popover.style.top = `${Math.max(8, top)}px`;
  document.body.append(popover);

  const onKey = (event) => {
    if (event.key !== "Escape") return;
    closePopover();
    document.removeEventListener("keydown", onKey, true);
  };
  document.addEventListener("keydown", onKey, true);

  setTimeout(() => {
    const outside = (event) => {
      if (!popover || popover.contains(event.target) || anchor?.contains(event.target)) return;
      closePopover();
      document.removeEventListener("pointerdown", outside, true);
    };
    document.addEventListener("pointerdown", outside, true);
  }, 0);

  return popover;
}

async function localBoards() {
  const bridge = await import("./bridge.js");
  return (await bridge.listBoards())
    .filter((board) => !board.parentId && !board.archivedAt && !board.trashedAt)
    .slice(0, MAX_VISIBLE_BOARDS);
}

function boardRow(board, canRemove) {
  const active = board.id === currentBoardId ? " is-active" : "";
  const remove = canRemove
    ? `<button type="button" class="mn-icon-btn mn-workspace-local-remove" data-local-remove="${escapeText(
        board.id
      )}" title="Remove local board" aria-label="Remove ${escapeText(
        board.title || "local board"
      )}">${icon("close", 12)}</button>`
    : "";
  return `<div class="mn-workspace-local-row"><button type="button" class="mn-workspace-popover-board${active}" data-local-board="${escapeText(
    board.id
  )}"><strong>${escapeText(board.title || "Untitled")}</strong><span>local board</span></button>${remove}</div>`;
}

async function renderLocalWorkspaces(view) {
  const target = view.querySelector('[data-role="local-workspaces"]');
  if (!target) return;
  try {
    let boards = await localBoards();
    if (!boards.length) {
      // Local storage always keeps at least one board, so a fresh install still has a workspace.
      const store = await import("./store.js");
      await store.createBoard("Home", { withWelcome: true });
      boards = await localBoards();
    }
    target.innerHTML = boards.length
      ? boards.map((board) => boardRow(board, boards.length > 1)).join("")
      : `<p class="mn-workspace-empty">No local boards yet.</p>`;

    for (const button of target.querySelectorAll("[data-local-board]")) {
      button.addEventListener("click", async () => {
        const store = await import("./store.js");
        await store.openBoard(button.dataset.localBoard, { flush: false });
        closePopover();
      });
    }
    for (const button of target.querySelectorAll("[data-local-remove]")) {
      button.addEventListener("click", async (event) => {
        event.stopPropagation();
        const board = boards.find((entry) => entry.id === button.dataset.localRemove);
        if (!board) return;
        const ui = await import("./ui.js");
        const store = await import("./store.js");
        const confirmed = await ui.confirmAction({
          title: "Remove local board?",
          message: `“${escapeText(board.title || "Untitled board")}” and its cards will be permanently deleted from this device.`,
          confirmLabel: "Remove",
        });
        if (!confirmed) return;
        await store.removeBoard(board.id);
        await renderLocalWorkspaces(view);
      });
    }
  } catch {
    target.innerHTML = `<p class="mn-workspace-empty">Could not load local boards.</p>`;
  }
}

export async function openWorkspacePopover(anchor) {
  currentBoardId = await currentBoard();
  const view = ensurePopover(anchor);
  view.innerHTML = `
    <div class="mn-workspace-popover-head"><span>Workspace</span><span>${escapeText(location.host)}</span></div>
    <div class="mn-workspace-local-head">
      <button type="button" class="mn-workspace-popover-row is-active" data-local="1">${icon(
        "database",
        16
      )}<span><strong>Local storage</strong><small>Default local workspace</small></span></button>
      <button type="button" class="mn-btn mn-workspace-new-board" data-local-new-board="1">New Board</button>
    </div>
    <div class="mn-workspace-popover-boards" data-role="local-workspaces"></div>`;

  view.querySelector("[data-local]").addEventListener("click", closePopover);
  view.querySelector("[data-local-new-board]").addEventListener("click", async () => {
    closePopover();
    const store = await import("./store.js");
    await store.createBoard("New board");
  });

  await renderLocalWorkspaces(view);
}
