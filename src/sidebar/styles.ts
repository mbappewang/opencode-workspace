export const SIDEBAR_CSS = `
[data-ow-legacy] { display: none !important; }
[data-ow-root] {
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  position: relative;
  padding-top: 4px;
  font-family: var(--font-family-sans);
  font-size: 13px;
  line-height: 1.35;
  color: var(--v2-text-text-base);
  -webkit-app-region: no-drag;
  app-region: no-drag;
  box-sizing: border-box;
}
[data-ow-root] *, [data-ow-root] *::before, [data-ow-root] *::after { box-sizing: border-box; }
[data-ow-root] button { font-family: inherit; }
[data-ow-root] svg { display: block; flex: none; }

.ow-top { display: flex; flex-direction: column; gap: 4px; flex: none; padding: 0 8px 6px; }
.ow-action {
  display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; padding: 0 8px;
  border: 0; border-radius: 6px; background: transparent; color: var(--v2-text-text-base);
  font-size: 13px; line-height: 1; text-align: left; cursor: pointer; white-space: nowrap;
}
.ow-action:hover { background: var(--v2-overlay-simple-overlay-hover); }
.ow-action:active { background: var(--v2-overlay-simple-overlay-pressed); }
.ow-action:focus-visible, .ow-iconbtn:focus-visible, .ow-chat-main:focus-visible, .ow-folder-row:focus-visible, .ow-show-more:focus-visible {
  outline: 2px solid var(--v2-border-border-focus); outline-offset: -2px;
}
.ow-action svg { width: 16px; height: 16px; color: var(--v2-icon-icon-muted); }
.ow-action span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }

.ow-search {
  display: flex; align-items: center; gap: 7px; height: 30px; padding: 0 6px 0 8px;
  border-radius: 6px; background: var(--v2-background-bg-layer-01);
  border: 1px solid var(--v2-border-border-muted);
}
.ow-search:focus-within { border-color: var(--v2-border-border-focus); }
.ow-search > svg { width: 15px; height: 15px; color: var(--v2-icon-icon-faint); }
.ow-search input {
  flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; padding: 0; margin: 0;
  background: transparent; color: var(--v2-text-text-base); font: inherit; font-size: 13px;
}
.ow-search input::placeholder { color: var(--v2-text-text-faint); }
.ow-search-clear { width: 18px; height: 18px; }
.ow-search-clear svg { width: 12px; height: 12px; }

.ow-scroll {
  flex: 1 1 0%; min-height: 0; overflow-y: auto; overflow-x: hidden;
  padding: 0 8px 8px; display: flex; flex-direction: column; gap: 1px;
  scrollbar-width: thin; scrollbar-color: var(--v2-border-border-base) transparent;
}

.ow-section-header {
  display: flex; align-items: center; gap: 4px; flex: none; height: 28px; margin-top: 6px;
  padding: 0 4px 0 8px; color: var(--v2-text-text-muted); font-size: 11.5px; font-weight: 600;
  letter-spacing: 0.01em; user-select: none;
}
.ow-grow { flex: 1; min-width: 0; }
.ow-section-toggle {
  display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0; height: 24px; padding: 0;
  border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: left;
}
.ow-section-toggle:hover { color: var(--v2-text-text-base); }
.ow-section-toggle svg { width: 12px; height: 12px; transition: transform 0.12s ease; }
.ow-section-toggle[data-collapsed="true"] svg { transform: rotate(-90deg); }

.ow-iconbtn {
  display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px;
  flex: none; padding: 0; border: 0; border-radius: 5px; background: transparent;
  color: var(--v2-icon-icon-muted); cursor: pointer;
}
.ow-iconbtn:hover { background: var(--v2-overlay-simple-overlay-hover); color: var(--v2-icon-icon-base); }
.ow-iconbtn svg { width: 14px; height: 14px; }

.ow-folder-row {
  display: flex; align-items: center; gap: 4px; flex: none; height: 30px; padding: 0 4px 0 2px;
  border-radius: 6px; cursor: default; user-select: none;
}
.ow-folder-row:hover { background: var(--v2-overlay-simple-overlay-hover); }
.ow-folder-row.ow-drop-target, .ow-recents-drop.ow-drop-target {
  background: color-mix(in srgb, var(--v2-text-text-accent) 12%, transparent);
  box-shadow: inset 0 0 0 1px var(--v2-border-border-focus);
}
.ow-folder-toggle {
  display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px;
  flex: none; padding: 0; border: 0; background: transparent; color: var(--v2-icon-icon-faint); cursor: pointer;
}
.ow-folder-toggle svg { width: 12px; height: 12px; transition: transform 0.12s ease; }
.ow-folder-toggle[data-collapsed="true"] svg { transform: rotate(-90deg); }
.ow-folder-icon { width: 16px; height: 16px; color: var(--v2-icon-icon-muted); }
.ow-folder-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-weight: 500; color: var(--v2-text-text-base);
}
.ow-count { flex: none; font-size: 11px; color: var(--v2-text-text-faint); padding-right: 2px; }
.ow-row-actions { display: none; align-items: center; gap: 1px; flex: none; }
.ow-folder-row:hover .ow-row-actions, .ow-folder-row:focus-within .ow-row-actions { display: flex; }
.ow-folder-row:hover .ow-count, .ow-folder-row:focus-within .ow-count { display: none; }
.ow-folder-sessions { display: flex; flex-direction: column; gap: 1px; }

.ow-chat {
  display: flex; align-items: center; gap: 2px; flex: none; min-height: 30px;
  border-radius: 6px; position: relative;
}
.ow-chat:hover { background: var(--v2-overlay-simple-overlay-hover); }
.ow-chat[data-active="true"] { background: var(--v2-background-bg-layer-02); }
.ow-chat.ow-drop-target { box-shadow: inset 0 -2px 0 0 var(--v2-border-border-focus); }
.ow-chat-main {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; height: 30px;
  padding: 0 8px; margin: 0; border: 0; border-radius: 6px; background: transparent;
  color: var(--v2-text-text-base); font: inherit; font-size: 13px; text-align: left; cursor: pointer;
}
.ow-chat--indent .ow-chat-main { padding-left: 26px; }
.ow-chat-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ow-chat-title--untitled { color: var(--v2-text-text-faint); }
.ow-dot {
  width: 6px; height: 6px; border-radius: 999px; flex: none;
  background: var(--v2-state-fg-warning, var(--v2-text-text-accent));
  animation: ow-pulse 1.4s ease-in-out infinite;
}
@keyframes ow-pulse { 50% { opacity: 0.3; } }
.ow-chat-more { opacity: 0; pointer-events: none; width: 24px; height: 24px; margin-right: 3px; }
.ow-chat:hover .ow-chat-more, .ow-chat:focus-within .ow-chat-more, .ow-chat-more:focus-visible { opacity: 1; pointer-events: auto; }

.ow-bucket-label {
  flex: none; padding: 10px 8px 4px; font-size: 11px; font-weight: 500; color: var(--v2-text-text-faint);
  user-select: none;
}
.ow-show-more {
  align-self: flex-start; flex: none; margin: 6px 0 2px 4px; padding: 4px 8px; border: 0;
  border-radius: 5px; background: transparent; color: var(--v2-text-text-muted);
  font-size: 12px; cursor: pointer;
}
.ow-show-more:hover { background: var(--v2-overlay-simple-overlay-hover); color: var(--v2-text-text-base); }
.ow-empty { padding: 18px 10px; text-align: center; font-size: 12px; color: var(--v2-text-text-faint); }

.ow-bottom {
  flex: none; display: flex; flex-direction: column; gap: 2px; padding: 6px 8px 2px; margin-top: 2px;
  border-top: 1px solid var(--v2-border-border-muted);
}
`
