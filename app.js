"use strict";
/* ゼタップル フロントエンド
   - 一般機能は匿名ユーザー専用RPCのみ。管理者は別クライアント＋sessionStorage。
   - ユーザー入力はすべて textContent / DOM生成で描画する（innerHTMLに流さない）。
   - 内部IDやトークンを console に出さない。 */
const CFG = window.ZETAPPLE_CONFIG;
const appEl = document.getElementById("app");
const tabbarEl = document.getElementById("tabbar");
const modalRoot = document.getElementById("modal-root");
const toastRoot = document.getElementById("toast-root");

const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.publishableKey, {
  auth: { storageKey: "zetapple-auth", persistSession: true, autoRefreshToken: true },
});
let adminSb = null;
function getAdminSb() {
  if (!adminSb) {
    adminSb = window.supabase.createClient(CFG.supabaseUrl, CFG.publishableKey, {
      auth: {
        storageKey: "zetapple-admin-auth",
        storage: window.sessionStorage,
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return adminSb;
}

/* ---------------- DOMユーティリティ ---------------- */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
function toast(msg) {
  const t = el("div", "toast", msg);
  toastRoot.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
function loadingView(msg) {
  clear(appEl);
  const box = el("div", "state-box");
  box.appendChild(el("div", "spinner"));
  box.appendChild(el("p", null, msg || "読み込んでるよ…"));
  appEl.appendChild(box);
}
function errorView(msg, retryHash) {
  clear(appEl);
  const box = el("div", "state-box");
  box.appendChild(el("p", null, msg));
  if (retryHash) {
    const a = el("a", "btn btn-ghost btn-sm", "もう一度試す");
    a.href = retryHash;
    box.appendChild(a);
  }
  appEl.appendChild(box);
}
function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleString("ja-JP", {
      month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch { return ""; }
}

/* ---------------- 手書き風アイコン（線画SVG） ---------------- */
const SVG_NS = "http://www.w3.org/2000/svg";
function svgIcon(paths, opts) {
  const o = Object.assign({ size: 30, stroke: "#7d63c4", fill: "none", width: 3 }, opts || {});
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", o.size); svg.setAttribute("height", o.size);
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("fill", o.fill); svg.setAttribute("stroke", o.stroke);
  svg.setAttribute("stroke-width", o.width);
  svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, "path");
    if (typeof d === "string") p.setAttribute("d", d);
    else { p.setAttribute("d", d.d); if (d.fill) p.setAttribute("fill", d.fill); }
    svg.appendChild(p);
  }
  return svg;
}
const ICON = {
  gift: (size, stroke) => svgIcon([
    { d: "M8 20.5 C8 19, 9.5 18, 12 18 L36.5 18.3 C39 18.4, 40.2 19.3, 40 21 L39.6 25 C39.5 26.5, 38.3 27.2, 36 27.1 L12.3 26.8 C10 26.7, 8.6 26, 8.5 24.5 Z", fill: "#efeaff" },
    { d: "M11 27.2 L11.4 39 C11.5 41, 12.8 42, 15 42 L33.5 41.8 C35.8 41.7, 37 40.6, 37 38.5 L36.8 27.3", fill: "#fff" },
    "M24 18.2 L24.2 41.9",
    { d: "M24 18 C20 18.2, 15.5 16.5, 15.8 12.8 C16.1 9.5, 20.5 8.8, 22.3 11.5 C23.5 13.3, 24 15.8, 24 18 Z", fill: "#c9bff0" },
    { d: "M24.2 18 C28.2 18.3, 32.8 16.8, 32.4 13 C32.1 9.7, 27.6 9.2, 25.9 11.9 C24.8 13.7, 24.3 16, 24.2 18 Z", fill: "#c9bff0" },
  ], { size: size || 32, stroke: stroke || "#7d63c4" }),
  heart: (size, fill, stroke) => svgIcon([
    "M24.2 41.5 C23.6 41.5, 22.8 41, 21.6 40 C14.5 34.2, 7.8 28.6, 7.6 20.8 C7.4 14.6, 11.8 10.2, 17.2 10.4 C20.2 10.5, 22.8 12.2, 24.1 14.6 C25.5 12.1, 28.2 10.5, 31.2 10.6 C36.6 10.7, 40.8 15.2, 40.4 21.3 C40 29, 33 34.4, 26.2 39.9 C25.2 40.7, 24.7 41.5, 24.2 41.5 Z",
  ], { size: size || 32, fill: fill || "#f3efff", stroke: stroke || fill || "#f3efff", width: 2.5 }),
  star: (size, filled) => svgIcon([
    "M24.5 6.5 C25.2 6.4, 25.8 7, 26.3 8.2 L30.6 17.6 C31 18.5, 31.8 19, 32.8 19.1 L41.5 20.2 C43 20.4, 43.6 22, 42.6 23.1 L36.2 29.4 C35.5 30.1, 35.2 31, 35.4 32 L37.2 40.6 C37.5 42.1, 36.1 43.2, 34.7 42.4 L27 38.2 C26.1 37.7, 25.1 37.7, 24.2 38.2 L16.4 42.1 C15 42.8, 13.7 41.7, 14 40.2 L16 31.7 C16.2 30.7, 15.9 29.8, 15.2 29.1 L8.9 22.6 C7.9 21.5, 8.6 19.9, 10.1 19.8 L18.8 18.9 C19.8 18.8, 20.6 18.2, 21 17.3 L23.4 8.4 C23.7 7.2, 24 6.6, 24.5 6.5 Z",
  ], { size: size || 26, fill: filled ? "#a78bdb" : "#efeaff", stroke: "#7d63c4" }),
  home: (size, stroke) => svgIcon([
    "M8 22 C14 15, 19 10.5, 24 8.5 C29 10.5, 34 15, 40 22",
    "M12.5 19.5 L12.8 38.5 C12.9 40.5, 14 41.5, 16 41.5 L32.2 41.3 C34.2 41.3, 35.2 40.2, 35.2 38.2 L35 19.8",
    "M20 41.4 L20.2 31 C20.3 29, 21.5 28, 24 28 C26.5 28, 27.7 29.2, 27.8 31.2 L28 41.3",
  ], { size: size || 24, stroke: stroke || "currentColor" }),
  inbox: (size, stroke) => svgIcon([
    { d: "M9 14 C9 11.8, 10.4 10.5, 12.6 10.5 L35.2 10.8 C37.4 10.8, 38.8 12.2, 38.7 14.4 L38.4 34 C38.3 36.2, 36.9 37.5, 34.7 37.5 L13.2 37.3 C11 37.3, 9.6 35.9, 9.6 33.7 Z", fill: "none" },
    "M9.8 15 L24 26.5 L38.2 15.3",
  ], { size: size || 24, stroke: stroke || "currentColor" }),
  cards: (size, stroke) => svgIcon([
    { d: "M15 8.5 C15 6.8, 16.2 5.8, 18 5.9 L33.5 6.2 C35.3 6.2, 36.4 7.4, 36.3 9.2 L35.8 36.5 C35.7 38.4, 34.5 39.5, 32.6 39.4 L17.8 39.1 C16 39, 14.9 37.9, 15 36 Z", fill: "none" },
    "M10.5 13.5 C9.2 20, 8.8 28, 9.4 35.5 C9.6 37.8, 10.9 39, 13 39.1",
    "M24.5 14.5 C22.8 16.8, 21.2 18.2, 19.6 18.6 C21.4 20.6, 23 22.6, 24.3 25 C25.7 22.7, 27.4 20.8, 29.2 18.9 C27.6 18.4, 26 16.9, 24.5 14.5 Z",
  ], { size: size || 24, stroke: stroke || "currentColor" }),
  history: (size, stroke) => svgIcon([
    "M24 9 C32.5 9.2, 39 15.8, 38.8 24.2 C38.6 32.6, 32.2 39, 23.8 38.8 C15.4 38.6, 9.2 32, 9.4 23.8 C9.6 15.6, 15.8 9.2, 24 9 Z",
    "M24 16.5 L24.1 24.2 L30 27.8",
  ], { size: size || 24, stroke: stroke || "currentColor" }),
  gear: (size, stroke) => svgIcon([
    "M24 17.5 C27.6 17.6, 30.4 20.5, 30.3 24.1 C30.2 27.7, 27.3 30.4, 23.8 30.3 C20.2 30.2, 17.6 27.3, 17.7 23.8 C17.8 20.3, 20.5 17.6, 24 17.5 Z",
    "M24 7.5 L24.3 12 M24 36 L24.2 40.5 M7.5 24 L12 24.2 M36 23.8 L40.5 24 M12.3 12.5 L15.5 15.7 M32.5 32.3 L35.7 35.5 M35.5 12.3 L32.4 15.6 M15.6 32.4 L12.5 35.6",
  ], { size: size || 24, stroke: stroke || "currentColor" }),
};

/* ---------------- RPC ---------------- */
const ERROR_MESSAGES = {
  "daily limit": "今日の上限に達したみたい。また明日ね。",
  "posting unavailable": "いま受付を止めてるみたい。閲覧はできるよ。",
  "forbidden": "この操作はできないみたい。",
  "invalid card": "入力内容を確認してね（URLの形式・文字数・タグの数）。",
  "invalid tags": "タグの選び方を確認してね。",
  "invalid report": "通報の内容を確認してね。",
  "cannot send": "このカードは贈れないみたい。",
  "unavailable": "このカードはもう表示できないみたい。",
  "stale or missing": "他の操作と競合したみたい。再読み込みしてね。",
  "login required": "ログインが必要だよ。",
};
async function rpc(name, args, client) {
  const { data, error } = await (client || sb).rpc(name, args || {});
  if (error) {
    const msg = ERROR_MESSAGES[error.message] || "通信に失敗したみたい。少し待って試してね。";
    const e = new Error(msg);
    e.code = error.code;
    e.rawMessage = error.message;
    throw e;
  }
  return data;
}

/* ---------------- Turnstile ----------------
   Supabase側のCAPTCHA有効化前でも動くよう、トークンが取れなくても
   進める作りにする。取れた場合は必ず渡す。 */
function renderTurnstile(container, onToken) {
  let widgetId = null;
  let token = "";
  const api = () => window.turnstile;
  function tryRender(tries) {
    if (api() && api().render) {
      try {
        widgetId = api().render(container, {
          sitekey: CFG.turnstileSiteKey,
          callback: (t) => { token = t; if (onToken) onToken(t); },
          "expired-callback": () => { token = ""; },
          "error-callback": () => { token = ""; },
        });
        return;
      } catch { /* fallthrough */ }
    }
    if (tries > 0) setTimeout(() => tryRender(tries - 1), 400);
  }
  tryRender(15);
  return {
    get token() { return token; },
    reset() {
      token = "";
      if (api() && widgetId !== null) { try { api().reset(widgetId); } catch { /* ignore */ } }
    },
  };
}

/* ---------------- 状態 ---------------- */
const state = {
  user: null,
  tags: null,          // [{name, category}]
  prefs: { liked: [], disliked: [] },
  myCardsCache: null,
  feedQueue: [],
};
const FAV_KEY = "zetapple-favorites";
const ONBOARD_KEY = "zetapple-onboarded";
function getFavorites() {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
function setFavorites(ids) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
}
function isFavorite(id) { return getFavorites().includes(id); }
function toggleFavorite(id) {
  const ids = getFavorites();
  const i = ids.indexOf(id);
  if (i >= 0) ids.splice(i, 1); else ids.unshift(id);
  setFavorites(ids);
  return i < 0;
}

async function loadTags() {
  if (!state.tags) state.tags = (await rpc("zet_tags")) || [];
  return state.tags;
}
function tagsByCategory(tags) {
  const map = new Map();
  for (const t of tags) {
    if (!map.has(t.category)) map.set(t.category, []);
    map.get(t.category).push(t.name);
  }
  return map;
}

/* ---------------- カード描画 ---------------- */
const IMAGE_RE = /^https:\/\/image\.zeta-ai\.io\/(plot-cover-image|profile-image)\/[0-9a-fA-F-]{36}\/[0-9a-fA-F-]{36}\.(png|jpg|jpeg|webp)(\?[^\s]*)?$/;
function validImage(url) { return typeof url === "string" && IMAGE_RE.test(url); }
const PLOT_URL_RE = /^https:\/\/(www\.)?zeta-ai\.io\/(ja|ko|en)\/plots\/[0-9a-fA-F-]{36}\/profile$/;

/* 感想テキスト: HTML・画像・リンクは無効。**太字** と改行だけを安全に描画する。 */
function renderRichText(text) {
  const frag = document.createDocumentFragment();
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      frag.appendChild(el("strong", null, part.slice(2, -2)));
    } else if (part) {
      frag.appendChild(document.createTextNode(part));
    }
  }
  return frag;
}

function tagChips(tags) {
  const wrap = el("div", "chips");
  (tags || []).forEach((t, i) => {
    wrap.appendChild(el("span", "chip" + (i === 0 ? " chip-green" : ""), t));
  });
  return wrap;
}

function cardElement(card, opts) {
  const o = opts || {};
  const root = el("article", "card");
  const cover = el("div", "card-cover");
  if (validImage(card.image)) {
    const img = el("img");
    img.src = card.image;
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => img.remove());
    cover.appendChild(img);
  }
  const coverText = el("div", "card-cover-text");
  coverText.appendChild(el("div", "card-title", card.title || ""));
  if (card.author) coverText.appendChild(el("div", "card-author", card.author));
  cover.appendChild(coverText);
  root.appendChild(cover);

  const body = el("div", "card-body");
  body.appendChild(tagChips(card.tags));
  if (card.appearance) body.appendChild(el("p", "appearance", card.appearance));
  const comment = el("p", "comment");
  comment.appendChild(renderRichText(card.comment));
  body.appendChild(comment);
  if (PLOT_URL_RE.test(card.url || "")) {
    const a = el("a", "read-link", "zetaで読む →");
    a.href = card.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    body.appendChild(a);
  }
  if (o.reportable) {
    const r = el("a", "report-link", "通報");
    r.href = "#/report/" + encodeURIComponent(card.id);
    body.appendChild(r);
  }
  root.appendChild(body);
  return root;
}

function miniCardElement(card, extra) {
  const root = el("div", "mini-card");
  if (validImage(card.image)) {
    const img = el("img", "mini-thumb");
    img.src = card.image;
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      const ph = el("div", "mini-thumb");
      img.replaceWith(ph);
    });
    root.appendChild(img);
  } else {
    root.appendChild(el("div", "mini-thumb"));
  }
  const main = el("div", "mini-main");
  const title = el("div", "mini-title", card.title || "");
  if (extra && extra.badge) {
    title.appendChild(document.createTextNode(" "));
    title.appendChild(extra.badge);
  }
  main.appendChild(title);
  if (card.author) main.appendChild(el("div", "mini-sub", card.author));
  if (extra && extra.sub) main.appendChild(el("div", "mini-sub", extra.sub));
  main.appendChild(tagChips(card.tags));
  if (extra && extra.full && card.appearance) {
    const appearance = el("div", "mini-comment full");
    appearance.appendChild(renderRichText(card.appearance));
    main.appendChild(appearance);
  }
  let appearanceEl = null;
  if (extra && extra.expandable && card.appearance) {
    appearanceEl = el("div", "mini-comment full");
    appearanceEl.appendChild(renderRichText(card.appearance));
    appearanceEl.hidden = true;
    main.appendChild(appearanceEl);
  }
  const comment = el("div", extra && extra.full ? "mini-comment full" : "mini-comment");
  comment.appendChild(renderRichText(card.comment));
  main.appendChild(comment);
  if (extra && (extra.expandable || extra.favorite)) {
    const row = el("div", "mini-actions");
    if (extra.expandable) {
      const toggle = el("button", "btn btn-ghost btn-sm", "紹介文を全文読む");
      toggle.type = "button";
      toggle.addEventListener("click", () => {
        const open = comment.classList.toggle("full");
        if (appearanceEl) appearanceEl.hidden = !open;
        toggle.textContent = open ? "閉じる" : "紹介文を全文読む";
      });
      row.appendChild(toggle);
    }
    if (extra.favorite && card.id) {
      const star = el("button", "btn btn-ghost btn-sm");
      star.type = "button";
      const paint = () => {
        star.textContent = isFavorite(card.id) ? "⭐ お気に入り済み" : "☆ お気に入り";
      };
      paint();
      star.addEventListener("click", () => {
        const on = toggleFavorite(card.id);
        paint();
        toast(on ? "お気に入りに追加したよ" : "お気に入りから外したよ");
      });
      row.appendChild(star);
    }
    main.appendChild(row);
  }
  if (PLOT_URL_RE.test(card.url || "")) {
    const a = el("a", "read-link", "zetaで読む →");
    a.href = card.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    main.appendChild(a);
  }
  if (extra && extra.actions) main.appendChild(extra.actions);
  root.appendChild(main);
  return root;
}

