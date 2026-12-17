/* Sayt uchun AI chat-bot oynasi. Kutubxonasiz, sof JavaScript.
 *
 * Ulash:
 *   <script src="/chat-widget.js" data-site="lojuvard" data-accent="#17307a" data-title="Lojuvard yordamchisi" defer></script>
 *
 * Worker manzilini (chat-worker/README.md ga qarang) quyidagi ENDPOINT ga yozing,
 * yoki script tegida data-endpoint="..." bilan bering.
 */
(() => {
  const ENDPOINT = ''; // masalan: 'https://sanjar-chat.<sizning-nomingiz>.workers.dev/chat'

  const me = document.currentScript;
  const cfg = {
    site: me?.dataset.site || 'lojuvard',
    endpoint: me?.dataset.endpoint || ENDPOINT,
    accent: me?.dataset.accent || '#1240e0',
    title: me?.dataset.title || 'Yordamchi',
    hello: me?.dataset.hello || "Salom! Savolingiz bo'lsa, yozing.",
    chips: (me?.dataset.chips || '').split('|').map(s => s.trim()).filter(Boolean),
  };
  const KEY = 'chat:' + cfg.site;
  const MAX = 1000;

  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { history = []; }
  if (!Array.isArray(history)) history = [];
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-30))); } catch {} };

  const css = `
.cw{--cw-a:${cfg.accent};--cw-bg:light-dark(#fff,#111733);--cw-ink:light-dark(#101a3d,#eef2ff);--cw-mute:light-dark(#5a6280,#a7b0d4);--cw-soft:light-dark(#f1f4fa,#1a2247);--cw-line:light-dark(#e0e5f0,#2a3463);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--cw-ink)}
.cw *{box-sizing:border-box}
.cw-fab{position:fixed;right:20px;bottom:20px;z-index:15;width:60px;height:60px;border-radius:50%;border:0;background:var(--cw-a);color:#fff;cursor:pointer;display:grid;place-items:center;box-shadow:0 0 0 3px #fff,0 12px 30px -8px rgba(0,0,0,.45);transition:transform .15s}
.cw-fab:hover{transform:scale(1.06)}.cw-fab svg{width:28px;height:28px}
.cw-fab:focus-visible,.cw button:focus-visible,.cw textarea:focus-visible{outline:3px solid #e0a526;outline-offset:2px}
.cw-panel{position:fixed;right:20px;bottom:92px;z-index:16;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100dvh - 120px));background:var(--cw-bg);border:1px solid var(--cw-line);border-radius:20px;box-shadow:0 30px 70px -20px rgba(0,0,0,.45);display:flex;flex-direction:column;overflow:hidden}
.cw-panel[hidden]{display:none}
.cw-head{background:var(--cw-a);color:#fff;padding:14px 14px 14px 18px;display:flex;align-items:center;gap:10px}
.cw-head b{font-size:16px;display:block}.cw-head small{opacity:.85;font-size:12px}
.cw-head div{margin-right:auto}
.cw-head button{width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:20px;cursor:pointer;flex:none}
.cw-log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
.cw-m{max-width:86%;padding:10px 14px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere}
.cw-m.u{align-self:flex-end;background:var(--cw-a);color:#fff;border-bottom-right-radius:4px}
.cw-m.b{align-self:flex-start;background:var(--cw-soft);border-bottom-left-radius:4px}
.cw-m.e{align-self:center;background:transparent;color:#c2410c;font-size:13px;text-align:center}
.cw-dots{display:inline-flex;gap:4px}.cw-dots i{width:7px;height:7px;border-radius:50%;background:var(--cw-mute);animation:cw 1s infinite ease-in-out}
.cw-dots i:nth-child(2){animation-delay:.15s}.cw-dots i:nth-child(3){animation-delay:.3s}
@keyframes cw{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@media (prefers-reduced-motion:reduce){.cw-dots i{animation:none}.cw-fab{transition:none}}
.cw-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px}
.cw-chips button{border:1px solid var(--cw-line);background:var(--cw-bg);color:var(--cw-ink);border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}
.cw-chips button:hover{border-color:var(--cw-a)}
.cw-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--cw-line);align-items:flex-end}
.cw-form textarea{flex:1;resize:none;min-height:44px;max-height:120px;padding:11px 12px;border-radius:12px;border:1.5px solid var(--cw-line);background:var(--cw-bg);color:var(--cw-ink);font:inherit}
.cw-form textarea:focus{border-color:var(--cw-a);outline:none}
.cw-form button{width:44px;height:44px;border-radius:12px;border:0;background:var(--cw-a);color:#fff;cursor:pointer;display:grid;place-items:center;flex:none}
.cw-form button[disabled]{opacity:.45;cursor:not-allowed}.cw-form svg{width:20px;height:20px}
.cw-note{font-size:11px;color:var(--cw-mute);text-align:center;padding:0 12px 8px}
@media (max-width:480px){.cw-panel{right:12px;bottom:84px}.cw-fab{right:12px;bottom:12px}}`;

  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else n.setAttribute(k, v);
    }
    for (const c of kids) n.append(c);
    return n;
  };

  const ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function mount() {
    document.head.append(el('style', { text: css }));
    const root = el('div', { class: 'cw' });
    const fab = el('button', { class: 'cw-fab', type: 'button', 'aria-label': cfg.title + ' chatini ochish', 'aria-expanded': 'false', 'aria-controls': 'cw-panel', html: ICON_CHAT });
    const close = el('button', { type: 'button', 'aria-label': 'Yopish', text: '×' });
    const log = el('div', { class: 'cw-log', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions' });
    const chips = el('div', { class: 'cw-chips' });
    const input = el('textarea', { rows: '1', maxlength: String(MAX), placeholder: 'Savolingizni yozing…', 'aria-label': 'Xabar' });
    const send = el('button', { type: 'submit', 'aria-label': 'Yuborish', html: ICON_SEND });
    const form = el('form', { class: 'cw-form' }, [input, send]);
    const panel = el('section', { class: 'cw-panel', id: 'cw-panel', role: 'dialog', 'aria-label': cfg.title, hidden: '' }, [
      el('div', { class: 'cw-head' }, [el('div', {}, [el('b', { text: cfg.title }), el('small', { text: 'Sun\'iy intellekt yordamchisi' })]), close]),
      log, chips, form,
      el('p', { class: 'cw-note', text: "AI xato qilishi mumkin. Shaxsiy ma'lumot yozmang." }),
    ]);
    root.append(panel, fab);
    document.body.append(root);

    let busy = false;

    const add = (cls, text) => {
      const m = el('div', { class: 'cw-m ' + cls, text });
      log.append(m);
      log.scrollTop = log.scrollHeight;
      return m;
    };

    const render = () => {
      log.textContent = '';
      add('b', cfg.hello);
      for (const m of history) add(m.role === 'user' ? 'u' : 'b', m.content);
      chips.hidden = history.length > 0 || !cfg.chips.length;
    };

    chips.append(...cfg.chips.map(q => {
      const b = el('button', { type: 'button', text: q });
      b.addEventListener('click', () => ask(q));
      return b;
    }));

    const setOpen = (open) => {
      panel.hidden = !open;
      fab.setAttribute('aria-expanded', String(open));
      fab.innerHTML = open ? ICON_X : ICON_CHAT;
      fab.setAttribute('aria-label', open ? 'Chatni yopish' : cfg.title + ' chatini ochish');
      if (open) { render(); input.focus(); } else { fab.focus(); }
    };

    fab.addEventListener('click', () => setOpen(panel.hidden));
    close.addEventListener('click', () => setOpen(false));
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });

    const sync = () => {
      send.disabled = busy || !input.value.trim();
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    };
    input.addEventListener('input', sync);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
    sync();

    async function ask(text) {
      text = String(text).trim().slice(0, MAX);
      if (!text || busy) return;
      chips.hidden = true;
      input.value = '';
      add('u', text);
      history.push({ role: 'user', content: text });
      save();

      if (!cfg.endpoint) {
        add('e', "Bot hali serverga ulanmagan. Sayt egasi chat-worker'ni ishga tushirishi kerak.");
        history.pop(); save();
        sync();
        return;
      }

      busy = true; sync();
      const wait = el('div', { class: 'cw-m b cw-wait', 'aria-label': 'Javob yozilmoqda' }, [el('span', { class: 'cw-dots', html: '<i></i><i></i><i></i>' })]);
      log.append(wait); log.scrollTop = log.scrollHeight;

      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 60000);
        const res = await fetch(cfg.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ site: cfg.site, messages: history.slice(-12) }),
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        let data = {};
        try { data = await res.json(); } catch {}
        wait.remove();
        if (res.ok && typeof data.reply === 'string') {
          add('b', data.reply);
          history.push({ role: 'assistant', content: data.reply });
        } else {
          add('e', data.error || 'Xatolik yuz berdi. Qayta urinib ko\'ring.');
          history.pop();
        }
      } catch {
        wait.remove();
        add('e', "Server bilan aloqa yo'q. Internetni tekshirib, qayta urinib ko'ring.");
        history.pop();
      }
      save();
      busy = false; sync();
      input.focus();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
