// engine/hud.js: everything drawn with the DOM on top of the canvas:
// loader, start gate, page number + progress, toasts, help, speaker notes,
// error badge, and the presenter window.

const CSS = `
.hud{position:fixed;inset:0;pointer-events:none;font:13px/1.4 "Geist",system-ui,sans-serif;color:var(--ink);z-index:10}
.hud *{box-sizing:border-box}
.hud .page{position:absolute;right:28px;bottom:22px;font:500 12px "Geist Mono",ui-monospace,monospace;letter-spacing:.08em;opacity:.55;transition:opacity .6s}
.hud .bar{position:absolute;left:0;bottom:0;height:2px;background:var(--accent);opacity:.7;transition:width .6s cubic-bezier(.2,.7,.2,1),opacity .6s}
.hud.hide-chrome .page,.hud.hide-chrome .bar{opacity:0}
.hud.idle .page{opacity:.18}
.hud .toast{position:absolute;left:50%;top:26px;transform:translate(-50%,-8px);padding:7px 14px;border-radius:99px;background:rgba(20,20,26,.78);backdrop-filter:blur(10px);font:500 12px "Geist Mono",monospace;letter-spacing:.04em;opacity:0;transition:opacity .25s,transform .25s}
.hud .toast.on{opacity:1;transform:translate(-50%,0)}
.hud .panel{position:absolute;pointer-events:auto;background:rgba(14,14,19,.9);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:18px 22px;opacity:0;transform:translateY(8px);transition:opacity .25s,transform .25s;visibility:hidden}
.hud .panel.on{opacity:1;transform:none;visibility:visible}
.hud .help{left:50%;top:50%;transform:translate(-50%,-46%);min-width:380px}
.hud .help.on{transform:translate(-50%,-50%)}
.hud .help h3,.hud .notes h3{margin:0 0 10px;font:600 11px "Geist Mono",monospace;letter-spacing:.14em;text-transform:uppercase;opacity:.5}
.hud .help table{border-collapse:collapse}
.hud .help td{padding:3px 0;vertical-align:top}
.hud .help td:first-child{padding-right:22px;font-family:"Geist Mono",monospace;color:var(--accent2);white-space:nowrap}
.hud .notes{left:24px;bottom:44px;max-width:min(560px,80vw);font-size:15px;line-height:1.5}
.hud .err{position:absolute;left:24px;top:22px;padding:6px 12px;border-radius:8px;background:#5a1010;color:#ffd6d6;font:500 12px "Geist Mono",monospace;display:none}
.hud .loader{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:var(--bg);transition:opacity .8s;pointer-events:auto}
.hud .loader .t{font:300 clamp(22px,3vw,40px)/1.2 "Newsreader",Georgia,serif;opacity:.85;text-align:center;padding:0 10vw}
.hud .loader .l{width:180px;height:1px;background:rgba(255,255,255,.12);overflow:hidden}
.hud .loader .l i{display:block;height:100%;width:0;background:var(--ink);transition:width .3s}
.hud .loader.done{opacity:0;pointer-events:none}
.hud .gate{position:absolute;left:50%;bottom:12vh;transform:translateX(-50%);font:500 12px "Geist Mono",monospace;letter-spacing:.18em;text-transform:uppercase;opacity:0;transition:opacity 1s}
.hud .gate.on{opacity:.7;animation:hudpulse 2.4s ease-in-out infinite}
@keyframes hudpulse{50%{opacity:.3}}
.hud .fatal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:10vw;font:400 20px/1.5 "Geist",sans-serif;text-align:center;background:var(--bg);pointer-events:auto}
`;

const HELP = [
  ['→ Space click', 'next'],
  ['← right-click', 'back'],
  ['Home / End', 'first / last scene'],
  ['3 Enter', 'go to scene 3'],
  ['F', 'fullscreen'],
  ['M', 'sound on / off'],
  ['A', 'autoplay'],
  ['N', 'speaker notes'],
  ['P', 'presenter window'],
  ['B', 'black screen'],
  ['?', 'this help'],
];