/* ---------------- 布教返しモーダル ---------------- */
function closeModal() { clear(modalRoot); }
async function maybeGiftModal(sourceCard, onDone) {
  let mine = state.myCardsCache;
  if (!mine) {
    try {
      mine = (await rpc("zet_my_cards", { p_offset: 0 })) || [];
      state.myCardsCache = mine;
    } catch { mine = []; }
  }
  const approved = mine.filter((c) => c.status === "approved");
  if (!approved.length) { onDone(); return; }

  const backdrop = el("div", "modal-backdrop");
  const modal = el("div", "modal");
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.appendChild(el("h2", null, "布教返しする？"));
  modal.appendChild(el("p", "lead",
    "気になったお礼に、自分のカードを1枚包んで贈れるよ。届くかどうかは分からない仕様だよ。送らなくても大丈夫。"));
  let sending = false;
  for (const gift of approved) {
    const btn = el("button", "gift-option");
    btn.type = "button";
    if (validImage(gift.image)) {
      const img = el("img", "mini-thumb");
      img.src = gift.image; img.alt = ""; img.referrerPolicy = "no-referrer";
      btn.appendChild(img);
    } else {
      btn.appendChild(el("div", "mini-thumb"));
    }
    const main = el("div", "mini-main");
    main.appendChild(el("div", "mini-title", gift.title));
    main.appendChild(tagChips(gift.tags));
    btn.appendChild(main);
    btn.addEventListener("click", async () => {
      if (sending) return;
      sending = true;
      try {
        await rpc("zet_send", { p_source: sourceCard.id, p_gift: gift.id });
        toast("包んで贈ったよ");
      } catch (e) {
        toast(e.message);
      }
      closeModal();
      onDone();
    });
    modal.appendChild(btn);
  }
  const skip = el("button", "btn btn-ghost btn-block", "送らずに次へ");
  skip.type = "button";
  skip.addEventListener("click", () => { closeModal(); onDone(); });
  modal.appendChild(skip);
  backdrop.appendChild(modal);
  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) { closeModal(); onDone(); }
  });
  clear(modalRoot);
  modalRoot.appendChild(backdrop);
}

