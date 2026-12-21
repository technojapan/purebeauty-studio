// 美肌スムージング・シミ消し・背景固定輪郭変形・色補正・ネイルカラーチェンジエンジン
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
  // MediaPipe 顔外周（Face Oval）ランドマーク
  const FACE_OVAL = [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
  ];

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v;
  }

  function hexToRgb(hex) {
    const clean = (hex || '#f29cb8').replace('#', '');
    const n = parseInt(clean, 16);
    return {
      r: (n >> 16) & 255,
      g: (n >> 8) & 255,
      b: n & 255,
    };
  }

  /**
   * 高精度な肌色スコア（0.0〜1.0）を算出（YCbCr + RGB比ハイブリッド）
   */
  function computeSkinScore(r, g, b) {
    // 明るすぎる白壁・暗すぎる黒・青緑系を先に除外
    if (r < 68 || g < 32 || b < 18) return 0;
    if (r <= g || r <= b) return 0;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC < 12) return 0;

    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

    if (cb < 76 || cb > 128 || cr < 132 || cr > 176) return 0;

    const dCb = Math.abs(cb - 103) / 26;
    const dCr = Math.abs(cr - 151) / 23;
    const dist = Math.sqrt(dCb * dCb + dCr * dCr);
    if (dist >= 1.25) return 0;

    const score = Math.max(0, 1 - dist / 1.25);
    return Math.min(1, score * 1.35);
  }

  /**
   * 人物マスク配列 (Float32Array) を指定サイズ (w, h) でサンプルするヘルパー
   */
  function sampleMaskArray(arr, mw, mh, x, y, w, h) {
    const mx = Math.max(0, Math.min(mw - 1, Math.round((x / w) * (mw - 1))));
    const my = Math.max(0, Math.min(mh - 1, Math.round((y / h) * (mh - 1))));
    return arr[my * mw + mx];
  }

  function samplePersonMask(personMask, x, y, w, h) {
    if (!personMask) return 1.0;
    return sampleMaskArray(personMask.data, personMask.width, personMask.height, x, y, w, h);
  }

  /**
   * 顔外周（Face Oval）マスクをオフスクリーンCanvasで生成（0〜255）
   */
  function buildFaceOvalMask(width, height, landmarks, expandRatio = 0.0, blurPx = 8) {
    if (!landmarks) return null;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const mCtx = c.getContext('2d');
    mCtx.fillStyle = '#000';
    mCtx.fillRect(0, 0, width, height);

    // 顔の中心を計算
    let cx = 0, cy = 0;
    const pts = FACE_OVAL.map((idx) => {
      const p = { x: landmarks[idx].x * width, y: landmarks[idx].y * height };
      cx += p.x;
      cy += p.y;
      return p;
    });
    cx /= pts.length;
    cy /= pts.length;

    mCtx.save();
    if (blurPx > 0) mCtx.filter = `blur(${blurPx}px)`;
    mCtx.fillStyle = '#fff';
    mCtx.beginPath();
    pts.forEach((p, i) => {
      const px = cx + (p.x - cx) * (1 + expandRatio);
      const py = cy + (p.y - cy) * (1 + expandRatio);
      if (i === 0) mCtx.moveTo(px, py);
      else mCtx.lineTo(px, py);
    });
    mCtx.closePath();
    mCtx.fill();
    mCtx.restore();

    return mCtx.getImageData(0, 0, width, height).data;
  }

  /**
   * 1) シミ・ニキビ修復（周囲ピクセル平均＋質感ブレンドによる自然な修復）
   */
  function applyBlemishHealing(ctx, width, height, spots) {
    if (!spots || spots.length === 0) return;

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    for (const spot of spots) {
      const cx = Math.round(spot.x * width);
      const cy = Math.round(spot.y * height);
      const radius = Math.max(3, Math.round(spot.radiusRatio * Math.max(width, height)));
      const strength = spot.strength ?? 0.85;

      const outerR = Math.round(radius * 1.55);
      const innerR = Math.round(radius * 1.12);

      let sumR = 0, sumG = 0, sumB = 0, count = 0;
      const yMinS = Math.max(0, cy - outerR);
      const yMaxS = Math.min(height - 1, cy + outerR);
      const xMinS = Math.max(0, cx - outerR);
      const xMaxS = Math.min(width - 1, cx + outerR);

      for (let y = yMinS; y <= yMaxS; y++) {
        for (let x = xMinS; x <= xMaxS; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= innerR * innerR && d2 <= outerR * outerR) {
            const idx = (y * width + x) * 4;
            sumR += data[idx];
            sumG += data[idx + 1];
            sumB += data[idx + 2];
            count++;
          }
        }
      }
      if (count === 0) continue;

      const avgR = sumR / count;
      const avgG = sumG / count;
      const avgB = sumB / count;

      const yMin = Math.max(0, cy - radius);
      const yMax = Math.min(height - 1, cy + radius);
      const xMin = Math.max(0, cx - radius);
      const xMax = Math.min(width - 1, cx + radius);

      for (let y = yMin; y <= yMax; y++) {
        for (let x = xMin; x <= xMax; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist >= radius) continue;

          const t = 1 - dist / radius;
          const alpha = t * t * (3 - 2 * t) * strength;

          const refX = Math.min(width - 1, Math.max(0, Math.round(x + radius * 1.25)));
          const refY = Math.min(height - 1, Math.max(0, Math.round(y)));
          const refIdx = (refY * width + refX) * 4;
          const texR = (data[refIdx] - avgR) * 0.25;
          const texG = (data[refIdx + 1] - avgG) * 0.25;
          const texB = (data[refIdx + 2] - avgB) * 0.25;

          const idx = (y * width + x) * 4;
          data[idx] = clampByte(data[idx] * (1 - alpha) + (avgR + texR) * alpha);
          data[idx + 1] = clampByte(data[idx + 1] * (1 - alpha) + (avgG + texG) * alpha);
          data[idx + 2] = clampByte(data[idx + 2] * (1 - alpha) + (avgB + texB) * alpha);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  /**
   * 2) 輪郭・パーツ補正（背景固定・歪み防止対応の局所ワーピング：全15項目）
   */
  function applyReshapeWarp(ctx, width, height, landmarks, reshape, personMask) {
    if (!landmarks) return;
    const {
      slimFace = 0,
      cheekbone = 0,
      jawHide = 0,
      vChin = 0,
      chinLength = 0,
      hairline = 0,
      philtrum = 0,
      eyeSize = 0,
      eyeDistance = 0,
      eyeHeight = 0,
      eyeTilt = 0,
      noseSlim = 0,
      noseLength = 0,
      lipSize = 0,
      smileLift = 0,
      lockBackground,
    } = reshape;

    if (
      !slimFace &&
      !cheekbone &&
      !jawHide &&
      !vChin &&
      !chinLength &&
      !hairline &&
      !philtrum &&
      !eyeSize &&
      !eyeDistance &&
      !eyeHeight &&
      !eyeTilt &&
      !noseSlim &&
      !noseLength &&
      !lipSize &&
      !smileLift
    ) {
      return;
    }

    const pt = (idx) => ({
      x: landmarks[idx].x * width,
      y: landmarks[idx].y * height,
    });

    const leftTemple = pt(234);
    const rightTemple = pt(454);
    const faceW = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
    if (faceW < 10) return;

    const noseTip = pt(1);
    const chin = pt(152);
    const foreheadTop = pt(10);
    const faceCenter = {
      x: (leftTemple.x + rightTemple.x) * 0.5,
      y: (noseTip.y + chin.y) * 0.5,
    };

    const leftEyeCenter = landmarks.length > 468 ? pt(468) : midPoint(pt(33), pt(133));
    const rightEyeCenter = landmarks.length > 473 ? pt(473) : midPoint(pt(362), pt(263));

    const ops = [];

    // 1. 小顔（フェイスライン全体）
    if (slimFace > 0) {
      const s = (slimFace / 100) * 0.14;
      const leftPairs = [172, 136, 150, 58, 132];
      const rightPairs = [397, 365, 379, 288, 361];
      const r = faceW * 0.34;
      for (const i of [...leftPairs, ...rightPairs]) {
        const p = pt(i);
        ops.push({
          type: 'push',
          cx: p.x,
          cy: p.y,
          dx: (faceCenter.x - p.x) * s,
          dy: (faceCenter.y - p.y) * s * 0.25,
          r,
        });
      }
    }

    // 2. 頬骨すっきり
    if (cheekbone > 0) {
      const s = (cheekbone / 100) * 0.15;
      const r = faceW * 0.26;
      for (const i of [234, 93, 127, 454, 323, 356]) {
        const p = pt(i);
        ops.push({
          type: 'push',
          cx: p.x,
          cy: p.y,
          dx: (faceCenter.x - p.x) * s,
          dy: 0,
          r,
        });
      }
    }

    // 3. エラ隠し
    if (jawHide > 0) {
      const s = (jawHide / 100) * 0.18;
      const r = faceW * 0.24;
      for (const i of [172, 58, 136, 397, 288, 365]) {
        const p = pt(i);
        ops.push({
          type: 'push',
          cx: p.x,
          cy: p.y,
          dx: (faceCenter.x - p.x) * s,
          dy: -faceW * 0.01 * (jawHide / 100),
          r,
        });
      }
    }

    // 4. 顎シャープ（Vライン）
    if (vChin > 0) {
      const s = (vChin / 100) * 0.16;
      const r = faceW * 0.26;
      const leftJaw = pt(149);
      const rightJaw = pt(378);
      ops.push({
        type: 'push',
        cx: leftJaw.x,
        cy: leftJaw.y,
        dx: (chin.x - leftJaw.x) * s,
        dy: (chin.y - leftJaw.y) * s * 0.15,
        r,
      });
      ops.push({
        type: 'push',
        cx: rightJaw.x,
        cy: rightJaw.y,
        dx: (chin.x - rightJaw.x) * s,
        dy: (chin.y - rightJaw.y) * s * 0.15,
        r,
      });
      ops.push({
        type: 'push',
        cx: chin.x,
        cy: chin.y,
        dx: 0,
        dy: -faceW * 0.025 * (vChin / 100),
        r: faceW * 0.2,
      });
    }

    // 5. あごの長さ（-50短く / +50長く）
    if (chinLength !== 0) {
      const shiftY = (chinLength / 50) * faceW * 0.075;
      ops.push({
        type: 'push',
        cx: chin.x,
        cy: chin.y,
        dx: 0,
        dy: shiftY,
        r: faceW * 0.28,
      });
    }

    // 6. 生え際・おでこ調整（-50狭く / +50広く）
    if (hairline !== 0) {
      const shiftY = -(hairline / 50) * faceW * 0.085;
      for (const i of [10, 109, 338, 67, 297]) {
        const p = pt(i);
        ops.push({
          type: 'push',
          cx: p.x,
          cy: p.y,
          dx: 0,
          dy: shiftY,
          r: faceW * 0.28,
        });
      }
    }

    // 7. 人中短縮（鼻の下を縮める：上唇をわずかに上へ引き上げ）
    if (philtrum > 0) {
      const upperLip = pt(0);
      const liftY = -(philtrum / 100) * faceW * 0.045;
      ops.push({
        type: 'push',
        cx: upperLip.x,
        cy: upperLip.y,
        dx: 0,
        dy: liftY,
        r: faceW * 0.17,
      });
      // 下唇も少し連動させて自然な口元を保つ
      const lowerLip = pt(17);
      ops.push({
        type: 'push',
        cx: lowerLip.x,
        cy: lowerLip.y,
        dx: 0,
        dy: liftY * 0.55,
        r: faceW * 0.17,
      });
    }

    // 8. デカ目（左右の目を拡大）
    if (eyeSize > 0) {
      const eyeR = faceW * 0.16;
      const strength = (eyeSize / 100) * 0.26;
      ops.push({ type: 'scale', cx: leftEyeCenter.x, cy: leftEyeCenter.y, r: eyeR, strength });
      ops.push({ type: 'scale', cx: rightEyeCenter.x, cy: rightEyeCenter.y, r: eyeR, strength });
    }

    // 9. 目の距離（-50寄り目 / +50離れ目）
    if (eyeDistance !== 0) {
      const shiftX = (eyeDistance / 50) * faceW * 0.045;
      const r = faceW * 0.18;
      ops.push({ type: 'push', cx: leftEyeCenter.x, cy: leftEyeCenter.y, dx: -shiftX, dy: 0, r });
      ops.push({ type: 'push', cx: rightEyeCenter.x, cy: rightEyeCenter.y, dx: shiftX, dy: 0, r });
    }

    // 10. 目の高さ（-50下げて中顔面短縮 / +50上げ）
    if (eyeHeight !== 0) {
      const shiftY = -(eyeHeight / 50) * faceW * 0.04;
      const r = faceW * 0.19;
      ops.push({ type: 'push', cx: leftEyeCenter.x, cy: leftEyeCenter.y, dx: 0, dy: shiftY, r });
      ops.push({ type: 'push', cx: rightEyeCenter.x, cy: rightEyeCenter.y, dx: 0, dy: shiftY, r });
    }

    // 11. 目の傾き（-50タレ目 / +50ツリ目：目尻を上下）
    if (eyeTilt !== 0) {
      const leftOuter = pt(33);
      const rightOuter = pt(263);
      const shiftY = -(eyeTilt / 50) * faceW * 0.036;
      const r = faceW * 0.12;
      ops.push({ type: 'push', cx: leftOuter.x, cy: leftOuter.y, dx: 0, dy: shiftY, r });
      ops.push({ type: 'push', cx: rightOuter.x, cy: rightOuter.y, dx: 0, dy: shiftY, r });
    }

    // 12. 鼻を細く（小鼻縮小）
    if (noseSlim > 0) {
      const leftNostril = pt(129);
      const rightNostril = pt(358);
      const r = faceW * 0.13;
      const s = (noseSlim / 100) * 0.22;
      ops.push({
        type: 'push',
        cx: leftNostril.x,
        cy: leftNostril.y,
        dx: (noseTip.x - leftNostril.x) * s,
        dy: 0,
        r,
      });
      ops.push({
        type: 'push',
        cx: rightNostril.x,
        cy: rightNostril.y,
        dx: (noseTip.x - rightNostril.x) * s,
        dy: 0,
        r,
      });
    }

    // 13. 鼻の長さ（-50短く / +50長く）
    if (noseLength !== 0) {
      const shiftY = (noseLength / 50) * faceW * 0.048;
      ops.push({
        type: 'push',
        cx: noseTip.x,
        cy: noseTip.y,
        dx: 0,
        dy: shiftY,
        r: faceW * 0.16,
      });
    }

    // 14. 唇サイズ（-50小さく / +50ぷっくり）
    if (lipSize !== 0) {
      const lipCenter = midPoint(pt(13), pt(14));
      const strength = (lipSize / 50) * 0.18;
      ops.push({ type: 'scale', cx: lipCenter.x, cy: lipCenter.y, r: faceW * 0.15, strength });
    }

    // 15. 口角アップ
    if (smileLift > 0) {
      const leftCorner = pt(61);
      const rightCorner = pt(291);
      const r = faceW * 0.11;
      const lift = -faceW * 0.032 * (smileLift / 100);
      ops.push({ type: 'push', cx: leftCorner.x, cy: leftCorner.y, dx: 0, dy: lift, r });
      ops.push({ type: 'push', cx: rightCorner.x, cy: rightCorner.y, dx: 0, dy: lift, r });
    }

    if (ops.length === 0) return;

    let minX = width, minY = height, maxX = 0, maxY = 0;
    for (const op of ops) {
      minX = Math.min(minX, Math.floor(op.cx - op.r));
      minY = Math.min(minY, Math.floor(op.cy - op.r));
      maxX = Math.max(maxX, Math.ceil(op.cx + op.r));
      maxY = Math.max(maxY, Math.ceil(op.cy + op.r));
    }
    minX = Math.max(0, minX);
    minY = Math.max(0, minY);
    maxX = Math.min(width - 1, maxX);
    maxY = Math.min(height - 1, maxY);

    // 背景固定用の前景マスクを取得（Selfie Segmenter があれば優先、無ければ Face Oval マスク）
    let fgMaskData = null;
    const useLock = lockBackground !== false;
    if (useLock && !personMask) {
      fgMaskData = buildFaceOvalMask(width, height, landmarks, 0.16, 4);
    }

    const getFgAlpha = (px, py) => {
      if (!useLock) return 1.0;
      if (personMask) {
        return samplePersonMask(personMask, px, py, width, height);
      }
      const ix = Math.max(0, Math.min(width - 1, Math.round(px)));
      const iy = Math.max(0, Math.min(height - 1, Math.round(py)));
      return fgMaskData[(iy * width + ix) * 4] / 255;
    };

    const srcImg = ctx.getImageData(0, 0, width, height);
    const src = srcImg.data;
    const dstImg = new ImageData(new Uint8ClampedArray(src), width, height);
    const dst = dstImg.data;

    const sampleBilinear = (fxPos, fyPos) => {
      const x0 = Math.floor(fxPos);
      const y0 = Math.floor(fyPos);
      const cx0 = Math.max(0, Math.min(width - 1, x0));
      const cy0 = Math.max(0, Math.min(height - 1, y0));
      const x1 = Math.min(width - 1, cx0 + 1);
      const y1 = Math.min(height - 1, cy0 + 1);
      const fx = fxPos - x0;
      const fy = fyPos - y0;

      const i00 = (cy0 * width + cx0) * 4;
      const i10 = (cy0 * width + x1) * 4;
      const i01 = (y1 * width + cx0) * 4;
      const i11 = (y1 * width + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      return [
        src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11,
        src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11,
        src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11,
      ];
    };

    const maxRayDist = Math.ceil(faceW * 0.25);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        // 背景固定モード：もともと純粋な背景ピクセルは一切動かさない
        const origFg = getFgAlpha(x, y);
        if (useLock && origFg < 0.22) continue;

        let sx = x;
        let sy = y;

        for (let k = 0; k < ops.length; k++) {
          const op = ops[k];
          const dx = sx - op.cx;
          const dy = sy - op.cy;
          const r2 = op.r * op.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r2) continue;

          const falloff = 1 - d2 / r2;
          const w = falloff * falloff;

          if (op.type === 'push') {
            sx -= op.dx * w;
            sy -= op.dy * w;
          } else if (op.type === 'scale') {
            const factor = 1 - op.strength * w;
            sx = op.cx + dx * factor;
            sy = op.cy + dy * factor;
          }
        }

        if (sx === x && sy === y) continue;

        const outIdx = (y * width + x) * 4;

        if (useLock) {
          const warpedFg = getFgAlpha(sx, sy);

          if (warpedFg >= 0.55) {
            // ワープ先も人物（顔）の中 → そのままワープ画像を配置
            const [r, g, b] = sampleBilinear(sx, sy);
            dst[outIdx] = r;
            dst[outIdx + 1] = g;
            dst[outIdx + 2] = b;
          } else {
            // 小顔によって人物が内側に引っ込んで「隙間」が露出した領域
            // 顔中心から外側方向へレイを飛ばし、最も近い純粋な背景ピクセルで自然に埋める
            const dirX = x - faceCenter.x;
            const dirY = y - faceCenter.y;
            const len = Math.hypot(dirX, dirY) || 1;
            const ux = dirX / len;
            const uy = dirY / len;

            let bgR = src[outIdx];
            let bgG = src[outIdx + 1];
            let bgB = src[outIdx + 2];
            let foundBg = false;

            for (let step = 2; step <= maxRayDist; step += 2) {
              const bx = Math.round(x + ux * step);
              const by = Math.round(y + uy * step);
              if (bx < 0 || bx >= width || by < 0 || by >= height) break;
              if (getFgAlpha(bx, by) < 0.15) {
                const bi = (by * width + bx) * 4;
                bgR = src[bi];
                bgG = src[bi + 1];
                bgB = src[bi + 2];
                foundBg = true;
                break;
              }
            }

            if (foundBg) {
              // 輪郭の境界をなめらかにアンチエイリアス合成
              const fgBlend = Math.max(0, Math.min(1, (warpedFg - 0.15) / 0.4));
              if (fgBlend > 0.02) {
                const [wr, wg, wb] = sampleBilinear(sx, sy);
                dst[outIdx] = bgR * (1 - fgBlend) + wr * fgBlend;
                dst[outIdx + 1] = bgG * (1 - fgBlend) + wg * fgBlend;
                dst[outIdx + 2] = bgB * (1 - fgBlend) + wb * fgBlend;
              } else {
                dst[outIdx] = bgR;
                dst[outIdx + 1] = bgG;
                dst[outIdx + 2] = bgB;
              }
            }
          }
        } else {
          const [r, g, b] = sampleBilinear(sx, sy);
          dst[outIdx] = r;
          dst[outIdx + 1] = g;
          dst[outIdx + 2] = b;
        }
      }
    }

    ctx.putImageData(dstImg, 0, 0);
  }

  function midPoint(a, b) {
    return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
  }

  /**
   * 3) 美肌処理（高精度肌色抽出 + 適用範囲選択[顔のみ / 全身の肌 / 顔以外の肌のみ]）
   */
  function applySkinBeauty(ctx, width, height, beauty, landmarks, personMask) {
    const { smooth, whiten, skinWarmth, rosy, matte, scope = 'all' } = beauty;
    if (!smooth && !whiten && !skinWarmth && !rosy && !matte) return;

    const srcImg = ctx.getImageData(0, 0, width, height);
    const src = srcImg.data;

    let blurData = null;
    if (smooth > 0) {
      const blurCanvas = document.createElement('canvas');
      blurCanvas.width = width;
      blurCanvas.height = height;
      const bCtx = blurCanvas.getContext('2d');
      const blurRadius = Math.max(2, (smooth / 100) * Math.min(width, height) * 0.012);
      bCtx.filter = `blur(${blurRadius.toFixed(1)}px)`;
      bCtx.drawImage(ctx.canvas, 0, 0);
      blurData = bCtx.getImageData(0, 0, width, height).data;
    }

    // 顔範囲マスク（scope === 'face' または 'body' の切り替えに使用）
    let faceOvalMask = null;
    if (landmarks && (scope === 'face' || scope === 'body')) {
      faceOvalMask = buildFaceOvalMask(width, height, landmarks, 0.04, 10);
    }

    // 目・眉・唇のディテール保護マスク
    let protectMask = null;
    if (landmarks && scope !== 'body') {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = width;
      maskCanvas.height = height;
      const mCtx = maskCanvas.getContext('2d');
      mCtx.fillStyle = '#000';
      mCtx.fillRect(0, 0, width, height);

      const drawPoly = (indices, color, blurPx = 4) => {
        mCtx.save();
        mCtx.filter = `blur(${blurPx}px)`;
        mCtx.fillStyle = color;
        mCtx.beginPath();
        indices.forEach((idx, i) => {
          const px = landmarks[idx].x * width;
          const py = landmarks[idx].y * height;
          if (i === 0) mCtx.moveTo(px, py);
          else mCtx.lineTo(px, py);
        });
        mCtx.closePath();
        mCtx.fill();
        mCtx.restore();
      };

      const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
      const RIGHT_EYE = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
      const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
      const LEFT_BROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
      const RIGHT_BROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

      drawPoly(LEFT_EYE, '#fff', 4);
      drawPoly(RIGHT_EYE, '#fff', 4);
      drawPoly(LIPS, '#fff', 3);
      drawPoly(LEFT_BROW, '#ccc', 4);
      drawPoly(RIGHT_BROW, '#ccc', 4);

      protectMask = mCtx.getImageData(0, 0, width, height).data;
    }

    const smoothAmt = (smooth / 100) * 0.85;
    const whitenAmt = (whiten / 100) * 0.36;
    const warmthShift = (skinWarmth || 0) * 0.55;
    const rosyAmt = (rosy / 100) * 0.2;
    const matteAmt = (matte / 100) * 0.45;

    const useMulticlass = Boolean(personMask && personMask.isMulticlass);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let r = src[i];
        let g = src[i + 1];
        let b = src[i + 2];

        let skinScore = 0;

        if (useMulticlass) {
          // マルチクラスセグメンテーションで「顔の肌」「体の肌」のみを抽出し、「服」「背景」「髪」を完全除外
          const mw = personMask.width;
          const mh = personMask.height;
          const clothesProb = sampleMaskArray(personMask.clothes, mw, mh, x, y, width, height);
          if (clothesProb > 0.3) continue; // 服は絶対に色を変えない

          const pAlpha = sampleMaskArray(personMask.data, mw, mh, x, y, width, height);
          if (pAlpha < 0.25) continue; // 背景は絶対に色を変えない

          const faceProb = sampleMaskArray(personMask.faceSkin, mw, mh, x, y, width, height);
          const bodyProb = sampleMaskArray(personMask.bodySkin, mw, mh, x, y, width, height);

          let segSkin = 0;
          if (scope === 'face') {
            segSkin = faceProb;
          } else if (scope === 'body') {
            segSkin = bodyProb;
          } else {
            segSkin = Math.min(1, faceProb + bodyProb);
          }
          if (segSkin < 0.18) continue;

          // セグメンテーション確率と肌色スコアを掛け合わせ、境界を滑らかにする
          const colorSkin = computeSkinScore(r, g, b);
          const segWeight = Math.min(1, (segSkin - 0.15) / 0.45);
          // 影になった肌でも自然に効くよう、セグメンテーション確信度が高い場合は下限を少し確保
          skinScore = segWeight * Math.max(colorSkin, segSkin > 0.65 ? 0.45 : 0);
          // 服の境界付近は減衰
          skinScore *= Math.max(0, 1 - clothesProb * 2.5);
          if (skinScore <= 0.01) continue;
        } else {
          // フォールバック：色ベース肌抽出 + 人物マスク + FaceOvalマスク
          skinScore = computeSkinScore(r, g, b);
          if (skinScore <= 0.01) continue;

          if (personMask) {
            const pAlpha = samplePersonMask(personMask, x, y, width, height);
            if (pAlpha < 0.25) continue;
            skinScore *= Math.min(1, (pAlpha - 0.2) / 0.5);
          }

          if (faceOvalMask) {
            const faceWgt = faceOvalMask[i] / 255;
            if (scope === 'face') {
              skinScore *= faceWgt;
            } else if (scope === 'body') {
              skinScore *= 1 - faceWgt;
            }
            if (skinScore <= 0.01) continue;
          }
        }

        // 4. 目・眉・唇を保護
        if (protectMask) {
          const prot = protectMask[i] / 255;
          skinScore *= 1 - prot * 0.94;
          if (skinScore <= 0.01) continue;
        }

        // エッジ保存スムージング
        if (blurData) {
          const br = blurData[i];
          const bg = blurData[i + 1];
          const bb = blurData[i + 2];
          const diff = (Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb)) / 3;
          const edgeKeep = Math.exp(-(diff * diff) / (2 * 26 * 26));
          const blend = smoothAmt * skinScore * edgeKeep;

          r = r * (1 - blend) + br * blend;
          g = g * (1 - blend) + bg * blend;
          b = b * (1 - blend) + bb * blend;
        }

        // テカリ抑え
        if (matteAmt > 0) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 195) {
            const excess = ((lum - 195) / 60) * matteAmt * skinScore;
            const scale = 1 - excess * 0.22;
            r *= scale;
            g *= scale;
            b *= scale;
          }
        }

        // 肌の美白・トーンアップ
        if (whitenAmt > 0) {
          const w = whitenAmt * skinScore;
          r = r + (255 - r) * w * 0.55;
          g = g + (255 - g) * w * 0.58;
          b = b + (255 - b) * w * 0.65;
        }

        // 肌色トーン（透明感・ブルベ寄り ← → 暖かみ・イエベ寄り）
        if (warmthShift !== 0) {
          r += warmthShift * skinScore * 0.55;
          g += warmthShift * skinScore * 0.12;
          b -= warmthShift * skinScore * 0.65;
        }

        // 血色感
        if (rosyAmt > 0) {
          const rs = rosyAmt * skinScore;
          r = r + (255 - r) * rs * 0.36;
          g = g * (1 - rs * 0.06);
          b = b + (228 - b) * rs * 0.1;
        }

        src[i] = clampByte(r);
        src[i + 1] = clampByte(g);
        src[i + 2] = clampByte(b);
      }
    }

    ctx.putImageData(srcImg, 0, 0);
  }

  /**
   * 4) ハンドランドマークから自動爪マスクを生成
   */
  const FINGER_TIPS = [
    { dip: 3, tip: 4, widthRatio: 0.74 },   // 親指
    { dip: 7, tip: 8, widthRatio: 0.66 },   // 人差し指
    { dip: 11, tip: 12, widthRatio: 0.66 }, // 中指
    { dip: 15, tip: 16, widthRatio: 0.64 }, // 薬指
    { dip: 19, tip: 20, widthRatio: 0.58 }, // 小指
  ];

  function drawNailShapePath(ctx, rx, ry, shape) {
    ctx.beginPath();
    if (shape === 'square') {
      // スクエアオフ（角丸長方形）
      const r = Math.min(rx, ry) * 0.35;
      const x = -rx, y = -ry, w = rx * 2, h = ry * 2;
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    } else if (shape === 'oval') {
      // オーバル／アーモンド風（根元は丸く、先端側が少し細まる自然な爪形）
      ctx.moveTo(-rx, 0);
      ctx.bezierCurveTo(-rx, -ry * 1.02, rx * 0.25, -ry * 1.05, rx, 0);
      ctx.bezierCurveTo(rx * 0.25, ry * 1.05, -rx, ry * 1.02, -rx, 0);
      ctx.closePath();
    } else {
      // ラウンド（楕円）
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    }
  }

  function buildAutoNailMaskCanvas(width, height, handLandmarksList, nailParams) {
    if (!handLandmarksList || handLandmarksList.length === 0) return null;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');

    const scaleFactor = (nailParams.nailScale ?? 100) / 100;
    const offsetNorm = (nailParams.nailOffset ?? 0) / 100;
    const shape = nailParams.nailShape || 'oval';

    ctx.fillStyle = '#ffffff';
    ctx.filter = `blur(${Math.max(1.2, Math.min(width, height) * 0.0022).toFixed(1)}px)`;

    for (const hand of handLandmarksList) {
      if (!hand || hand.length < 21) continue;
      const wrist = { x: hand[0].x * width, y: hand[0].y * height };
      const midMcp = { x: hand[9].x * width, y: hand[9].y * height };
      const handSize = Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y);
      if (handSize < 12) continue;

      for (const f of FINGER_TIPS) {
        const dip = { x: hand[f.dip].x * width, y: hand[f.dip].y * height };
        const tip = { x: hand[f.tip].x * width, y: hand[f.tip].y * height };
        const vx = tip.x - dip.x;
        const vy = tip.y - dip.y;
        const segLen = Math.hypot(vx, vy);
        const angle = Math.atan2(vy, vx);

        // 指がカメラに正対して短く見える場合も手の基準サイズで下限を担保
        const rx = Math.max(segLen * 0.34, handSize * 0.048) * scaleFactor;
        const ry = rx * f.widthRatio;
        if (rx < 2.5) continue;

        // 指先(TIP)からわずかに第一関節側へ寄せた位置を爪中心にする
        const shift = (-0.28 + offsetNorm * 0.9) * rx * 2;
        const cx = tip.x + Math.cos(angle) * shift;
        const cy = tip.y + Math.sin(angle) * shift;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        drawNailShapePath(ctx, rx, ry, shape);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.filter = 'none';
    return c;
  }

  /**
   * 4) ネイルカラーチェンジ（自動爪検出マスク＋手動微調整マスクを合成して自然に色替え）
   */
  function applyNailColor(ctx, width, height, manualMaskCanvas, nailParams, handLandmarksList, personMask, manualEraseCanvas) {
    if (!nailParams || nailParams.intensity <= 0) return;

    const useAuto = nailParams.autoEnabled && handLandmarksList && handLandmarksList.length > 0;
    const hasManual = Boolean(manualMaskCanvas);
    if (!useAuto && !hasManual) return;

    // 合成マスクキャンバスを作成
    const combinedMask = document.createElement('canvas');
    combinedMask.width = width;
    combinedMask.height = height;
    const mCtx = combinedMask.getContext('2d');

    if (useAuto) {
      const autoMask = buildAutoNailMaskCanvas(width, height, handLandmarksList, nailParams);
      if (autoMask) mCtx.drawImage(autoMask, 0, 0, width, height);
    }
    if (hasManual) {
      mCtx.drawImage(manualMaskCanvas, 0, 0, width, height);
    }
    if (manualEraseCanvas) {
      mCtx.globalCompositeOperation = 'destination-out';
      mCtx.drawImage(manualEraseCanvas, 0, 0, width, height);
      mCtx.globalCompositeOperation = 'source-over';
    }

    const maskData = mCtx.getImageData(0, 0, width, height).data;

    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;

    const { r: nr, g: ng, b: nb } = hexToRgb(nailParams.color);
    const intensity = nailParams.intensity / 100;
    const sheer = (nailParams.sheer ?? 32) / 100;
    const gloss = (nailParams.gloss ?? 60) / 100;
    const guardSkin = Boolean(nailParams.smartSkinGuard);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const mAlpha = maskData[i + 3] / 255;
        if (mAlpha < 0.02) continue;

        let w = mAlpha * intensity;

        // 自動検出時、人物マスク外（背景）へのはみ出しを自動カット
        if (useAuto && personMask) {
          const pAlpha = samplePersonMask(personMask, x, y, width, height);
          if (pAlpha < 0.25) continue;
          w *= Math.min(1, (pAlpha - 0.2) / 0.45);
        }

        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];

        // スマート肌色ガード（ON時のみ）
        if (guardSkin) {
          const skin = computeSkinScore(r, g, b);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (skin > 0.62 && lum < 205) {
            w *= Math.max(0, 1 - (skin - 0.58) * 1.7);
          }
        }
        if (w < 0.01) continue;

        const lumNorm = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const shadeFactor = 0.44 + lumNorm * 0.7;
        const opaqueR = clampByte(nr * shadeFactor);
        const opaqueG = clampByte(ng * shadeFactor);
        const opaqueB = clampByte(nb * shadeFactor);

        const sheerR = ((r * nr) / 255) * 0.52 + (r * 0.42 + nr * 0.58) * 0.48;
        const sheerG = ((g * ng) / 255) * 0.52 + (g * 0.42 + ng * 0.58) * 0.48;
        const sheerB = ((b * nb) / 255) * 0.52 + (b * 0.42 + nb * 0.58) * 0.48;

        let outR = opaqueR * (1 - sheer) + sheerR * sheer;
        let outG = opaqueG * (1 - sheer) + sheerG * sheer;
        let outB = opaqueB * (1 - sheer) + sheerB * sheer;

        // トップコートツヤ（ジェルネイル感のハイライト）
        if (gloss > 0 && lumNorm > 0.58) {
          const spec = Math.pow((lumNorm - 0.58) / 0.42, 1.45) * gloss * 125;
          outR += spec;
          outG += spec;
          outB += spec;
        }

        d[i] = clampByte(r * (1 - w) + outR * w);
        d[i + 1] = clampByte(g * (1 - w) + outG * w);
        d[i + 2] = clampByte(b * (1 - w) + outB * w);
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  /**
   * 5) 背景ボカシ（人物抽出マスク＋ユーザーの手動調整マスクを使用）
   */
  function applyBackgroundBlur(ctx, width, height, bgMaskCanvas, bgBlurParams) {
    if (!bgMaskCanvas || !bgBlurParams || !bgBlurParams.enabled || bgBlurParams.strength <= 0) return;

    const blurPx = Math.max(1.5, (bgBlurParams.strength / 100) * Math.min(width, height) * 0.032);

    // ぼかし済み画像を作成
    const blurCanvas = document.createElement('canvas');
    blurCanvas.width = width;
    blurCanvas.height = height;
    const bCtx = blurCanvas.getContext('2d');
    bCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
    bCtx.drawImage(ctx.canvas, 0, 0);

    // 背景マスクで切り抜き（境界をわずかにフェザリングして自然なボケ境界に）
    const maskedBlur = document.createElement('canvas');
    maskedBlur.width = width;
    maskedBlur.height = height;
    const mCtx = maskedBlur.getContext('2d');
    mCtx.filter = 'blur(2px)';
    mCtx.drawImage(bgMaskCanvas, 0, 0, width, height);
    mCtx.filter = 'none';
    mCtx.globalCompositeOperation = 'source-in';
    mCtx.drawImage(blurCanvas, 0, 0);

    ctx.save();
    ctx.drawImage(maskedBlur, 0, 0);
    ctx.restore();
  }

  /**
   * 6) ボカシ・モザイク・油絵風レイヤー（ペンでなぞった箇所だけに非破壊適用）
   */
  function applyPrivacyLayer(ctx, width, height, mosaicMaskCanvas, mosaicParams) {
    if (!mosaicMaskCanvas || !mosaicParams || !mosaicParams.enabled) return;

    // マスクを現在解像度にスケールして有効範囲（バウンディングボックス）を算出
    const scaledMask = document.createElement('canvas');
    scaledMask.width = width;
    scaledMask.height = height;
    const smCtx = scaledMask.getContext('2d');
    smCtx.drawImage(mosaicMaskCanvas, 0, 0, width, height);
    const maskData = smCtx.getImageData(0, 0, width, height).data;

    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (maskData[(y * width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return;

    const pad = Math.max(16, Math.round(mosaicParams.size * 2));
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);
    const rw = maxX - minX + 1;
    const rh = maxY - minY + 1;

    const effectCanvas = document.createElement('canvas');
    effectCanvas.width = rw;
    effectCanvas.height = rh;
    const eCtx = effectCanvas.getContext('2d');

    const scaleRatio = Math.max(width, height) / 1080;
    const blockPx = Math.max(4, Math.round(mosaicParams.size * Math.max(0.7, scaleRatio)));

    if (mosaicParams.style === 'mosaic') {
      // ピクセルモザイク（縮小→ニアレストネイバー拡大）
      const sw = Math.max(1, Math.round(rw / blockPx));
      const sh = Math.max(1, Math.round(rh / blockPx));
      const tiny = document.createElement('canvas');
      tiny.width = sw;
      tiny.height = sh;
      tiny.getContext('2d').drawImage(ctx.canvas, minX, minY, rw, rh, 0, 0, sw, sh);

      eCtx.imageSmoothingEnabled = false;
      eCtx.drawImage(tiny, 0, 0, sw, sh, 0, 0, rw, rh);
    } else if (mosaicParams.style === 'blur') {
      // ガウスぼかし
      eCtx.filter = `blur(${Math.max(3, blockPx * 0.85).toFixed(1)}px)`;
      eCtx.drawImage(ctx.canvas, minX, minY, rw, rh, 0, 0, rw, rh);
      eCtx.filter = 'none';
    } else if (mosaicParams.style === 'oil') {
      // 油絵風ペイント（ヒストグラム最頻出輝度ビン平均による本格オイルペイント効果）
      // 処理速度と筆タッチの両立のため、領域が大きい場合は適度にスケールしてフィルタ適用
      const maxOilSide = 360;
      const oilScale = Math.min(1, maxOilSide / Math.max(rw, rh));
      const ow = Math.max(8, Math.round(rw * oilScale));
      const oh = Math.max(8, Math.round(rh * oilScale));

      const oilSrc = document.createElement('canvas');
      oilSrc.width = ow;
      oilSrc.height = oh;
      oilSrc.getContext('2d').drawImage(ctx.canvas, minX, minY, rw, rh, 0, 0, ow, oh);

      const srcImg = oilSrc.getContext('2d').getImageData(0, 0, ow, oh);
      const src = srcImg.data;
      const dstImg = new ImageData(ow, oh);
      const dst = dstImg.data;

      const radius = Math.max(2, Math.min(8, Math.round((mosaicParams.size / 48) * 6 + 2)));
      const levels = 14;
      const countBins = new Int32Array(levels);
      const sumR = new Int32Array(levels);
      const sumG = new Int32Array(levels);
      const sumB = new Int32Array(levels);

      for (let y = 0; y < oh; y++) {
        const y0 = Math.max(0, y - radius);
        const y1 = Math.min(oh - 1, y + radius);
        for (let x = 0; x < ow; x++) {
          const x0 = Math.max(0, x - radius);
          const x1 = Math.min(ow - 1, x + radius);

          countBins.fill(0);
          sumR.fill(0);
          sumG.fill(0);
          sumB.fill(0);

          for (let ny = y0; ny <= y1; ny++) {
            const rowOff = ny * ow;
            for (let nx = x0; nx <= x1; nx++) {
              const idx = (rowOff + nx) * 4;
              const r = src[idx];
              const g = src[idx + 1];
              const b = src[idx + 2];
              const bin = Math.min(levels - 1, ((r + g + b) * levels) / 768 | 0);
              countBins[bin]++;
              sumR[bin] += r;
              sumG[bin] += g;
              sumB[bin] += b;
            }
          }

          let maxBin = 0;
          let maxCnt = countBins[0];
          for (let bIdx = 1; bIdx < levels; bIdx++) {
            if (countBins[bIdx] > maxCnt) {
              maxCnt = countBins[bIdx];
              maxBin = bIdx;
            }
          }

          const outIdx = (y * ow + x) * 4;
          dst[outIdx] = sumR[maxBin] / maxCnt;
          dst[outIdx + 1] = sumG[maxBin] / maxCnt;
          dst[outIdx + 2] = sumB[maxBin] / maxCnt;
          dst[outIdx + 3] = 255;
        }
      }

      oilSrc.getContext('2d').putImageData(dstImg, 0, 0);
      eCtx.imageSmoothingEnabled = true;
      eCtx.drawImage(oilSrc, 0, 0, ow, oh, 0, 0, rw, rh);
    }

    // マスク形状で切り抜いて元画像に合成
    const maskedEffect = document.createElement('canvas');
    maskedEffect.width = rw;
    maskedEffect.height = rh;
    const meCtx = maskedEffect.getContext('2d');
    meCtx.drawImage(scaledMask, minX, minY, rw, rh, 0, 0, rw, rh);
    meCtx.globalCompositeOperation = 'source-in';
    meCtx.drawImage(effectCanvas, 0, 0);

    ctx.save();
    ctx.drawImage(maskedEffect, minX, minY);
    ctx.restore();
  }

  /**
   * 6.5) ⚡ フラッシュライト加工（非AI・人物強光＋背景暗転＋壁落ち影＋顔ストロボツヤ＋瞳反射＋粒状感）
   */
  function applyFlashLight(ctx, width, height, flash, landmarks, personMask) {
    if (!flash || flash.intensity <= 0) return;

    const power = flash.intensity / 100;
    const bgDarkAmt = ((flash.bgDarken ?? 55) / 100) * power;
    const faceSpecAmt = ((flash.faceSpec ?? 50) / 100) * power;
    const wallShadowAmt = ((flash.wallShadow ?? 45) / 100) * power;
    const grainAmt = ((flash.grain ?? 18) / 100) * power;
    const vigAmt = ((flash.vignette ?? 28) / 100) * power;
    const colorTemp = flash.colorTemp || 'cool';
    const shadowDir = flash.shadowDir || 'br';

    // 1. ピクセル単位：人物強光＋背景の距離減衰（暗転）＋硬めコントラスト＋壁落ち影＋粒状感
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;

    // 人物の中心（放射フォールオフの基準点：顔があれば鼻先、なければ中央やや上）
    const cx = landmarks ? landmarks[1].x * width : width * 0.5;
    const cy = landmarks ? landmarks[1].y * height : height * 0.42;
    const maxDist = Math.hypot(width, height) * 0.72;

    // 壁落ち影のオフセット（人物マスクをずらして背景側だけ落とす）
    const shadowShift = Math.max(8, Math.round(Math.min(width, height) * 0.028));
    let sOffX = shadowShift;
    let sOffY = Math.round(shadowShift * 0.65);
    if (shadowDir === 'bl') {
      sOffX = -shadowShift;
    } else if (shadowDir === 'center') {
      sOffX = 0;
      sOffY = Math.round(shadowShift * 0.45);
    }

    // 光の色味シフト
    let tintR = 0, tintG = 0, tintB = 0;
    if (colorTemp === 'cool') {
      tintR = -6 * power;
      tintG = 2 * power;
      tintB = 14 * power;
    } else if (colorTemp === 'warm') {
      tintR = 14 * power;
      tintG = 5 * power;
      tintB = -10 * power;
    }

    const contrastMul = 1 + 0.24 * power;
    // 再現性のある高速擬似乱数（フレーム間でチラつかないフィルム粒状感）
    let seed = 1337;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        let r = d[idx];
        let g = d[idx + 1];
        let b = d[idx + 2];

        const distRatio = Math.min(1, Math.hypot(x - cx, y - cy) / maxDist);
        const radialFalloff = Math.max(0, 1 - distRatio * distRatio * 0.85);

        let pAlpha = radialFalloff;
        if (personMask) {
          pAlpha = samplePersonMask(personMask, x, y, width, height);
        }

        if (pAlpha >= 0.35) {
          // 手前（人物）：ストロボ直当ての強光＋ハイライト強調＋硬いコントラスト
          const fgW = Math.min(1, (pAlpha - 0.3) / 0.45);
          const lift = (22 + 24 * radialFalloff) * power * fgW;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          // 明るい肌やハイライトがパキッと光る（ストロボ感）
          const specBoost = lum > 0.52 ? Math.pow((lum - 0.52) / 0.48, 1.35) * 44 * power * fgW : 0;

          r = (r + lift + specBoost - 128) * (1 + (contrastMul - 1) * fgW) + 128 + tintR * fgW;
          g = (g + lift + specBoost - 128) * (1 + (contrastMul - 1) * fgW) + 128 + tintG * fgW;
          b = (b + lift + specBoost - 128) * (1 + (contrastMul - 1) * fgW) + 128 + tintB * fgW;
        }

        if (pAlpha < 0.75) {
          // 背景：距離減衰で暗く落とす
          const bgW = Math.min(1, (0.75 - pAlpha) / 0.5);
          let darkFactor = 1 - bgDarkAmt * (0.48 + 0.28 * distRatio) * bgW;

          // 壁への落ち影（人物マスクをオフセット参照して背景側だけくっきり暗くする）
          if (personMask && wallShadowAmt > 0.02) {
            const sx = x - sOffX;
            const sy = y - sOffY;
            if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
              const shiftedPerson = samplePersonMask(personMask, sx, sy, width, height);
              if (shiftedPerson > 0.45) {
                const shW = Math.min(1, (shiftedPerson - 0.4) / 0.4) * bgW;
                darkFactor *= 1 - wallShadowAmt * 0.62 * shW;
              }
            }
          }

          r *= darkFactor;
          g *= darkFactor;
          b *= darkFactor;
        }

        // フィルム粒状感（グレイン）
        if (grainAmt > 0.01) {
          seed = (seed * 1664525 + 1013904223) | 0;
          const noise = (((seed >>> 24) & 255) / 127.5 - 1) * 28 * grainAmt;
          r += noise;
          g += noise;
          b += noise;
        }

        d[idx] = clampByte(r);
        d[idx + 1] = clampByte(g);
        d[idx + 2] = clampByte(b);
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // 2. 顔の中心ストロボ反射＆ツヤ（おでこ・鼻筋・鼻先・頬骨・顎先）＋瞳の強いフラッシュ光点
    if (landmarks) {
      const pt = (i) => ({ x: landmarks[i].x * width, y: landmarks[i].y * height });
      const faceW = Math.hypot(pt(454).x - pt(234).x, pt(454).y - pt(234).y);

      if (faceW > 15 && faceSpecAmt > 0.02) {
        const hiRgb =
          colorTemp === 'cool'
            ? '240, 248, 255'
            : colorTemp === 'warm'
              ? '255, 246, 234'
              : '255, 255, 255';

        const drawSpecSpot = (idx, radiusRatio, alphaMul) => {
          const p = pt(idx);
          const rad = Math.max(4, faceW * radiusRatio);
          const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, rad);
          grad.addColorStop(0, `rgba(${hiRgb}, ${(faceSpecAmt * alphaMul).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(${hiRgb}, ${(faceSpecAmt * alphaMul * 0.35).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${hiRgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        };

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        drawSpecSpot(151, 0.16, 0.42); // おでこ中央
        drawSpecSpot(4, 0.075, 0.52);  // 鼻先ツヤ
        drawSpecSpot(6, 0.06, 0.36);   // 鼻筋上部
        drawSpecSpot(117, 0.11, 0.34); // 左頬骨
        drawSpecSpot(346, 0.11, 0.34); // 右頬骨
        drawSpecSpot(152, 0.08, 0.28); // 顎先
        ctx.restore();
      }

      // 瞳のフラッシュ反射（くっきりした白いストロボキャッチライト）
      if (landmarks.length >= 478 && faceW > 20) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const [cIdx, rimIdx] of [
          [468, 469],
          [473, 474],
        ]) {
          const c = pt(cIdx);
          const rPt = pt(rimIdx);
          const ir = Math.hypot(rPt.x - c.x, rPt.y - c.y);
          if (ir < 2) continue;
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.88 * power).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(c.x - ir * 0.22, c.y - ir * 0.22, Math.max(1.4, ir * 0.24), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 3. フラッシュ周辺減光（ビネット）
    if (vigAmt > 0.01) {
      drawVignetteOverlay(ctx, width, height, vigAmt);
    }
  }

  function drawVignetteOverlay(ctx, width, height, strength) {
    if (strength <= 0) return;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const innerR = Math.min(width, height) * 0.34;
    const outerR = Math.hypot(width, height) * 0.62;
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.65, `rgba(0, 0, 0, ${(strength * 0.28).toFixed(3)})`);
    grad.addColorStop(1, `rgba(0, 0, 0, ${(strength * 0.72).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  /**
   * 7) 全体の色補正・フィルター・ビネット・シャープネス
   */
  function applyToneAdjustments(ctx, width, height, tone) {
    const { brightness, contrast, saturation, warmth, tint, fade, sharpen, vignette = 0 } = tone;
    const hasColor = brightness || contrast || saturation || warmth || tint || fade;

    if (hasColor) {
      const imgData = ctx.getImageData(0, 0, width, height);
      const d = imgData.data;

      const brightOffset = brightness * 1.8;
      const contrastFactor = Math.pow((contrast + 100) / 100, 1.35);
      const satFactor = 1 + saturation / 50;
      const warmShift = warmth * 0.65;
      const tintShift = tint * 0.55;
      const fadeAmt = fade / 100;

      for (let i = 0; i < d.length; i += 4) {
        let r = d[i];
        let g = d[i + 1];
        let b = d[i + 2];

        r += brightOffset;
        g += brightOffset;
        b += brightOffset;

        r = (r - 128) * contrastFactor + 128;
        g = (g - 128) * contrastFactor + 128;
        b = (b - 128) * contrastFactor + 128;

        r += warmShift + tintShift * 0.45;
        g -= tintShift * 0.55;
        b -= warmShift - tintShift * 0.35;

        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        r = gray + (r - gray) * satFactor;
        g = gray + (g - gray) * satFactor;
        b = gray + (b - gray) * satFactor;

        if (fadeAmt > 0) {
          const lift = fadeAmt * 46;
          r = r * (1 - fadeAmt * 0.18) + lift;
          g = g * (1 - fadeAmt * 0.18) + lift;
          b = b * (1 - fadeAmt * 0.16) + lift;
        }

        d[i] = clampByte(r);
        d[i + 1] = clampByte(g);
        d[i + 2] = clampByte(b);
      }

      ctx.putImageData(imgData, 0, 0);
    }

    if (sharpen > 0) {
      const amount = (sharpen / 100) * 0.65;
      const srcImg = ctx.getImageData(0, 0, width, height);
      const src = srcImg.data;

      const blurCanvas = document.createElement('canvas');
      blurCanvas.width = width;
      blurCanvas.height = height;
      const bCtx = blurCanvas.getContext('2d');
      bCtx.filter = 'blur(1.2px)';
      bCtx.drawImage(ctx.canvas, 0, 0);
      const blur = bCtx.getImageData(0, 0, width, height).data;

      for (let i = 0; i < src.length; i += 4) {
        src[i] = clampByte(src[i] + (src[i] - blur[i]) * amount);
        src[i + 1] = clampByte(src[i + 1] + (src[i + 1] - blur[i + 1]) * amount);
        src[i + 2] = clampByte(src[i + 2] + (src[i + 2] - blur[i + 2]) * amount);
      }
      ctx.putImageData(srcImg, 0, 0);
    }

    if (vignette > 0) {
      drawVignetteOverlay(ctx, width, height, vignette / 100);
    }
  }

  PB.applyBlemishHealing = applyBlemishHealing;
  PB.applyReshapeWarp = applyReshapeWarp;
  PB.applySkinBeauty = applySkinBeauty;
  PB.applyNailColor = applyNailColor;
  PB.applyBackgroundBlur = applyBackgroundBlur;
  PB.applyPrivacyLayer = applyPrivacyLayer;
  PB.applyFlashLight = applyFlashLight;
  PB.applyToneAdjustments = applyToneAdjustments;
})(window.PureBeauty);
