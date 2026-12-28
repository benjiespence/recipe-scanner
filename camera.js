// Live camera for pages in a sandboxed frame, where <input capture> is ignored.
// openCamera({multi}) resolves to an array of JPEG Blobs (empty if cancelled),
// or rejects with {code:'unavailable'} when this view can't use the camera.
(function () {
  const css = `.cam-ov{position:fixed;inset:0;z-index:1000;background:#000;display:flex;flex-direction:column}
.cam-ov video{flex:1;min-height:0;width:100%;object-fit:contain;background:#000}
.cam-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px calc(14px + env(safe-area-inset-bottom));background:#000;color:#fff;font:15px/1.3 system-ui,sans-serif}
.cam-bar button{min-height:48px;min-width:88px;border-radius:10px;border:1px solid #666;background:#222;color:#fff;font:600 16px system-ui,sans-serif;padding:0 14px}
.cam-bar .snap{width:72px;height:72px;min-width:72px;border-radius:50%;border:4px solid #fff;background:#fff;box-shadow:inset 0 0 0 4px #000}
.cam-bar .snap:active{transform:scale(.94)}
.cam-count{position:absolute;top:calc(12px + env(safe-area-inset-top));left:12px;background:rgba(0,0,0,.6);color:#fff;font:600 14px system-ui,sans-serif;padding:6px 10px;border-radius:20px}
.cam-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .15s}
@media(prefers-reduced-motion:reduce){.cam-flash{display:none}}`;
  let styled = false;
  function addStyle() { if (styled) return; const s = document.createElement('style'); s.textContent = css; document.head.append(s); styled = true; }

  async function openCamera(opts) {
    const multi = !!(opts && opts.multi);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { code: 'unavailable' };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    } catch (e) { throw { code: 'unavailable', name: e && e.name }; }
    addStyle();
    const ov = document.createElement('div'); ov.className = 'cam-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Camera');
    const video = document.createElement('video'); video.playsInline = true; video.muted = true; video.autoplay = true; video.srcObject = stream;
    const flash = document.createElement('div'); flash.className = 'cam-flash';
    const count = document.createElement('div'); count.className = 'cam-count'; count.hidden = true;
    const bar = document.createElement('div'); bar.className = 'cam-bar';
    const cancel = document.createElement('button'); cancel.textContent = 'Cancel';
    const snap = document.createElement('button'); snap.className = 'snap'; snap.setAttribute('aria-label', 'Take photo');
    const done = document.createElement('button'); done.textContent = 'Done'; done.style.visibility = multi ? 'hidden' : 'hidden';
    bar.append(cancel, snap, done); ov.append(video, count, flash, bar); document.body.append(ov);
    const shots = [];
    return new Promise(resolve => {
      const close = () => { stream.getTracks().forEach(t => t.stop()); ov.remove(); resolve(shots); };
      cancel.onclick = () => { shots.length = 0; close(); };
      done.onclick = close;
      snap.onclick = () => {
        const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
        const k = Math.min(1, 1800 / Math.max(w, h));
        const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
        flash.style.opacity = '.7'; setTimeout(() => { flash.style.opacity = '0'; }, 120);
        c.toBlob(b => {
          if (!b) return; shots.push(b);
          if (!multi) { close(); return; }
          count.hidden = false; count.textContent = shots.length + (shots.length === 1 ? ' photo' : ' photos');
          cancel.textContent = 'Cancel'; done.style.visibility = 'visible';
        }, 'image/jpeg', 0.85);
      };
      video.play().catch(() => {});
    });
  }
  window.openCamera = openCamera;
})();