/* ---------------- 開始・匿名サインイン ---------------- */
async function ensureSession() {
  const { data } = await sb.auth.getSession();
  const user = data && data.session ? data.session.user : null;
  if (user && user.is_anonymous) { state.user = user; return true; }
  if (user && !user.is_anonymous) {
    // 一般用ストレージに永続アカウントが残っていたら切り離す（一般RPCは匿名専用）。
    await sb.auth.signOut();
  }
  state.user = null;
  return false;
}

function startView() {
  tabbarEl.hidden = true;
  clear(appEl);
  const box = el("div", "state-box");
  const heart = ICON.heart(56, "#1b4332", "#1b4332");
  box.appendChild(heart);
  box.appendChild(el("h1", null, "ゼタップル"));
  box.appendChild(el("p", "lead",
    "人ではなく、物語とマッチする。匿名のおすすめカードを一枚ずつめくって、気になったら自分のカードを包んで贈ろう。登録もプロフィールもいらないよ。"));
  const tsBox = el("div", "turnstile-box");
  box.appendChild(tsBox);
  const btn = el("button", "btn btn-green btn-block", "はじめる");
  btn.type = "button";
  const ts = renderTurnstile(tsBox);
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "準備してるよ…";
    try {
      const options = ts.token ? { captchaToken: ts.token } : {};
      const { data, error } = await sb.auth.signInAnonymously({ options });
      if (error) throw error;
      state.user = data.user;
      tabbarEl.hidden = false;
      if (!localStorage.getItem(ONBOARD_KEY)) location.hash = "#/tutorial";
      else route();
    } catch {
      ts.reset();
      btn.disabled = false;
      btn.textContent = "はじめる";
      toast("はじめられなかったみたい。少し待って試してね。");
    }
  });
  box.appendChild(btn);
  box.appendChild(el("p", "small",
    "匿名アカウントはこのブラウザにだけ保存されるよ。ブラウザのデータを消すと、受信箱や履歴は戻ってこない。"));
  const links = el("div", "footer-links");
  const terms = el("a", null, "利用規約"); terms.href = "#/terms";
  const admin = el("a", null, "運営者ログイン"); admin.href = "#/admin";
  links.appendChild(terms); links.appendChild(admin);
  box.appendChild(links);
  appEl.appendChild(box);
}

/* ---------------- チュートリアル ---------------- */
function tutorialView() {
  clear(appEl);
  const steps = [
    { icon: () => ICON.heart(64, "#1b4332", "#1b4332"),
      title: "物語とマッチする",
      body: "ゼタップルは、zetaのプロット紹介カードを一枚ずつめくる場所だよ。人ではなく、物語と出会うためのマッチングだね。" },
    { icon: () => ICON.gift(64),
      title: "💖 気になる ／ 🎁 包み直す",
      body: "カードを右へスワイプ（または💖ボタン）で「気になる」。左へスワイプ（または🎁ボタン）は、捨てるんじゃなくて「誰かのために包み直す」だよ。真ん中の⭐はお気に入り。包み直したカードは直近5枚まで遡って変えられるよ。" },
    { icon: () => ICON.star(64, true),
      title: "布教返し",
      body: "気になったカードの持ち主に、自分の公開済みカードを1枚贈れるよ。これが布教返し。届いたかどうかは分からないし、返信もできない。ただ物語を贈り合うだけの場所だよ。まずは好きなタグを選んでみよう。" },
  ];
  let idx = 0;
  const box = el("div", "state-box");
  const iconBox = el("div");
  const title = el("h1");
  const body = el("p", "lead");
  const dots = el("p", "small");
  const next = el("button", "btn btn-green btn-block", "つぎへ");
  next.type = "button";
  const skip = el("button", "btn btn-ghost btn-block", "スキップ");
  skip.type = "button";
  const finish = () => {
    location.hash = localStorage.getItem(ONBOARD_KEY) ? "#/" : "#/setup";
  };
  const paint = () => {
    clear(iconBox);
    iconBox.appendChild(steps[idx].icon());
    title.textContent = steps[idx].title;
    body.textContent = steps[idx].body;
    dots.textContent = steps.map((_, i) => (i === idx ? "●" : "○")).join(" ");
    next.textContent = idx === steps.length - 1 ? "タグを選ぶ" : "つぎへ";
    skip.hidden = idx === steps.length - 1;
  };
  next.addEventListener("click", () => {
    if (idx < steps.length - 1) { idx += 1; paint(); } else finish();
  });
  skip.addEventListener("click", finish);
  box.appendChild(iconBox);
  box.appendChild(title);
  box.appendChild(body);
  box.appendChild(dots);
  box.appendChild(next);
  box.appendChild(skip);
  appEl.appendChild(box);
  paint();
}

/* ---------------- タグ設定（3状態） ---------------- */
function tagPreferenceEditor(tags, prefs) {
  const current = new Map();
  for (const t of prefs.liked || []) current.set(t, "like");
  for (const t of prefs.disliked || []) current.set(t, "dislike");
  const root = el("div");
  root.appendChild(el("p", "lead",
    "タグをタップすると「好き → 表示しない → どちらでもない」と切り替わるよ。表示しないタグを含むカードは出てこない。あとから設定で変えられるよ。"));
  for (const [category, names] of tagsByCategory(tags)) {
    const group = el("section", "tag-group");
    group.appendChild(el("h3", null, category));
    const choices = el("div", "tag-choices");
    for (const name of names) {
      const btn = el("button", "tag-choice");
      btn.type = "button";
      btn.dataset.state = current.get(name) || "neutral";
      const mark = el("span", "mark", "");
      const label = el("span", null, name);
      btn.appendChild(label); btn.appendChild(mark);
      const paint = () => {
        const s = btn.dataset.state;
        mark.textContent = s === "like" ? "♥" : s === "dislike" ? "×" : "−";
        btn.setAttribute("aria-label",
          name + "：" + (s === "like" ? "好き" : s === "dislike" ? "表示しない" : "どちらでもない"));
      };
      paint();
      btn.addEventListener("click", () => {
        const s = btn.dataset.state;
        btn.dataset.state = s === "neutral" ? "like" : s === "like" ? "dislike" : "neutral";
        paint();
      });
      btn.dataset.tag = name;
      choices.appendChild(btn);
    }
    group.appendChild(choices);
    root.appendChild(group);
  }
  root.collect = () => {
    const liked = [], disliked = [];
    root.querySelectorAll(".tag-choice").forEach((b) => {
      if (b.dataset.state === "like") liked.push(b.dataset.tag);
      else if (b.dataset.state === "dislike") disliked.push(b.dataset.tag);
    });
    return { liked, disliked };
  };
  return root;
}

