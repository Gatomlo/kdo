// Recadrage d'une photo avant l'envoi : cadre a deplacer / etirer (libre ou carre) et
// rotation par quarts de tour. La fenetre se pose par-dessus un panneau deja ouvert
// (idee secrete) sans le fermer, d'ou ses propres ecouteurs.

const MIN = 40; // plus petit cote du cadre, en pixels de l'image

function turned(src) { // quart de tour vers la droite
  const c = document.createElement('canvas');
  c.width = src.height; c.height = src.width;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return c;
}

// source : fichier ou Blob. Resout le canevas recadre, ou null si la personne annule.
export async function cropPhoto(source) {
  const bitmap = await createImageBitmap(source).catch(() => { throw new Error('Image illisible : choisis une photo JPEG ou PNG.'); });
  // Limite la memoire prise par les grandes photos (l'envoi reduit ensuite a 1200 px).
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  let img = document.createElement('canvas');
  img.width = Math.round(bitmap.width * scale);
  img.height = Math.round(bitmap.height * scale);
  img.getContext('2d').drawImage(bitmap, 0, 0, img.width, img.height);

  const bg = document.createElement('div');
  bg.className = 'crop-bg';
  bg.innerHTML = `<div class="crop" role="dialog" aria-modal="true" aria-label="Recadrer la photo">
    <div class="crop-area"><div class="crop-stage"><div class="crop-box">
      <i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div></div>
    <div class="row wrap crop-tools">
      <button type="button" class="btn ghost sm" data-c="turn">⟳ Pivoter</button>
      <button type="button" class="btn ghost sm" data-c="square" aria-pressed="false">Carré</button>
      <button type="button" class="btn ghost sm" data-c="all">Image entière</button>
    </div>
    <div class="row end"><button type="button" class="btn ghost" data-c="cancel">Annuler</button><button type="button" class="btn main" data-c="ok">Valider</button></div></div>`;
  const stage = bg.querySelector('.crop-stage');
  const box = bg.querySelector('.crop-box');
  let square = false;
  let r; // cadre, en pixels de l'image

  const draw = () => {
    box.style.left = `${(r.x / img.width) * 100}%`;
    box.style.top = `${(r.y / img.height) * 100}%`;
    box.style.width = `${(r.w / img.width) * 100}%`;
    box.style.height = `${(r.h / img.height) * 100}%`;
  };
  const reset = () => {
    const side = Math.min(img.width, img.height);
    r = square ? { x: (img.width - side) / 2, y: (img.height - side) / 2, w: side, h: side } : { x: 0, y: 0, w: img.width, h: img.height };
    draw();
  };
  const show = () => { stage.querySelector('canvas')?.remove(); stage.prepend(img); reset(); };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.crop-box')) return;
    e.preventDefault();
    drag = { h: e.target.dataset.h, px: e.clientX, py: e.clientY, r: { ...r }, k: img.width / stage.getBoundingClientRect().width };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.px) * drag.k;
    const dy = (e.clientY - drag.py) * drag.k;
    const s = drag.r;
    if (!drag.h) {
      r = { ...s, x: clamp(s.x + dx, 0, img.width - s.w), y: clamp(s.y + dy, 0, img.height - s.h) };
    } else {
      // Le coin oppose reste fixe.
      const west = drag.h.includes('w');
      const north = drag.h.includes('n');
      const ax = west ? s.x + s.w : s.x;
      const ay = north ? s.y + s.h : s.y;
      const maxW = west ? ax : img.width - ax;
      const maxH = north ? ay : img.height - ay;
      let w = clamp(s.w + (west ? -dx : dx), Math.min(MIN, maxW), maxW);
      let h = clamp(s.h + (north ? -dy : dy), Math.min(MIN, maxH), maxH);
      if (square) w = h = Math.min(Math.max(w, h), maxW, maxH);
      r = { x: west ? ax - w : ax, y: north ? ay - h : ay, w, h };
    }
    draw();
  });
  const stop = () => { drag = null; };
  stage.addEventListener('pointerup', stop);
  stage.addEventListener('pointercancel', stop);

  return new Promise((resolve) => {
    const close = (result) => {
      bg.remove();
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', onLeave);
      resolve(result);
    };
    const onLeave = () => close(null);
    // En capture : Echap ferme le recadrage seul, pas le panneau du dessous.
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
    bg.addEventListener('click', (e) => {
      const what = e.target.closest('[data-c]')?.dataset.c;
      if (what === 'turn') { img = turned(img); show(); }
      else if (what === 'square') { square = !square; e.target.setAttribute('aria-pressed', String(square)); reset(); }
      else if (what === 'all') { square = false; bg.querySelector('[data-c=square]').setAttribute('aria-pressed', 'false'); reset(); }
      else if (what === 'cancel') close(null);
      else if (what === 'ok') {
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(r.w));
        out.height = Math.max(1, Math.round(r.h));
        out.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, out.width, out.height);
        close(out);
      }
    });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('hashchange', onLeave);
    document.body.appendChild(bg);
    show();
    bg.querySelector('[data-c=ok]').focus();
  });
}
