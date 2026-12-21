// 複数画像コラージュ（2〜9枚×各3パターン＝全24テンプレート）描画エンジン
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
  function gridCells(cols, rows) {
    const cells = [];
    const cw = 1 / cols;
    const ch = 1 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cells.push({ x: c * cw, y: r * ch, w: cw, h: ch });
      }
    }
    return cells;
  }

  function rowSplitCells(rowCounts) {
    const cells = [];
    const rows = rowCounts.length;
    const ch = 1 / rows;
    for (let r = 0; r < rows; r++) {
      const cols = rowCounts[r];
      const cw = 1 / cols;
      for (let c = 0; c < cols; c++) {
        cells.push({ x: c * cw, y: r * ch, w: cw, h: ch });
      }
    }
    return cells;
  }

  // 2〜9枚それぞれ3パターンのテンプレート定義
  const COLLAGE_TEMPLATES = {
    2: [
      { id: '2_lr', name: '左右 2分割', cells: gridCells(2, 1) },
      { id: '2_tb', name: '上下 2分割', cells: gridCells(1, 2) },
      {
        id: '2_asym',
        name: '左大＋右小',
        cells: [
          { x: 0, y: 0, w: 0.64, h: 1 },
          { x: 0.64, y: 0, w: 0.36, h: 1 },
        ],
      },
    ],
    3: [
      {
        id: '3_left_big',
        name: '左大＋右2段',
        cells: [
          { x: 0, y: 0, w: 0.56, h: 1 },
          { x: 0.56, y: 0, w: 0.44, h: 0.5 },
          { x: 0.56, y: 0.5, w: 0.44, h: 0.5 },
        ],
      },
      {
        id: '3_top_big',
        name: '上大＋下2列',
        cells: [
          { x: 0, y: 0, w: 1, h: 0.56 },
          { x: 0, y: 0.56, w: 0.5, h: 0.44 },
          { x: 0.5, y: 0.56, w: 0.5, h: 0.44 },
        ],
      },
      { id: '3_cols', name: '横 3列', cells: gridCells(3, 1) },
    ],
    4: [
      { id: '4_grid', name: '2×2 均等', cells: gridCells(2, 2) },
      {
        id: '4_left_big',
        name: '左大＋右3段',
        cells: [
          { x: 0, y: 0, w: 0.6, h: 1 },
          { x: 0.6, y: 0, w: 0.4, h: 1 / 3 },
          { x: 0.6, y: 1 / 3, w: 0.4, h: 1 / 3 },
          { x: 0.6, y: 2 / 3, w: 0.4, h: 1 / 3 },
        ],
      },
      {
        id: '4_top_big',
        name: '上大＋下3列',
        cells: [
          { x: 0, y: 0, w: 1, h: 0.6 },
          { x: 0, y: 0.6, w: 1 / 3, h: 0.4 },
          { x: 1 / 3, y: 0.6, w: 1 / 3, h: 0.4 },
          { x: 2 / 3, y: 0.6, w: 1 / 3, h: 0.4 },
        ],
      },
    ],
    5: [
      { id: '5_2_3', name: '上2＋下3', cells: rowSplitCells([2, 3]) },
      {
        id: '5_left_big',
        name: '左大＋右2×2',
        cells: [
          { x: 0, y: 0, w: 0.48, h: 1 },
          { x: 0.48, y: 0, w: 0.26, h: 0.5 },
          { x: 0.74, y: 0, w: 0.26, h: 0.5 },
          { x: 0.48, y: 0.5, w: 0.26, h: 0.5 },
          { x: 0.74, y: 0.5, w: 0.26, h: 0.5 },
        ],
      },
      { id: '5_3_2', name: '上3＋下2', cells: rowSplitCells([3, 2]) },
    ],
    6: [
      { id: '6_2x3', name: '2×3 縦グリッド', cells: gridCells(2, 3) },
      { id: '6_3x2', name: '3×2 横グリッド', cells: gridCells(3, 2) },
      {
        id: '6_mag',
        name: '左上大＋周囲5',
        cells: [
          { x: 0, y: 0, w: 2 / 3, h: 2 / 3 },
          { x: 2 / 3, y: 0, w: 1 / 3, h: 1 / 3 },
          { x: 2 / 3, y: 1 / 3, w: 1 / 3, h: 1 / 3 },
          { x: 0, y: 2 / 3, w: 1 / 3, h: 1 / 3 },
          { x: 1 / 3, y: 2 / 3, w: 1 / 3, h: 1 / 3 },
          { x: 2 / 3, y: 2 / 3, w: 1 / 3, h: 1 / 3 },
        ],
      },
    ],
    7: [
      { id: '7_2_3_2', name: '上2＋中3＋下2', cells: rowSplitCells([2, 3, 2]) },
      {
        id: '7_top_big',
        name: '上大＋下3×2',
        cells: [
          { x: 0, y: 0, w: 1, h: 0.42 },
          { x: 0, y: 0.42, w: 1 / 3, h: 0.29 },
          { x: 1 / 3, y: 0.42, w: 1 / 3, h: 0.29 },
          { x: 2 / 3, y: 0.42, w: 1 / 3, h: 0.29 },
          { x: 0, y: 0.71, w: 1 / 3, h: 0.29 },
          { x: 1 / 3, y: 0.71, w: 1 / 3, h: 0.29 },
          { x: 2 / 3, y: 0.71, w: 1 / 3, h: 0.29 },
        ],
      },
      {
        id: '7_left_big',
        name: '左大＋右2×3',
        cells: [
          { x: 0, y: 0, w: 0.42, h: 1 },
          { x: 0.42, y: 0, w: 0.29, h: 1 / 3 },
          { x: 0.71, y: 0, w: 0.29, h: 1 / 3 },
          { x: 0.42, y: 1 / 3, w: 0.29, h: 1 / 3 },
          { x: 0.71, y: 1 / 3, w: 0.29, h: 1 / 3 },
          { x: 0.42, y: 2 / 3, w: 0.29, h: 1 / 3 },
          { x: 0.71, y: 2 / 3, w: 0.29, h: 1 / 3 },
        ],
      },
    ],
    8: [
      { id: '8_2x4', name: '2×4 縦グリッド', cells: gridCells(2, 4) },
      { id: '8_4x2', name: '4×2 横グリッド', cells: gridCells(4, 2) },
      { id: '8_3_2_3', name: '上3＋中2＋下3', cells: rowSplitCells([3, 2, 3]) },
    ],
    9: [
      { id: '9_3x3', name: '3×3 王道グリッド', cells: gridCells(3, 3) },
      {
        id: '9_top_big',
        name: '上大＋下4×2',
        cells: [
          { x: 0, y: 0, w: 1, h: 0.44 },
          { x: 0, y: 0.44, w: 0.25, h: 0.28 },
          { x: 0.25, y: 0.44, w: 0.25, h: 0.28 },
          { x: 0.5, y: 0.44, w: 0.25, h: 0.28 },
          { x: 0.75, y: 0.44, w: 0.25, h: 0.28 },
          { x: 0, y: 0.72, w: 0.25, h: 0.28 },
          { x: 0.25, y: 0.72, w: 0.25, h: 0.28 },
          { x: 0.5, y: 0.72, w: 0.25, h: 0.28 },
          { x: 0.75, y: 0.72, w: 0.25, h: 0.28 },
        ],
      },
      {
        id: '9_center_wide',
        name: '上4＋中大＋下4',
        cells: [
          { x: 0, y: 0, w: 0.25, h: 0.28 },
          { x: 0.25, y: 0, w: 0.25, h: 0.28 },
          { x: 0.5, y: 0, w: 0.25, h: 0.28 },
          { x: 0.75, y: 0, w: 0.25, h: 0.28 },
          { x: 0, y: 0.28, w: 1, h: 0.44 },
          { x: 0, y: 0.72, w: 0.25, h: 0.28 },
          { x: 0.25, y: 0.72, w: 0.25, h: 0.28 },
          { x: 0.5, y: 0.72, w: 0.25, h: 0.28 },
          { x: 0.75, y: 0.72, w: 0.25, h: 0.28 },
        ],
      },
    ],
  };

  const COLLAGE_ASPECTS = [
    { id: '2:3', label: '2:3（縦ポスター）', w: 2, h: 3 },
    { id: '3:4', label: '3:4（縦）', w: 3, h: 4 },
    { id: '1:1', label: '1:1（正方形）', w: 1, h: 1 },
    { id: '4:5', label: '4:5（SNS縦）', w: 4, h: 5 },
    { id: '4:3', label: '4:3（横）', w: 4, h: 3 },
    { id: '16:9', label: '16:9（ワイド）', w: 16, h: 9 },
    { id: '9:16', label: '9:16（縦長）', w: 9, h: 16 },
  ];

  /**
   * テンプレートのミニSVGプレビュー文字列を生成
   */
  function buildTemplateSvg(template) {
    const rects = template.cells
      .map((c) => {
        const x = (c.x * 100 + 2).toFixed(1);
        const y = (c.y * 100 + 2).toFixed(1);
        const w = Math.max(2, c.w * 100 - 4).toFixed(1);
        const h = Math.max(2, c.h * 100 - 4).toFixed(1);
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="currentColor" opacity="0.82"/>`;
      })
      .join('');
    return `<svg viewBox="0 0 100 100" class="tpl-svg" aria-hidden="true">${rects}</svg>`;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  /**
   * コラージュを指定キャンバスへ描画
   */
  function renderCollageToCanvas(canvas, images, template, options) {
    const {
      aspectId = '2:3',
      maxSide = 1200,
      gap = 6,
      radius = 0,
      bgColor = '#000000',
      fitMode = 'cover', // 'cover' | 'contain'
    } = options || {};

    const asp = COLLAGE_ASPECTS.find((a) => a.id === aspectId) || COLLAGE_ASPECTS[0];
    let outW, outH;
    if (asp.w >= asp.h) {
      outW = maxSide;
      outH = Math.round((maxSide * asp.h) / asp.w);
    } else {
      outH = maxSide;
      outW = Math.round((maxSide * asp.w) / asp.h);
    }

    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, outW, outH);

    if (!template || !template.cells) return;

    const scaleRatio = maxSide / 1000;
    const gapPx = Math.round(gap * scaleRatio);
    const radiusPx = Math.round(radius * scaleRatio);
    const innerW = outW - gapPx;
    const innerH = outH - gapPx;

    template.cells.forEach((cell, idx) => {
      const rx = Math.round(cell.x * innerW + gapPx);
      const ry = Math.round(cell.y * innerH + gapPx);
      const rw = Math.max(4, Math.round(cell.w * innerW - gapPx));
      const rh = Math.max(4, Math.round(cell.h * innerH - gapPx));

      ctx.save();
      if (radiusPx > 0) {
        roundedRectPath(ctx, rx, ry, rw, rh, radiusPx);
        ctx.clip();
      } else {
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
      }

      const item = images[idx];
      const img = item && item.img ? item.img : item;
      const tr = (item && item.transform) || { scale: 100, rotate: 0, offsetX: 0, offsetY: 0 };

      if (img) {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const cellAspect = rw / rh;
        const imgAspect = iw / ih;

        let drawW = rw, drawH = rh;
        if (fitMode === 'contain') {
          ctx.fillStyle = bgColor;
          ctx.fillRect(rx, ry, rw, rh);
          if (imgAspect > cellAspect) {
            drawW = rw;
            drawH = rw / imgAspect;
          } else {
            drawH = rh;
            drawW = rh * imgAspect;
          }
        } else {
          // cover（枠いっぱいに綺麗にトリミング）
          if (imgAspect > cellAspect) {
            drawH = rh;
            drawW = rh * imgAspect;
          } else {
            drawW = rw;
            drawH = rw / imgAspect;
          }
        }

        const cx = rx + rw * 0.5 + ((tr.offsetX || 0) / 100) * rw;
        const cy = ry + rh * 0.5 + ((tr.offsetY || 0) / 100) * rh;
        const sc = (tr.scale ?? 100) / 100;
        const rad = ((tr.rotate || 0) * Math.PI) / 180;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.translate(cx, cy);
        if (rad !== 0) ctx.rotate(rad);
        if (sc !== 1) ctx.scale(sc, sc);
        ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      } else {
        // 空き枠プレースホルダ
        ctx.fillStyle = '#1e2029';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.fillStyle = '#7c8296';
        ctx.font = `bold ${Math.max(14, Math.round(Math.min(rw, rh) * 0.16))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), rx + rw * 0.5, ry + rh * 0.5);
      }

      ctx.restore();
    });
  }

  PB.COLLAGE_TEMPLATES = COLLAGE_TEMPLATES;
  PB.COLLAGE_ASPECTS = COLLAGE_ASPECTS;
  PB.buildTemplateSvg = buildTemplateSvg;
  PB.renderCollageToCanvas = renderCollageToCanvas;
})(window.PureBeauty);