async function setupView() {
  loadingView();
  try {
    const tags = await loadTags();
    const prefs = (await rpc("zet_get_preferences")) || { liked: [], disliked: [] };
    state.prefs = prefs;
    clear(appEl);
    appEl.appendChild(el("h1", null, "どんな物語が好き？"));
    const editor = tagPreferenceEditor(tags, prefs);
    appEl.appendChild(editor);
    const save = el("button", "btn btn-green btn-block", "この設定ではじめる");
    save.type = "button";
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        const p = editor.collect();
        await rpc("zet_preferences", { p_liked: p.liked, p_disliked: p.disliked });
        state.prefs = p;
        state.feedQueue = [];
        localStorage.setItem(ONBOARD_KEY, "1");
        location.hash = "#/";
      } catch (e) { toast(e.message); save.disabled = false; }
    });
    appEl.appendChild(save);
    const skip = el("button", "btn btn-ghost btn-block", "あとで決める");
    skip.type = "button";
    skip.style.marginTop = "10px";
    skip.addEventListener("click", () => {
      localStorage.setItem(ONBOARD_KEY, "1");
      location.hash = "#/";
    });
    appEl.appendChild(skip);
  } catch (e) { errorView(e.message, "#/setup"); }
}

/* ---------------- スワイプホーム ---------------- */
async function homeView() {
  if (!state.feedQueue.length) loadingView("カードを探してるよ…");
  let card;
  try {
    if (!state.feedQueue.length) {
      state.feedQueue = (await rpc("zet_feed_batch", { p_limit: 20 })) || [];
    }
    card = state.feedQueue.shift() || null;
  } catch (e) { errorView(e.message, "#/"); return; }
  clear(appEl);
  if (!card) {
    const box = el("div", "empty-box");
    box.appendChild(ICON.gift(54));
    box.appendChild(el("div", "big", "いま出せるカードがないみたい"));
    box.appendChild(el("p", "lead",
      "条件に合う新しいカードがまだないか、全部めくり終わったみたい。設定でタグを変えたり、包み直したカードを見直したり、自分のカードを登録してみてね。"));
    const mk = (hash, label, cls) => {
      const a = el("a", cls || "btn btn-ghost btn-sm", label);
      a.href = hash; a.style.margin = "4px";
      return a;
    };
    box.appendChild(mk("#/settings", "タグ設定を変える"));
    box.appendChild(mk("#/skips", "包み直しを見直す"));
    box.appendChild(mk("#/new", "カードを登録する", "btn btn-green btn-sm"));
    appEl.appendChild(box);
    return;
  }

  const deck = el("div", "deck");
  const cardEl = cardElement(card, { reportable: true });
  const stampLike = el("div", "stamp stamp-like");
  stampLike.appendChild(ICON.heart(42, "#1b4332", "#1b4332"));
  const stampGift = el("div", "stamp stamp-gift");
  stampGift.appendChild(ICON.gift(42));
  deck.appendChild(cardEl);
  deck.appendChild(stampLike);
  deck.appendChild(stampGift);
  appEl.appendChild(deck);

  let busy = false;
  async function judge(liked) {
    if (busy) return;
    busy = true;
    try {
      await rpc("zet_swipe", { p_id: card.id, p_liked: liked });
    } catch (e) {
      toast(e.message);
      busy = false;
      resetCard();
      return;
    }
    const finish = () => homeView();
    if (liked) await maybeGiftModal(card, finish);
    else finish();
  }
  function resetCard() {
    cardEl.style.transition = "transform .25s ease";
    cardEl.style.transform = "";
    stampLike.style.opacity = "0";
    stampGift.style.opacity = "0";
  }
  function flyOut(liked) {
    if (busy) return;
    const dir = liked ? 1 : -1;
    cardEl.style.transition = "transform .3s ease, opacity .3s ease";
    cardEl.style.transform = `translateX(${dir * 120}%) rotate(${dir * 10}deg)`;
    cardEl.style.opacity = "0";
    (liked ? stampLike : stampGift).style.opacity = "1";
    setTimeout(() => judge(liked), 220);
  }

  const actions = el("div", "swipe-actions");
  const giftBtn = el("button", "round-btn round-btn-lg");
  giftBtn.type = "button";
  giftBtn.setAttribute("aria-label", "誰かのために包み直す");
  giftBtn.appendChild(ICON.gift(34));
  giftBtn.addEventListener("click", () => flyOut(false));

  const favBtn = el("button", "round-btn round-btn-sm");
  favBtn.type = "button";
  favBtn.setAttribute("aria-label", "お気に入り");
  const paintFav = () => {
    clear(favBtn);
    favBtn.appendChild(ICON.star(27, isFavorite(card.id)));
    favBtn.classList.toggle("round-btn-fav-on", isFavorite(card.id));
  };
  paintFav();
  favBtn.addEventListener("click", () => {
    const on = toggleFavorite(card.id);
    paintFav();
    toast(on ? "お気に入りに保存したよ" : "お気に入りから外したよ");
  });

  const likeBtn = el("button", "round-btn round-btn-lg round-btn-like");
  likeBtn.type = "button";
  likeBtn.setAttribute("aria-label", "気になる");
  likeBtn.appendChild(ICON.heart(34, "#f3efff", "#f3efff"));
  likeBtn.addEventListener("click", () => flyOut(true));

  actions.appendChild(giftBtn);
  actions.appendChild(favBtn);
  actions.appendChild(likeBtn);
  appEl.appendChild(actions);

  const sub = el("div", "home-sub");
  const skips = el("a", null, "包み直したカードを見直す");
  skips.href = "#/skips";
  sub.appendChild(skips);
  appEl.appendChild(sub);

  /* ドラッグ（横スワイプ）。縦スクロールと混同しないよう横方向が勝った時だけ掴む。 */
  let startX = 0, startY = 0, dx = 0, dragging = false, decided = false;
  cardEl.addEventListener("pointerdown", (ev) => {
    if (busy || ev.target.closest("a")) return;
    startX = ev.clientX; startY = ev.clientY; dx = 0;
    dragging = true; decided = false;
    cardEl.style.transition = "none";
  });
  cardEl.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    const mx = ev.clientX - startX;
    const my = ev.clientY - startY;
    if (!decided) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      decided = true;
      if (Math.abs(my) > Math.abs(mx)) { dragging = false; resetCard(); return; }
      try { cardEl.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    }
    dx = mx;
    cardEl.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    stampLike.style.opacity = String(Math.max(0, Math.min(1, dx / 90)));
    stampGift.style.opacity = String(Math.max(0, Math.min(1, -dx / 90)));
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (dx > 90) flyOut(true);
    else if (dx < -90) flyOut(false);
    else resetCard();
    dx = 0;
  };
  cardEl.addEventListener("pointerup", endDrag);
  cardEl.addEventListener("pointercancel", endDrag);

  cardEl.tabIndex = 0;
  cardEl.setAttribute("aria-label", "カード。左右キーで判定できるよ");
  cardEl.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight") flyOut(true);
    else if (ev.key === "ArrowLeft") flyOut(false);
  });
}

/* ---------------- 包み直し（直近5件） ---------------- */
async function skipsView() {
  loadingView();
  try {
    const list = (await rpc("zet_recent_skips")) || [];
    clear(appEl);
    appEl.appendChild(el("h1", null, "包み直したカード"));
    appEl.appendChild(el("p", "lead",
      "直近5件まで見直せるよ。やっぱり気になったら「気になる」に変えられる。"));
    if (!list.length) {
      appEl.appendChild(el("div", "empty-box", "まだ包み直したカードはないよ。"));
      return;
    }
    const wrap = el("div", "list");
    for (const card of list) {
      const actions = el("div", "mini-actions");
      const like = el("button", "btn btn-green btn-sm", "やっぱり気になる");
      like.type = "button";
      like.addEventListener("click", async () => {
        like.disabled = true;
        try {
          await rpc("zet_swipe", { p_id: card.id, p_liked: true });
          await maybeGiftModal(card, () => skipsView());
        } catch (e) { toast(e.message); like.disabled = false; }
      });
      actions.appendChild(like);
      wrap.appendChild(miniCardElement(card, { actions }));
    }
    appEl.appendChild(wrap);
  } catch (e) { errorView(e.message, "#/skips"); }
}

/* ---------------- 受信箱・履歴・お気に入り ---------------- */
function pager(onMore) {
  const btn = el("button", "btn btn-ghost btn-block", "もっと見る");
  btn.type = "button";
  btn.style.marginTop = "14px";
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    const hasMore = await onMore();
    if (!hasMore) btn.remove();
    else btn.disabled = false;
  });
  return btn;
}

