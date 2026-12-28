// Full-screen photo cropper, built for touch.
// openCropper(blob, rect?) resolves to {blob, rect} with the cropped JPEG and the
// crop rectangle in source-image pixels, or to null if cancelled. Pass the
// previous rect to reopen a photo with its earlier crop.
(function () {
  const css = `.crop-ov{position:fixed;inset:0;z-index:1000;background:#111;display:flex;flex-direction:column;touch-action:none;-webkit-user-select:none;user-select:none}
.crop-stage{flex:1;min-height:0;position:relative;overflow:hidden}
.crop-stage img{position:absolute;pointer-events:none;-webkit-user-drag:none}
.crop-box{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.6);cursor:move;touch-action:none}
.crop-box::before,.crop-box::after{content:"";position:absolute;inset:33.33% 0;border-top:1px solid rgba(255,255,255,.35);border-bottom:1px solid rgba(255,255,255,.35);pointer-events:none}
.crop-box::after{inset:0 33.33%;border:0;border-left:1px solid rgba(255,255,255,.35);border-right:1px solid rgba(255,255,255,.35)}
.crop-h{position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;touch-action:none;z-index:1}
.crop-h::after{content:"";position:absolute;left:13px;top:13px;width:18px;height:18px;background:#fff;border-radius:50%;box-shadow:0 0 0 2px #000}
.crop-h.side::after{left:15px;top:15px;width:14px;height:14px}
.crop-tip{position:absolute;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(0,0,0,.7);color:#fff;font:14px/1.3 system-ui,sans-serif;padding:6px 12px;border-radius:20px;white-space:nowrap;pointer-events:none}
.crop-bar{display:flex;gap:10px;justify-content:space-between;align-items:center;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:#000}
.crop-bar button{min-height:48px;min-width:88px;border-radius:10px;border:1px solid #666;background:#222;color:#fff;font:600 16px system-ui,sans-serif;padding:0 14px;cursor:pointer}
.crop-bar .ok{background:#fff;color:#000;border-color:#fff}
.crop-bar button:focus-visible{outline:3px solid #fff;outline-offset:2px}`;
  let styled = false;
  function addStyle() { if (styled) return; const s = document.createElement('style'); s.textContent = css; document.head.append(s); styled = true; }
  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const POS = { nw: [0, 0], n: [50, 0], ne: [100, 0], e: [100, 50], se: [100, 100], s: [50, 100], sw: [0, 100], w: [0, 50] };

  async function openCropper(blob, startRect) {
    const url = URL.createObjectURL(blob);
    const bmp = new Image(); bmp.src = url;
    try { await bmp.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
    const W = bmp.naturalWidth, H = bmp.naturalHeight;
    addStyle();
    const ov = document.createElement('div'); ov.className = 'crop-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Crop photo');
    const stage = document.createElement('div'); stage.className = 'crop-stage';
    const img = document.createElement('img'); img.src = url; img.alt = '';
    const box = document.createElement('div'); box.className = 'crop-box'; box.dataset.mode = 'move';
    HANDLES.forEach(h => {
      const d = document.createElement('div'); d.className = 'crop-h' + (h.length === 1 ? ' side' : ''); d.dataset.mode = h;
      d.style.left = POS[h][0] + '%'; d.style.top = POS[h][1] + '%'; d.style.cursor = h + '-resize'; box.append(d);
    });
    const tip = document.createElement('div'); tip.className = 'crop-tip'; tip.textContent = 'Drag the corners around the recipe';
    stage.append(img, box, tip);
    const bar = document.createElement('div'); bar.className = 'crop-bar';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel';
    const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = 'Reset';
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'ok'; ok.textContent = 'Done';
    bar.append(cancel, reset, ok); ov.append(stage, bar); document.body.append(ov);
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';

    let r = startRect && startRect.w > 0 ? { ...startRect } : { x: 0, y: 0, w: W, h: H };
    let s = 1, ox = 0, oy = 0;
    function layout() {
      const sw = stage.clientWidth, sh = stage.clientHeight, pad = 24;
      s = Math.min((sw - pad * 2) / W, (sh - pad * 2) / H);
      ox = (sw - W * s) / 2; oy = (sh - H * s) / 2;
      Object.assign(img.style, { left: ox + 'px', top: oy + 'px', width: W * s + 'px', height: H * s + 'px' });
      draw();
    }
    function draw() {
      Object.assign(box.style, { left: ox + r.x * s + 'px', top: oy + r.y * s + 'px', width: r.w * s + 'px', height: r.h * s + 'px' });
    }
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    let drag = null;
    function down(e) {
      const mode = e.target.dataset && e.target.dataset.mode; if (!mode) return;
      e.preventDefault(); tip.hidden = true;
      drag = { mode, id: e.pointerId, sx: e.clientX, sy: e.clientY, r0: { ...r } };
      try { e.target.setPointerCapture(e.pointerId); } catch (_) {}
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      const dx = (e.clientX - drag.sx) / s, dy = (e.clientY - drag.sy) / s, r0 = drag.r0, m = drag.mode;
      const min = Math.min(48 / s, W, H);
      if (m === 'move') { r.x = clamp(r0.x + dx, 0, W - r0.w); r.y = clamp(r0.y + dy, 0, H - r0.h); draw(); return; }
      let { x, y, w, h } = r0;
      if (m.includes('w')) { const nx = clamp(r0.x + dx, 0, r0.x + r0.w - min); w = r0.x + r0.w - nx; x = nx; }
      if (m.includes('e')) { w = clamp(r0.w + dx, min, W - r0.x); }
      if (m.includes('n')) { const ny = clamp(r0.y + dy, 0, r0.y + r0.h - min); h = r0.y + r0.h - ny; y = ny; }
      if (m.includes('s')) { h = clamp(r0.h + dy, min, H - r0.y); }
      r = { x, y, w, h }; draw();
    }
    function up(e) { if (drag && e.pointerId === drag.id) drag = null; }
    ov.addEventListener('pointerdown', down);
    ov.addEventListener('pointermove', move);
    ov.addEventListener('pointerup', up);
    ov.addEventListener('pointercancel', up);
    window.addEventListener('resize', layout);
    layout();
    ok.focus();

    return new Promise(resolve => {
      function close(result) {
        window.removeEventListener('resize', layout); document.removeEventListener('keydown', key);
        document.body.style.overflow = prevOverflow; ov.remove(); URL.revokeObjectURL(url); resolve(result);
      }
      function key(e) { if (e.key === 'Escape') close(null); }
      document.addEventListener('keydown', key);
      cancel.onclick = () => close(null);
      reset.onclick = () => { r = { x: 0, y: 0, w: W, h: H }; draw(); };
      ok.onclick = () => {
        const R = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
        if (R.x === 0 && R.y === 0 && R.w === W && R.h === H) { close({ blob, rect: R }); return; }
        const c = document.createElement('canvas'); c.width = R.w; c.height = R.h;
        c.getContext('2d').drawImage(bmp, R.x, R.y, R.w, R.h, 0, 0, R.w, R.h);
        c.toBlob(b => close({ blob: b || blob, rect: R }), 'image/jpeg', 0.9);
      };
    });
  }
  window.openCropper = openCropper;
})();