export function createHud({ meta = {}, theme, headless }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.className = 'hud';
  root.style.setProperty('--ink', theme.ink);
  root.style.setProperty('--bg', theme.bg);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--accent2', theme.accent2);
  root.innerHTML = `
    <div class="bar"></div><div class="page"></div><div class="toast"></div><div class="err"></div>
    <div class="panel help"><h3>Keys</h3><table>${HELP.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table></div>
    <div class="panel notes"><h3>Notes</h3><div class="body"></div></div>
    <div class="gate">Press any key to begin</div>
    <div class="loader"><div class="t"></div><div class="l"><i></i></div></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  if (headless) root.style.display = 'none';

  let toastTimer = 0, idleTimer = 0, presenter = null, api = null, startedAt = performance.now(), lastInfo = null;
  const markActive = () => {
    root.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => root.classList.add('idle'), 2500);
  };
  window.addEventListener('pointermove', markActive);
  window.addEventListener('keydown', markActive);

  const hud = {
    blackout: false,
    bind(a) { api = a; },
    loading(p, title) {
      $('.loader .t').textContent = title || '';
      $('.loader i').style.width = `${Math.round(p * 100)}%`;
    },
    loaded(gate) {
      $('.loader').classList.add('done');
      hud.gate(gate);
      startedAt = performance.now();
    },
    gate(on) { $('.gate').classList.toggle('on', !!on); },
    fatal(msg) {
      root.style.display = '';
      root.insertAdjacentHTML('beforeend', `<div class="fatal"></div>`);
      $('.fatal').textContent = msg;
    },
    errorBadge(n) {
      const e = $('.err');
      e.style.display = n ? 'block' : 'none';
      e.textContent = `${n} scene error${n > 1 ? 's' : ''} (see console)`;
    },
    toast(msg) {
      const t = $('.toast');
      t.textContent = msg;
      t.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('on'), 1400);
    },
    update(info) {
      lastInfo = info;
      $('.page').textContent = `${String(info.index + 1).padStart(2, '0')} / ${String(info.count).padStart(2, '0')}`;
      $('.bar').style.width = `${(info.progress * 100).toFixed(2)}%`;
      root.classList.toggle('hide-chrome', !info.hud);
      $('.notes .body').textContent = info.notes || '(no notes)';
      writePresenter();
    },
    toggleHelp() { $('.help').classList.toggle('on'); },
    toggleNotes() { $('.notes').classList.toggle('on'); },
    closePanels() { root.querySelectorAll('.panel').forEach((p) => p.classList.remove('on')); },
    /**
     * A second window for the speaker: current notes, what comes next, a timer.
     * Keys pressed there drive the deck.
     */
    openPresenter(sendKey) {
      if (presenter && !presenter.closed) return presenter.focus();
      presenter = window.open('', 'deck-presenter', 'width=720,height=520');
      if (!presenter) return hud.toast('Allow pop-ups to open the presenter window');
      const d = presenter.document;
      d.title = `Presenter: ${meta.title || 'Deck'}`;
      d.body.innerHTML = `<style>
        body{margin:0;background:#0d0d12;color:#eee;font:16px/1.5 system-ui,sans-serif;display:grid;grid-template-rows:auto 1fr auto;height:100vh}
        header,footer{padding:14px 22px;display:flex;justify-content:space-between;font:13px ui-monospace,monospace;opacity:.7}
        main{padding:6px 22px;overflow:auto} .now{font-size:24px;line-height:1.45;white-space:pre-wrap} .next{margin-top:26px;opacity:.55;white-space:pre-wrap}
        .k{opacity:.5;font:12px ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;margin:12px 0 4px}
        button{background:#22222c;color:#eee;border:0;border-radius:8px;padding:8px 16px;font:inherit;cursor:pointer}</style>
        <header><span id="where"></span><span id="clock"></span></header>
        <main><div class="k">Now</div><div class="now" id="now"></div><div class="k">Next</div><div class="next" id="next"></div></main>
        <footer><button id="prev">← Back</button><button id="reset">Reset timer</button><button id="nxt">Next →</button></footer>`;
      d.getElementById('prev').onclick = () => sendKey('ArrowLeft');
      d.getElementById('nxt').onclick = () => sendKey('ArrowRight');
      d.getElementById('reset').onclick = () => (startedAt = performance.now());
      d.addEventListener('keydown', (e) => {
        if (['ArrowRight', 'ArrowLeft', ' ', 'PageDown', 'PageUp', 'Home', 'End', 'b', 'm', 'a'].includes(e.key)) {
          e.preventDefault();
          sendKey(e.key);
        }
      });
      writePresenter();
    },
    present(info, clock) {
      if (!presenter || presenter.closed) return;
      const el = presenter.document.getElementById('clock');
      if (!el) return;
      const s = Math.floor((performance.now() - startedAt) / 1000);
      el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    },
  };

  function writePresenter() {
    if (!presenter || presenter.closed || !lastInfo) return;
    const d = presenter.document, i = lastInfo;
    const set = (id, t) => { const e = d.getElementById(id); if (e) e.textContent = t; };
    set('where', `${i.index + 1}/${i.count} · ${i.title} · beat ${i.beat + 1}/${i.beats}`);
    set('now', i.notes || '(no notes)');
    set('next', i.next ? `${i.next.title} · beat ${i.next.beat + 1}\n${i.next.notes || ''}` : 'End of the deck');
  }

  return hud;
}