async function inboxView() {
  loadingView();
  let offset = 0;
  clear(appEl);
  appEl.appendChild(el("h1", null, "受信箱"));
  appEl.appendChild(el("p", "lead", "自分のカードへの布教返しが届く場所だよ。誰からかは分からない仕様だよ。"));
  const wrap = el("div", "list");
  appEl.appendChild(wrap);
  async function load() {
    const list = (await rpc("zet_inbox", { p_offset: offset })) || [];
    offset += list.length;
    for (const item of list) {
      const badge = item.read_at ? null : el("span", "badge badge-unread", "未読");
      const node = miniCardElement(item.gift, {
        badge, expandable: true, favorite: true,
        sub: "「" + (item.source_title || "") + "」への布教返し ・ " + fmtDate(item.created_at),
      });
      if (!item.read_at) {
        node.addEventListener("click", async () => {
          try {
            await rpc("zet_read", { p_id: item.id });
            if (badge) badge.remove();
          } catch { /* 既読失敗は表示を止めない */ }
        }, { once: true });
      }
      wrap.appendChild(node);
    }
    if (!list.length && offset === 0) {
      wrap.appendChild(el("div", "empty-box", "まだ何も届いてないよ。カードを登録して、誰かに気になってもらおう。"));
    }
    return list.length === 50;
  }
  try {
    if (await load()) appEl.appendChild(pager(load));
  } catch (e) { errorView(e.message, "#/inbox"); }
}

async function historyView() {
  loadingView();
  let offset = 0;
  clear(appEl);
  appEl.appendChild(el("h1", null, "気になる履歴"));
  const favLink = el("a", "btn btn-ghost btn-sm", "お気に入りを見る");
  favLink.href = "#/favorites";
  appEl.appendChild(favLink);
  const wrap = el("div", "list");
  appEl.appendChild(wrap);
  async function load() {
    const list = (await rpc("zet_history", { p_offset: offset })) || [];
    offset += list.length;
    for (const item of list) {
      wrap.appendChild(miniCardElement(item.card, { expandable: true, favorite: true }));
    }
    if (!list.length && offset === 0) {
      wrap.appendChild(el("div", "empty-box", "まだ気になったカードはないよ。"));
    }
    return list.length === 50;
  }
  try {
    if (await load()) appEl.appendChild(pager(load));
  } catch (e) { errorView(e.message, "#/history"); }
}

async function favoritesView() {
  loadingView();
  clear(appEl);
  appEl.appendChild(el("h1", null, "お気に入り"));
  appEl.appendChild(el("p", "lead", "この端末にだけ保存されてるよ。非公開になったカードは消えるよ。"));
  const wrap = el("div", "list");
  appEl.appendChild(wrap);
  const ids = getFavorites();
  if (!ids.length) {
    wrap.appendChild(el("div", "empty-box", "まだお気に入りはないよ。カードの星ボタンで保存できるよ。"));
    return;
  }
  let cards = null;
  try {
    cards = (await rpc("zet_cards", { p_ids: ids })) || [];
  } catch { cards = null; }
  if (!cards) {
    wrap.appendChild(el("div", "empty-box", "読み込めなかったみたい。少し待って試してね。"));
    return;
  }
  const byId = new Map(cards.map((c) => [c.id, c]));
  const alive = ids.filter((id) => byId.has(id));
  for (const id of alive) {
    const card = byId.get(id);
    const actions = el("div", "mini-actions");
    const remove = el("button", "btn btn-ghost btn-sm", "外す");
    remove.type = "button";
    remove.addEventListener("click", () => { toggleFavorite(id); favoritesView(); });
    actions.appendChild(remove);
    wrap.appendChild(miniCardElement(card, { actions, expandable: true }));
  }
  setFavorites(alive);
  if (!alive.length) wrap.appendChild(el("div", "empty-box", "表示できるお気に入りはないみたい。"));
}

/* ---------------- マイカード ---------------- */
const STATUS_LABEL = {
  pending: "審査中", approved: "公開中", rejected: "却下",
  withdrawn: "取り下げ済み", hidden: "非公開",
};
async function myCardsView() {
  loadingView();
  try {
    const list = (await rpc("zet_my_cards", { p_offset: 0 })) || [];
    state.myCardsCache = list;
    clear(appEl);
    appEl.appendChild(el("h1", null, "マイカード"));
    const add = el("a", "btn btn-green btn-sm", "新しいカードを登録");
    add.href = "#/new";
    appEl.appendChild(add);
    if (!list.length) {
      appEl.appendChild(el("div", "empty-box",
        "まだカードがないよ。好きなプロットを登録すると、誰かが気になってくれた時に布教返しを受け取れるよ。"));
      return;
    }
    const wrap = el("div", "list");
    for (const card of list) {
      const badge = el("span", "badge badge-" + card.status, STATUS_LABEL[card.status] || card.status);
      const actions = el("div", "mini-actions");
      if (["pending", "approved", "rejected"].includes(card.status)) {
        const edit = el("a", "btn btn-ghost btn-sm", "編集");
        edit.href = "#/edit/" + encodeURIComponent(card.id);
        actions.appendChild(edit);
      }
      if (card.status !== "withdrawn") {
        const withdraw = el("button", "btn btn-ghost btn-sm", "取り下げる");
        withdraw.type = "button";
        withdraw.addEventListener("click", async () => {
          if (!confirm("このカードを取り下げる？公開面から消えるよ。")) return;
          withdraw.disabled = true;
          try {
            await rpc("zet_withdraw", { p_id: card.id });
            toast("取り下げたよ");
            myCardsView();
          } catch (e) { toast(e.message); withdraw.disabled = false; }
        });
        actions.appendChild(withdraw);
      }
      const sub = card.status === "rejected" && card.reason
        ? "却下理由：" + card.reason
        : card.status === "pending" ? "運営の審査を待ってるよ"
        : card.status === "approved" ? "誰かのフィードに出てるよ" : "";
      wrap.appendChild(miniCardElement(card, { badge, sub, actions }));
    }
    appEl.appendChild(wrap);
  } catch (e) { errorView(e.message, "#/my"); }
}

/* ---------------- カード作成・編集 ---------------- */
const SHARE_URL_RE = /^https:\/\/(www\.)?zeta-ai\.io\/(ja|ko|en)\/plots\/[0-9a-fA-F-]{36}\/profile(\?share_id=[A-Za-z0-9_-]+)?$/;
async function cardFormView(editId) {
  loadingView();
  let existing = null;
  try {
    await loadTags();
    if (editId) {
      if (!state.myCardsCache) {
        state.myCardsCache = (await rpc("zet_my_cards", { p_offset: 0 })) || [];
      }
      existing = state.myCardsCache.find((c) => c.id === editId) || null;
      if (!existing) { errorView("編集できるカードが見つからないみたい。", "#/my"); return; }
    }
  } catch (e) { errorView(e.message, "#/my"); return; }

  clear(appEl);
  appEl.appendChild(el("h1", null, existing ? "カードを編集" : "カードを登録"));
  if (existing) {
    appEl.appendChild(el("p", "lead", "編集すると再審査になるよ。審査が通るまで公開面からは消えるよ。"));
  }
  const form = el("form");
  form.noValidate = true;
  let imageUrl = existing && validImage(existing.image) ? existing.image : "";

  function field(labelText, hint) {
    const f = el("div", "field");
    const label = el("label", null, labelText);
    if (hint) label.appendChild(el("span", "hint", hint));
    f.appendChild(label);
    form.appendChild(f);
    return f;
  }

  /* URL + OGP画像取得 */
  const urlField = field("Zetaの共有URL", "プロットの共有リンクを貼ってね");
  const urlRow = el("div", "url-row");
  const urlInput = el("input", "input");
  urlInput.type = "url";
  urlInput.placeholder = "https://zeta-ai.io/ja/plots/…/profile?share_id=…";
  urlInput.value = existing ? existing.url : "";
  urlInput.required = true;
  const fetchBtn = el("button", "btn btn-ghost btn-sm", "画像を取得");
  fetchBtn.type = "button";
  urlRow.appendChild(urlInput);
  urlRow.appendChild(fetchBtn);
  urlField.appendChild(urlRow);
  const previewWrap = el("div");
  urlField.appendChild(previewWrap);
  function paintPreview() {
    clear(previewWrap);
    if (validImage(imageUrl)) {
      const img = el("img", "preview-img");
      img.src = imageUrl; img.alt = "カバー画像プレビュー"; img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => img.remove());
      previewWrap.appendChild(img);
    }
  }
  paintPreview();
  fetchBtn.addEventListener("click", async () => {
    const url = urlInput.value.trim();
    if (!SHARE_URL_RE.test(url)) { toast("共有URLの形式を確認してね"); return; }
    fetchBtn.disabled = true;
    fetchBtn.textContent = "取得中…";
    try {
      const { data, error } = await sb.functions.invoke("fetch-ogp", { body: { url } });
      if (error) throw error;
      imageUrl = data && validImage(data.image_url) ? data.image_url : "";
      paintPreview();
      toast(imageUrl ? "カバー画像を取得したよ" : "カバー画像は見つからなかったよ。画像なしでも登録できるよ");
    } catch {
      imageUrl = "";
      paintPreview();
      toast("画像を取得できなかったよ。画像なしでも登録できるよ");
    }
    fetchBtn.disabled = false;
    fetchBtn.textContent = "画像を取得";
  });

  const titleField = field("プロット名");
  const titleInput = el("input", "input");
  titleInput.maxLength = 120;
  titleInput.value = existing ? existing.title : "";
  titleInput.required = true;
  titleField.appendChild(titleInput);

  const authorField = field("作者名", "任意");
  const authorInput = el("input", "input");
  authorInput.maxLength = 120;
  authorInput.value = existing ? existing.author || "" : "";
  authorField.appendChild(authorInput);

  function countedTextarea(labelText, hint, value) {
    const f = field(labelText, hint);
    const ta = el("textarea", "input");
    ta.maxLength = 500;
    ta.value = value || "";
    const counter = el("div", "counter", ta.value.length + " / 500");
    ta.addEventListener("input", () => { counter.textContent = ta.value.length + " / 500"; });
    f.appendChild(ta);
    f.appendChild(counter);
    return ta;
  }
  const appearanceInput = countedTextarea("見た目の説明", "任意・500字まで",
    existing ? existing.appearance : "");
  const commentInput = countedTextarea("好きなところ", "500字まで",
    existing ? existing.comment : "");

  /* タグ選択（1〜12個） */
  const tagField = field("タグ", "1〜12個");
  const selected = new Set(existing ? existing.tags || [] : []);
  const tagCount = el("div", "counter", selected.size + " / 12");
  for (const [category, names] of tagsByCategory(state.tags)) {
    const group = el("section", "tag-group");
    group.appendChild(el("h3", null, category));
    const choices = el("div", "tag-choices");
    for (const name of names) {
      const btn = el("button", "tag-pick", name);
      btn.type = "button";
      btn.setAttribute("aria-pressed", selected.has(name) ? "true" : "false");
      btn.addEventListener("click", () => {
        if (selected.has(name)) selected.delete(name);
        else {
          if (selected.size >= 12) { toast("タグは12個までだよ"); return; }
          selected.add(name);
        }
        btn.setAttribute("aria-pressed", selected.has(name) ? "true" : "false");
        tagCount.textContent = selected.size + " / 12";
      });
      choices.appendChild(btn);
    }
    group.appendChild(choices);
    tagField.appendChild(group);
  }
  tagField.appendChild(tagCount);

  const submit = el("button", "btn btn-green btn-block",
    existing ? "編集して再審査に出す" : "審査に出す");
  submit.type = "submit";
  form.appendChild(submit);
  form.appendChild(el("p", "small",
    "露骨な性的描写、個人情報、誹謗中傷、無関係な宣伝は禁止だよ。審査に通ったカードだけが他の人に表示されるよ。"));

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const url = urlInput.value.trim();
    if (!SHARE_URL_RE.test(url)) { toast("共有URLの形式を確認してね"); return; }
    if (!titleInput.value.trim()) { toast("プロット名を入れてね"); return; }
    if (!commentInput.value.trim()) { toast("好きなところを書いてね"); return; }
    if (selected.size < 1) { toast("タグを1つ以上選んでね"); return; }
    submit.disabled = true;
    const args = {
      p_id: existing ? existing.id : null,
      p_url: url,
      p_title: titleInput.value.trim(),
      p_author: authorInput.value.trim(),
      p_appearance: appearanceInput.value.trim(),
      p_comment: commentInput.value.trim(),
      p_tags: Array.from(selected),
      p_image: imageUrl || "",
    };
    try {
      try {
        await rpc("zet_save_card", args);
      } catch (e) {
        /* v0.3マイグレーション未適用環境では旧シグネチャで再試行する。 */
        if (e.code === "PGRST202") {
          const legacy = Object.assign({}, args);
          delete legacy.p_image;
          await rpc("zet_save_card", legacy);
        } else throw e;
      }
      state.myCardsCache = null;
      toast("審査に出したよ");
      location.hash = "#/my";
    } catch (e) {
      toast(e.message);
      submit.disabled = false;
    }
  });
  appEl.appendChild(form);
}

/* ---------------- 設定・通報・規約 ---------------- */
async function settingsView() {
  loadingView();
  try {
    const tags = await loadTags();
    const prefs = (await rpc("zet_get_preferences")) || { liked: [], disliked: [] };
    state.prefs = prefs;
    clear(appEl);
    appEl.appendChild(el("h1", null, "設定"));
    appEl.appendChild(el("h2", null, "タグの好み"));
    const editor = tagPreferenceEditor(tags, prefs);
    appEl.appendChild(editor);
    const save = el("button", "btn btn-green btn-block", "保存する");
    save.type = "button";
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        const p = editor.collect();
        await rpc("zet_preferences", { p_liked: p.liked, p_disliked: p.disliked });
        state.prefs = p;
        state.feedQueue = [];
        toast("保存したよ");
      } catch (e) { toast(e.message); }
      save.disabled = false;
    });
    appEl.appendChild(save);

    appEl.appendChild(el("h2", null, "その他"));
    const links = el("div", "list");
    const mkLink = (hash, label) => {
      const a = el("a", "btn btn-ghost btn-block", label);
      a.href = hash;
      return a;
    };
    links.appendChild(mkLink("#/favorites", "お気に入り"));
    links.appendChild(mkLink("#/skips", "包み直したカード"));
    links.appendChild(mkLink("#/tutorial", "あそびかた"));
    links.appendChild(mkLink("#/terms", "利用規約・プライバシー"));
    links.appendChild(mkLink("#/admin", "運営者ログイン"));
    appEl.appendChild(links);
    appEl.appendChild(el("p", "small",
      "匿名アカウントはこのブラウザにだけ保存されるよ。ブラウザのデータを消したり機種変更したりすると、受信箱・履歴・マイカードの所有権は戻ってこない。承認済みカード自体は残るよ。"));
  } catch (e) { errorView(e.message, "#/settings"); }
}

const REPORT_REASONS = ["タグ不足", "不適切", "誹謗中傷", "無断転載", "リンク不備", "その他"];
async function reportView(cardId) {
  clear(appEl);
  appEl.appendChild(el("h1", null, "通報"));
  appEl.appendChild(el("p", "lead", "通報の内容は運営だけが見られるよ。相手に伝わることはないよ。"));
  const form = el("form");
  const reasonField = el("div", "field");
  reasonField.appendChild(el("label", null, "理由"));
  const select = el("select", "input");
  for (const r of REPORT_REASONS) {
    const opt = el("option", null, r);
    opt.value = r;
    select.appendChild(opt);
  }
  reasonField.appendChild(select);
  form.appendChild(reasonField);
  const detailField = el("div", "field");
  detailField.appendChild(el("label", null, "補足（任意・500字まで）"));
  const detail = el("textarea", "input");
  detail.maxLength = 500;
  detailField.appendChild(detail);
  form.appendChild(detailField);
  const submit = el("button", "btn btn-green btn-block", "通報する");
  submit.type = "submit";
  form.appendChild(submit);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    submit.disabled = true;
    try {
      await rpc("zet_report", { p_id: cardId, p_reason: select.value, p_detail: detail.value.trim() });
      toast("通報を受け付けたよ");
      location.hash = "#/";
    } catch (e) { toast(e.message); submit.disabled = false; }
  });
  appEl.appendChild(form);
}

function termsView() {
  clear(appEl);
  const wrap = el("div", "terms");
  wrap.appendChild(el("h1", null, "利用規約・プライバシー"));
  wrap.appendChild(el("div", "notice-box",
    "ゼタップルは非公式・非営利のファンサービスです。Zeta公式とは関係ありません。"));
  const sections = [["1. このサービスについて", "「ゼタップル」（以下「本サービス」）は、Zeta（zeta-ai.io）で公開されているプロットを紹介し合うための、非公式・非営利のファンサービスです。\n本サービスはZetaの運営会社とは一切関係がなく、公式サービスではありません。\n本サービス上で紹介されるプロット・カバー画像等の権利は、それぞれの作者および権利者に帰属します。"], ["2. 利用条件", "本サービスは、利用登録なしで匿名のまま利用できます。アカウントはブラウザ内に保存され、ブラウザのデータを削除すると復元できません。\n本サービスは14歳以上の方を対象としています。\n本サービス自体には露骨な性的描写を掲載しません。紹介先のプロットの内容は各作者の責任によるもので、本サービスはその内容を保証しません。"], ["3. カードの投稿", "投稿できるのは、Zetaの公式共有URLを持つプロットの紹介カードです。自分の作品の紹介（自薦）も、他の方の作品の紹介（他薦）もできます。\n紹介文は自分の言葉で書いてください。作品本文の無断転載は禁止します。引用する場合は、出典が分かる形で必要最小限にしてください。\nカバー画像は、紹介先ページのOGP画像をリンク表示します。画像ファイル自体を本サービスに保存・再配布することはありません。\n投稿されたカードは、運営の審査を経て公開されます。審査基準に合わないカードは公開されません。編集したカードは再審査となります。\n1日に投稿・編集できるカードは10件までです。"], ["4. 禁止事項", "露骨な性的描写を含む紹介文の投稿\n個人情報（住所、電話番号、非公開のアカウント情報等）の投稿\n作者・他の利用者への誹謗中傷、嫌がらせ\n作品本文・画像の無断転載\n本サービスと無関係な宣伝、勧誘、スパム\n本サービスの仕組みを悪用する行為（大量投稿、審査回避、他人のアカウントのなりすまし等）\n法令または公序良俗に反する行為"], ["5. 布教返しと受信箱", "カードに「気になる」を付けた相手へ、自分の公開済みカードを1枚送ることができます（布教返し）。返信やメッセージのやり取りはできません。\n送ったカードが相手に表示されたかどうかは分かりません。相手が表示を希望しないタグを含むカードは、相手には表示されません。\n1日に送れる布教返しは30件までです。"], ["6. 運営による対応", "運営は、規約に反するカードを非公開にし、投稿を制限することができます。\nカードへの通報は、各カードの通報機能から受け付けます。1日に10件まで通報できます。\n作者ご本人からの削除申立ては受け付けていません。ただし、権利侵害等が明らかなカードは、通報または運営の判断により非公開にすることがあります。\n運営は、予告なく本サービスの内容を変更・停止することがあります。本サービスは無料で提供され、継続的な提供を保証しません。"], ["7. 免責", "本サービスの利用により生じた損害について、運営は責任を負いません。\n紹介先のプロットや外部サイトの内容について、運営は責任を負いません。\n匿名アカウントの消失（ブラウザデータの削除等）により失われた履歴・カードの管理権限は復元できません。"], ["8. プライバシーについて", "本サービスは、利用者の氏名・メールアドレス等の個人情報を収集しません（管理者アカウントを除く）。\n保存されるのは、匿名アカウントID、タグの好み、投稿カード、スワイプ履歴、布教返しの送受信記録、通報内容です。これらはサービスの提供と審査・運営のためにのみ使用します。\n他の利用者に、あなたのアカウントIDが表示されることはありません。ただし運営は、不正対応のために内部IDを確認できます。\nアクセス解析・広告のための第三者トラッキングは行いません。\nデータはSupabase（データベース）およびGitHub Pages（サイト配信）上で処理されます。\n通報・審査記録・却下または取り下げられたカード・長期間利用のない匿名アカウント等のデータは、原則として1か月を目安に削除します。公開中のカードは、公開が続く間保存されます。"], ["9. 規約の変更", "本規約は、必要に応じて変更することがあります。重要な変更は本サービス上で告知します。\n運営: おしまいだらけ"]];
  for (const [title, body] of sections) {
    wrap.appendChild(el("h2", null, title));
    wrap.appendChild(el("p", null, body)).style.whiteSpace = "pre-wrap";
  }
  appEl.appendChild(wrap);
}

/* ---------------- 管理画面 ---------------- */
async function adminView() {
  tabbarEl.hidden = true;
  const client = getAdminSb();
  const { data } = await client.auth.getSession();
  const user = data && data.session ? data.session.user : null;
  if (!user || user.is_anonymous) { adminLoginView(client); return; }
  let stats;
  try {
    stats = await rpc("zet_admin_stats", {}, client);
  } catch {
    await client.auth.signOut();
    adminLoginView(client, "管理者アカウントではないみたい。");
    return;
  }
  adminPanelView(client, stats);
}

function adminLoginView(client, message) {
  clear(appEl);
  appEl.appendChild(el("h1", null, "運営者ログイン"));
  appEl.appendChild(el("p", "lead", "審査画面は運営者だけが使えるよ。セッションはこのタブを閉じると消えるよ。"));
  if (message) appEl.appendChild(el("div", "error-box", message));
  const form = el("form");
  const emailField = el("div", "field");
  emailField.appendChild(el("label", null, "メールアドレス"));
  const email = el("input", "input");
  email.type = "email"; email.autocomplete = "username"; email.required = true;
  emailField.appendChild(email);
  form.appendChild(emailField);
  const passField = el("div", "field");
  passField.appendChild(el("label", null, "パスワード"));
  const pass = el("input", "input");
  pass.type = "password"; pass.autocomplete = "current-password"; pass.required = true;
  passField.appendChild(pass);
  form.appendChild(passField);
  const tsBox = el("div", "turnstile-box");
  form.appendChild(tsBox);
  const ts = renderTurnstile(tsBox);
  const submit = el("button", "btn btn-green btn-block", "ログイン");
  submit.type = "submit";
  form.appendChild(submit);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    submit.disabled = true;
    try {
      const options = ts.token ? { captchaToken: ts.token } : {};
      const { error } = await client.auth.signInWithPassword({
        email: email.value.trim(), password: pass.value, options,
      });
      if (error) throw error;
      adminView();
    } catch {
      ts.reset();
      toast("ログインできなかったみたい。");
      submit.disabled = false;
    }
  });
  appEl.appendChild(form);
  const back = el("a", "btn btn-ghost btn-block", "トップへ戻る");
  back.href = "#/";
  back.style.marginTop = "12px";
  appEl.appendChild(back);
}

function adminPanelView(client, stats) {
  clear(appEl);
  appEl.appendChild(el("h1", null, "審査画面"));
  const content = el("div");
  const tabs = el("div", "admin-tabs");
  const tabDefs = [
    ["pending", "審査待ち"],
    ["approved", "公開中"],
    ["reports", "通報"],
    ["settings", "統計・設定"],
  ];
  const tabBtns = {};
  for (const [key, label] of tabDefs) {
    const b = el("button", "admin-tab", label);
    b.type = "button";
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => selectTab(key));
    tabBtns[key] = b;
    tabs.appendChild(b);
  }
  appEl.appendChild(tabs);
  appEl.appendChild(content);
  const logout = el("button", "btn btn-ghost btn-block", "ログアウト");
  logout.type = "button";
  logout.style.marginTop = "18px";
  logout.addEventListener("click", async () => {
    await client.auth.signOut();
    location.hash = "#/";
  });
  appEl.appendChild(logout);

  async function selectTab(key) {
    for (const k of Object.keys(tabBtns)) {
      tabBtns[k].setAttribute("aria-pressed", k === key ? "true" : "false");
    }
    clear(content);
    content.appendChild(el("div", "state-box", "読み込んでるよ…"));
    try {
      if (key === "reports") await adminReports(client, content);
      else if (key === "settings") await adminSettings(client, content);
      else await adminCardList(client, content, key, () => selectTab(key));
    } catch (e) {
      clear(content);
      content.appendChild(el("div", "error-box", e.message));
    }
  }
  selectTab("pending");
}

async function adminCardList(client, content, status, refresh) {
  const list = (await rpc("zet_admin_list", { p_status: status, p_offset: 0 }, client)) || [];
  clear(content);
  if (!list.length) {
    content.appendChild(el("div", "empty-box", "対象のカードはないよ。"));
    return;
  }
  const wrap = el("div", "list");
  const checks = [];
  if (status === "pending") {
    const bar = el("div", "mini-actions");
    const all = el("button", "btn btn-ghost btn-sm", "すべて選択");
    all.type = "button";
    all.addEventListener("click", () => {
      const target = checks.some((c) => !c.box.checked);
      for (const c of checks) c.box.checked = target;
      updateBulk();
    });
    const bulk = el("button", "btn btn-green btn-sm", "選択したカードを一括承認");
    bulk.type = "button";
    bulk.disabled = true;
    const updateBulk = () => {
      const n = checks.filter((c) => c.box.checked).length;
      bulk.disabled = n === 0;
      bulk.textContent = n ? `選択した${n}件を一括承認` : "選択したカードを一括承認";
    };
    bulk.addEventListener("click", async () => {
      const selected = checks.filter((c) => c.box.checked);
      if (!selected.length) return;
      bulk.disabled = true;
      let done = 0;
      for (const c of selected) {
        try {
          await rpc("zet_admin_moderate", {
            p_id: c.row.id, p_revision: c.row.revision,
            p_status: "approved", p_reason: "",
          }, client);
          done++;
        } catch { /* 失敗分は残して再読み込みで確認 */ }
      }
      toast(done === selected.length
        ? `${done}件を承認したよ`
        : `${done}件承認、${selected.length - done}件は失敗したよ`);
      refresh();
    });
    bar.appendChild(all);
    bar.appendChild(bulk);
    wrap.appendChild(bar);
    wrap.dataset.updateBulk = "1";
    wrap._updateBulk = updateBulk;
  }
  for (const row of list) {
    const card = {
      id: row.id, url: row.url, title: row.title, author: row.author,
      appearance: row.appearance, comment: row.comment, tags: row.tags,
      image: row.image_url || "",
    };
    const actions = el("div", "mini-actions");
    const reasonInput = el("input", "input");
    reasonInput.placeholder = "却下理由（却下時）";
    reasonInput.maxLength = 500;
    const moderate = async (next, btn) => {
      btn.disabled = true;
      try {
        await rpc("zet_admin_moderate", {
          p_id: row.id, p_revision: row.revision, p_status: next,
          p_reason: next === "rejected" ? reasonInput.value.trim() : "",
        }, client);
        toast("更新したよ");
        refresh();
      } catch (e) { toast(e.message); btn.disabled = false; }
    };
    if (status === "pending") {
      const label = el("label", "check-label");
      const box = el("input");
      box.type = "checkbox";
      box.addEventListener("change", () => wrap._updateBulk && wrap._updateBulk());
      label.appendChild(box);
      label.appendChild(document.createTextNode(" 一括承認に含める"));
      actions.appendChild(label);
      checks.push({ row, box });
      const approve = el("button", "btn btn-green btn-sm", "承認");
      approve.type = "button";
      approve.addEventListener("click", () => moderate("approved", approve));
      actions.appendChild(approve);
      const reject = el("button", "btn btn-ghost btn-sm", "却下");
      reject.type = "button";
      reject.addEventListener("click", () => moderate("rejected", reject));
      actions.appendChild(reject);
    }
    if (status !== "hidden") {
      const hide = el("button", "btn btn-ghost btn-sm", "非公開");
      hide.type = "button";
      hide.addEventListener("click", () => moderate("hidden", hide));
      actions.appendChild(hide);
    }
    const node = miniCardElement(card, {
      badge: el("span", "badge badge-" + row.status, STATUS_LABEL[row.status] || row.status),
      sub: "登録 " + fmtDate(row.created_at) + " ・ revision " + row.revision,
      actions, full: true,
    });
    if (status === "pending") {
      const main = node.querySelector(".mini-main");
      if (main) main.appendChild(reasonInput);
    }
    wrap.appendChild(node);
  }
  content.appendChild(wrap);
}

async function adminReports(client, content) {
  const list = (await rpc("zet_admin_reports", { p_offset: 0 }, client)) || [];
  clear(content);
  if (!list.length) {
    content.appendChild(el("div", "empty-box", "未処理の通報はないよ。"));
    return;
  }
  const wrap = el("div", "list");
  for (const rep of list) {
    const box = el("div", "mini-card");
    const main = el("div", "mini-main");
    main.appendChild(el("div", "mini-title", rep.reason));
    main.appendChild(el("div", "mini-sub", fmtDate(rep.created_at)));
    if (rep.detail) main.appendChild(el("div", "mini-comment", rep.detail));
    const actions = el("div", "mini-actions");
    const resolve = el("button", "btn btn-green btn-sm", "処理済みにする");
    resolve.type = "button";
    resolve.addEventListener("click", async () => {
      resolve.disabled = true;
      try {
        await rpc("zet_admin_resolve", { p_id: rep.id }, client);
        toast("処理済みにしたよ");
        adminReports(client, content);
      } catch (e) { toast(e.message); resolve.disabled = false; }
    });
    actions.appendChild(resolve);
    const block = el("button", "btn btn-ghost btn-sm", "通報者を制限");
    block.type = "button";
    block.addEventListener("click", async () => {
      if (!confirm("この通報者の投稿・送信・通報を制限する？")) return;
      block.disabled = true;
      try {
        await rpc("zet_admin_block", { p_uid: rep.reporter, p_block: true }, client);
        toast("制限したよ");
      } catch (e) { toast(e.message); }
      block.disabled = false;
    });
    actions.appendChild(block);
    main.appendChild(actions);
    box.appendChild(main);
    wrap.appendChild(box);
  }
  content.appendChild(wrap);
}

async function adminSettings(client, content) {
  const stats = await rpc("zet_admin_stats", {}, client);
  clear(content);
  const grid = el("div", "stats-grid");
  const stat = (num, label) => {
    const b = el("div", "stat-box");
    b.appendChild(el("div", "stat-num", String(num != null ? num : "-")));
    b.appendChild(el("div", "stat-label", label));
    return b;
  };
  grid.appendChild(stat(stats.users, "ユーザー"));
  grid.appendChild(stat(stats.pending, "審査待ち"));
  grid.appendChild(stat(stats.approved, "公開中"));
  grid.appendChild(stat(stats.reports, "未処理通報"));
  content.appendChild(grid);

  function switchRow(label, initial, onChange) {
    const row = el("div", "switch-row");
    row.appendChild(el("span", null, label));
    const btn = el("button", "btn btn-sm " + (initial ? "btn-green" : "btn-ghost"),
      initial ? "ON" : "OFF");
    btn.type = "button";
    let value = !!initial;
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await onChange(!value);
        value = !value;
        btn.textContent = value ? "ON" : "OFF";
        btn.className = "btn btn-sm " + (value ? "btn-green" : "btn-ghost");
        toast("更新したよ");
      } catch (e) { toast(e.message); }
      btn.disabled = false;
    });
    row.appendChild(btn);
    return row;
  }
  content.appendChild(switchRow("投稿・送信・通報の受付", stats.accepting, async (v) => {
    await rpc("zet_admin_pause", { p_accepting: v }, client);
  }));
  content.appendChild(switchRow("カバー画像の表示", stats.show_images !== false, async (v) => {
    await rpc("zet_admin_images", { p_show: v }, client);
  }));
  content.appendChild(el("p", "small",
    "カバー画像の表示スイッチは v0.3 マイグレーション適用後に使えるよ。受付を止めても閲覧はできるよ。"));
}

/* ---------------- ルーティング ---------------- */
const TAB_DEFS = [
  ["home", "ホーム", ICON.home],
  ["inbox", "受信箱", ICON.inbox],
  ["my", "マイカード", ICON.cards],
  ["history", "履歴", ICON.history],
  ["settings", "設定", ICON.gear],
];
function paintTabbar(active) {
  tabbarEl.querySelectorAll(".tab").forEach((a) => {
    const def = TAB_DEFS.find((d) => d[0] === a.dataset.route);
    if (!def) return;
    clear(a);
    a.appendChild(def[2](24, "currentColor"));
    a.appendChild(el("span", null, def[1]));
    a.classList.toggle("active", def[0] === active);
  });
}

async function route() {
  const hash = location.hash || "#/";
  const path = hash.replace(/^#/, "");
  const parts = path.split("/").filter(Boolean);
  const head = parts[0] || "";

  if (head === "admin") { await adminView(); return; }
  if (head === "terms") {
    tabbarEl.hidden = !state.user;
    paintTabbar("");
    termsView();
    return;
  }
  if (!state.user) {
    const ok = await ensureSession();
    if (!ok) { startView(); return; }
  }
  tabbarEl.hidden = false;
  window.scrollTo(0, 0);
  switch (head) {
    case "": paintTabbar("home"); await homeView(); break;
    case "setup": paintTabbar(""); await setupView(); break;
    case "tutorial": paintTabbar(""); tutorialView(); break;
    case "skips": paintTabbar("home"); await skipsView(); break;
    case "inbox": paintTabbar("inbox"); await inboxView(); break;
    case "history": paintTabbar("history"); await historyView(); break;
    case "favorites": paintTabbar("history"); await favoritesView(); break;
    case "my": paintTabbar("my"); await myCardsView(); break;
    case "new": paintTabbar("my"); await cardFormView(null); break;
    case "edit": paintTabbar("my"); await cardFormView(decodeURIComponent(parts[1] || "")); break;
    case "settings": paintTabbar("settings"); await settingsView(); break;
    case "report": paintTabbar("home"); await reportView(decodeURIComponent(parts[1] || "")); break;
    default: paintTabbar("home"); await homeView(); break;
  }
}

window.addEventListener("hashchange", () => { route(); });
(async function init() {
  paintTabbar("home");
  await route();
})();
