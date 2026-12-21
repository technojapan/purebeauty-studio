// MediaPipe 478点ランドマーク連動のフルメイク描画エンジン
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
// ランドマークインデックス定義
const LIPS_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const LIPS_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

const LEFT_EYE_POLY = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE_POLY = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];

// 上まぶたライン（目頭 → 目尻）
const LEFT_EYE_UPPER = [133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_EYE_UPPER = [362, 398, 384, 385, 386, 387, 388, 466, 263];

// 下まぶたライン（目頭 → 目尻）
const LEFT_EYE_LOWER = [133, 155, 154, 153, 145, 144, 163, 7, 33];
const RIGHT_EYE_LOWER = [362, 382, 381, 380, 374, 373, 390, 249, 263];

// 眉ポリゴン
const LEFT_BROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_BROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

// フェイスライン（シェーディング用）
const LEFT_JAW = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148];
const RIGHT_JAW = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377];

// 鼻筋
const NOSE_BRIDGE = [168, 6, 197, 195, 5, 4];

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function rgbaStr(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getPt(landmarks, idx, w, h) {
  return { x: landmarks[idx].x * w, y: landmarks[idx].y * h };
}

function tracePoly(ctx, landmarks, indices, w, h) {
  indices.forEach((idx, i) => {
    const p = getPt(landmarks, idx, w, h);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

/**
 * 顔ランドマークを使う全メイク＆パーツ美肌（クマ消し・歯のホワイトニング）を適用
 */
function applyMakeupEffects(ctx, width, height, landmarks, beauty, makeup) {
  if (!landmarks) return;

  const leftTemple = getPt(landmarks, 234, width, height);
  const rightTemple = getPt(landmarks, 454, width, height);
  const faceW = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
  if (faceW < 15) return;

  // 1. クマ消し（目元ブライトニング）& ほうれい線消し
  if (beauty.underEye > 0) {
    drawUnderEyeConcealer(ctx, width, height, landmarks, faceW, beauty.underEye / 100);
  }
  if (beauty.nasolabial > 0) {
    drawNasolabialConcealer(ctx, width, height, landmarks, faceW, beauty.nasolabial / 100);
  }

  // 2. 歯のホワイトニング
  if (beauty.teethWhiten > 0) {
    drawTeethWhitening(ctx, width, height, landmarks, beauty.teethWhiten / 100);
  }

  // 3. シェーディング＆ハイライト（立体感）
  if (makeup.contourIntensity > 0) {
    drawContour(ctx, width, height, landmarks, faceW, makeup.contourIntensity / 100);
  }
  if (makeup.highlightIntensity > 0) {
    drawHighlight(ctx, width, height, landmarks, faceW, makeup.highlightIntensity / 100);
  }

  // 4. チーク
  if (makeup.blushIntensity > 0) {
    drawBlush(ctx, width, height, landmarks, faceW, makeup);
  }

  // 5. アイシャドウ & 涙袋
  if (makeup.eyeshadowIntensity > 0) {
    drawEyeshadow(ctx, width, height, landmarks, faceW, makeup);
  }
  if (makeup.aegyoSal > 0) {
    drawAegyoSal(ctx, width, height, landmarks, faceW, makeup.aegyoSal / 100);
  }

  // 6. カラコン & 瞳の輝き
  if (makeup.contactsIntensity > 0 || makeup.eyeSparkle > 0) {
    drawEyeContactsAndSparkle(ctx, width, height, landmarks, faceW, makeup);
  }

  // 7. アイライン
  if (makeup.eyelinerIntensity > 0) {
    drawEyeliner(ctx, width, height, landmarks, faceW, makeup);
  }

  // 8. アイブロウ（眉）
  if (makeup.eyebrowIntensity > 0) {
    drawEyebrows(ctx, width, height, landmarks, faceW, makeup);
  }

  // 9. リップ（口紅＋グロス）
  if (makeup.lipIntensity > 0) {
    drawLips(ctx, width, height, landmarks, faceW, makeup);
  }
}

/**
 * クマ消し（下まぶた下の影を自然にトーンアップ）
 */
function drawUnderEyeConcealer(ctx, w, h, lm, faceW, intensity) {
  const drawSide = (lowerIndices) => {
    const pts = lowerIndices.map((i) => getPt(lm, i, w, h));
    const offset = faceW * 0.048;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = `blur(${Math.max(4, faceW * 0.032).toFixed(1)}px)`;
    ctx.fillStyle = `rgba(255, 232, 220, ${(intensity * 0.28).toFixed(3)})`;
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y + offset * 0.35);
      else ctx.lineTo(p.x, p.y + offset * 0.35);
    });
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      ctx.lineTo(p.x, p.y + offset * 1.45);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawSide(LEFT_EYE_LOWER);
  drawSide(RIGHT_EYE_LOWER);
}

/**
 * ほうれい線消し（小鼻脇〜口角外側の影ラインを自然に明るく飛ばす）
 */
function drawNasolabialConcealer(ctx, w, h, lm, faceW, intensity) {
  const LEFT_FOLD = [129, 203, 206, 216, 212];
  const RIGHT_FOLD = [358, 423, 426, 436, 432];

  const drawFold = (indices) => {
    const pts = indices.map((i) => getPt(lm, i, w, h));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = `blur(${Math.max(4, faceW * 0.026).toFixed(1)}px)`;
    ctx.strokeStyle = `rgba(255, 236, 224, ${(intensity * 0.28).toFixed(3)})`;
    ctx.lineWidth = Math.max(4, faceW * 0.042);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  };

  drawFold(LEFT_FOLD);
  drawFold(RIGHT_FOLD);
}

/**
 * 歯のホワイトニング（口内領域の黄ばみを抑えつつ明るくする）
 */
function drawTeethWhitening(ctx, w, h, lm, intensity) {
  // 口が開いているかチェック（上下内側リップの距離）
  const topInner = getPt(lm, 13, w, h);
  const botInner = getPt(lm, 14, w, h);
  const mouthOpen = Math.hypot(topInner.x - botInner.x, topInner.y - botInner.y);
  if (mouthOpen < 3) return;

  // 口内バウンディングボックス
  const pts = LIPS_INNER.map((i) => getPt(lm, i, w, h));
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (const p of pts) {
    minX = Math.min(minX, Math.floor(p.x));
    minY = Math.min(minY, Math.floor(p.y));
    maxX = Math.max(maxX, Math.ceil(p.x));
    maxY = Math.max(maxY, Math.ceil(p.y));
  }
  minX = Math.max(0, minX);
  minY = Math.max(0, minY);
  maxX = Math.min(w - 1, maxX);
  maxY = Math.min(h - 1, maxY);

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 2 || bh <= 2) return;

  // 口内マスク生成
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = bw;
  maskCanvas.height = bh;
  const mCtx = maskCanvas.getContext('2d');
  mCtx.fillStyle = '#fff';
  mCtx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) mCtx.moveTo(p.x - minX, p.y - minY);
    else mCtx.lineTo(p.x - minX, p.y - minY);
  });
  mCtx.closePath();
  mCtx.fill();

  const maskData = mCtx.getImageData(0, 0, bw, bh).data;
  const imgData = ctx.getImageData(minX, minY, bw, bh);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const m = maskData[i] / 255;
    if (m < 0.2) continue;

    const r = d[i], g = d[i + 1], b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // 歯らしい明るい領域だけを対象にする（口内の暗い影には作用させない）
    if (lum < 110) continue;

    const toothWeight = Math.min(1, (lum - 110) / 80) * m * intensity;
    // 彩度を落としつつ白くトーンアップ
    const target = Math.min(255, lum + 38 * toothWeight);
    d[i] = r * (1 - toothWeight * 0.65) + target * (toothWeight * 0.65);
    d[i + 1] = g * (1 - toothWeight * 0.65) + target * (toothWeight * 0.65);
    d[i + 2] = b * (1 - toothWeight * 0.72) + Math.min(255, target + 6) * (toothWeight * 0.72);
  }

  ctx.putImageData(imgData, minX, minY);
}

/**
 * リップ（口紅＋グロスツヤ）
 */
function drawLips(ctx, w, h, lm, faceW, makeup) {
  const intensity = makeup.lipIntensity / 100;
  const gloss = (makeup.lipGloss ?? 25) / 100;
  const color = makeup.lipColor || '#e86f7c';

  const blurPx = Math.max(1.5, faceW * 0.008);

  // 乗算レイヤーで自然な発色
  ctx.save();
  ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = rgbaStr(color, intensity * 0.62);
  ctx.beginPath();
  tracePoly(ctx, lm, LIPS_OUTER, w, h);
  tracePoly(ctx, lm, LIPS_INNER, w, h);
  ctx.fill('evenodd');
  ctx.restore();

  // ソフトライトで明るさと鮮やかさを少し補完
  ctx.save();
  ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = rgbaStr(color, intensity * 0.55);
  ctx.beginPath();
  tracePoly(ctx, lm, LIPS_OUTER, w, h);
  tracePoly(ctx, lm, LIPS_INNER, w, h);
  ctx.fill('evenodd');
  ctx.restore();

  // グロス（下唇中央と上唇の山にツヤハイライト）
  if (gloss > 0.05) {
    const lowerMid = getPt(lm, 17, w, h);
    const innerLow = getPt(lm, 14, w, h);
    const glossX = (lowerMid.x + innerLow.x) * 0.5;
    const glossY = (lowerMid.y + innerLow.y) * 0.52;
    const gxR = faceW * 0.085;
    const gyR = faceW * 0.024;

    ctx.save();
    // 唇の形状でクリップ
    ctx.beginPath();
    tracePoly(ctx, lm, LIPS_OUTER, w, h);
    tracePoly(ctx, lm, LIPS_INNER, w, h);
    ctx.clip('evenodd');

    ctx.globalCompositeOperation = 'screen';
    ctx.filter = `blur(${Math.max(2, faceW * 0.012).toFixed(1)}px)`;
    const grad = ctx.createRadialGradient(glossX, glossY, 1, glossX, glossY, gxR);
    grad.addColorStop(0, `rgba(255, 255, 255, ${(gloss * intensity * 0.55).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(glossX, glossY, gxR, gyR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * チーク（5スタイル対応：ナチュラル / 目の下 / 横長＆鼻またぎ / 韓国風ブラー広め / 斜め）
 */
function drawBlush(ctx, w, h, lm, faceW, makeup) {
  const intensity = makeup.blushIntensity / 100;
  const color = makeup.blushColor || '#f5a9bc';
  const style = makeup.blushStyle || 'natural';

  let leftCenter, rightCenter, rx, ry, angleL = 0, angleR = 0;

  if (style === 'igari') {
    const le = getPt(lm, 118, w, h);
    const re = getPt(lm, 347, w, h);
    leftCenter = { x: le.x, y: le.y + faceW * 0.02 };
    rightCenter = { x: re.x, y: re.y + faceW * 0.02 };
    rx = faceW * 0.14;
    ry = faceW * 0.085;
  } else if (style === 'nose_bridge') {
    // 日本アイドル定番：横長＆鼻またぎチーク
    const le = getPt(lm, 118, w, h);
    const re = getPt(lm, 347, w, h);
    leftCenter = { x: le.x, y: le.y + faceW * 0.03 };
    rightCenter = { x: re.x, y: re.y + faceW * 0.03 };
    rx = faceW * 0.17;
    ry = faceW * 0.085;
  } else if (style === 'blur_wide') {
    // 韓国アイドル定番：内側からにじむ広めブラーチーク
    const lc = getPt(lm, 50, w, h);
    const rc = getPt(lm, 280, w, h);
    leftCenter = { x: lc.x, y: lc.y - faceW * 0.015 };
    rightCenter = { x: rc.x, y: rc.y - faceW * 0.015 };
    rx = faceW * 0.19;
    ry = faceW * 0.15;
  } else if (style === 'diagonal') {
    const lc = getPt(lm, 123, w, h);
    const rc = getPt(lm, 352, w, h);
    leftCenter = { x: lc.x + faceW * 0.02, y: lc.y + faceW * 0.02 };
    rightCenter = { x: rc.x - faceW * 0.02, y: rc.y + faceW * 0.02 };
    rx = faceW * 0.15;
    ry = faceW * 0.075;
    angleL = -0.38;
    angleR = 0.38;
  } else {
    const lc = getPt(lm, 50, w, h);
    const rc = getPt(lm, 280, w, h);
    leftCenter = lc;
    rightCenter = rc;
    rx = faceW * 0.145;
    ry = faceW * 0.11;
  }

  const drawCheek = (center, angle, customRx = rx, customRy = ry, mul = 1.0) => {
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(angle);
    ctx.scale(1, customRy / customRx);

    const grad = ctx.createRadialGradient(0, 0, customRx * 0.05, 0, 0, customRx);
    grad.addColorStop(0, rgbaStr(color, intensity * 0.42 * mul));
    grad.addColorStop(0.55, rgbaStr(color, intensity * 0.2 * mul));
    grad.addColorStop(1, rgbaStr(color, 0));

    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, customRx, 0, Math.PI * 2);
    ctx.fill();

    const grad2 = ctx.createRadialGradient(0, 0, customRx * 0.05, 0, 0, customRx);
    grad2.addColorStop(0, rgbaStr(color, intensity * 0.26 * mul));
    grad2.addColorStop(1, rgbaStr(color, 0));
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = grad2;
    ctx.beginPath();
    ctx.arc(0, 0, customRx, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  drawCheek(leftCenter, angleL);
  drawCheek(rightCenter, angleR);

  // 横長＆鼻またぎスタイル時は鼻筋中央〜鼻先にもごく薄く血色を繋げる
  if (style === 'nose_bridge') {
    const noseMid = getPt(lm, 195, w, h);
    const noseTip = getPt(lm, 4, w, h);
    drawCheek(noseMid, 0, faceW * 0.095, faceW * 0.05, 0.55);
    drawCheek(noseTip, 0, faceW * 0.055, faceW * 0.04, 0.38);
  }
}

/**
 * 涙袋（黒目下の自然なハイライト＋極薄トープ影ライン）
 */
function drawAegyoSal(ctx, w, h, lm, faceW, intensity) {
  const drawSide = (lowerIndices) => {
    const pts = lowerIndices.map((i) => getPt(lm, i, w, h));
    const bagH = faceW * 0.032;

    // 1. ぷっくりハイライト（下まぶた直下）
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = `blur(${Math.max(2.5, faceW * 0.014).toFixed(1)}px)`;
    ctx.strokeStyle = `rgba(255, 244, 238, ${(intensity * 0.42).toFixed(3)})`;
    ctx.lineWidth = Math.max(2, bagH * 0.85);
    ctx.lineCap = 'round';
    ctx.beginPath();
    // 目頭〜目尻の中央付近を強調
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      if (i === 1) ctx.moveTo(p.x, p.y + bagH * 0.55);
      else ctx.lineTo(p.x, p.y + bagH * 0.55);
    }
    ctx.stroke();
    ctx.restore();

    // 2. 極薄の涙袋影ライン（トープグレー系でリアルに）
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${Math.max(2, faceW * 0.011).toFixed(1)}px)`;
    ctx.strokeStyle = `rgba(128, 102, 96, ${(intensity * 0.34).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, faceW * 0.008);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const curve = Math.sin(((i - 1) / (pts.length - 3)) * Math.PI);
      const yOff = bagH * (0.95 + 0.35 * curve);
      if (i === 1) ctx.moveTo(p.x, p.y + yOff);
      else ctx.lineTo(p.x, p.y + yOff);
    }
    ctx.stroke();
    ctx.restore();
  };

  drawSide(LEFT_EYE_LOWER);
  drawSide(RIGHT_EYE_LOWER);
}

/**
 * アイシャドウ（上まぶたグラデーション＋目を開いた領域の保護）
 */
function drawEyeshadow(ctx, w, h, lm, faceW, makeup) {
  const intensity = makeup.eyeshadowIntensity / 100;
  const color = makeup.eyeshadowColor || '#8b5e4b';

  const drawSide = (upperIndices, eyePolyIndices, isLeft) => {
    const pts = upperIndices.map((i) => getPt(lm, i, w, h));
    const lift = faceW * 0.048;

    // 目の内側を除外して、上まぶただけに塗るための一時キャンバス
    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tCtx = temp.getContext('2d');

    tCtx.filter = `blur(${Math.max(4, faceW * 0.025).toFixed(1)}px)`;
    tCtx.fillStyle = rgbaStr(color, intensity * 0.68);
    tCtx.beginPath();
    // 下辺：上まつ毛ライン
    pts.forEach((p, i) => {
      if (i === 0) tCtx.moveTo(p.x, p.y);
      else tCtx.lineTo(p.x, p.y);
    });
    // 目尻側をわずかに外へ広げる
    const outer = pts[pts.length - 1];
    const dir = isLeft ? -1 : 1;
    tCtx.lineTo(outer.x + dir * faceW * 0.028, outer.y - lift * 0.55);

    // 上辺：まぶたアーチ
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const arch = Math.sin((i / (pts.length - 1)) * Math.PI);
      tCtx.lineTo(p.x, p.y - lift * (0.45 + 0.85 * arch));
    }
    tCtx.closePath();
    tCtx.fill();

    // 目の内側（白目・黒目）をくり抜く
    tCtx.globalCompositeOperation = 'destination-out';
    tCtx.filter = 'blur(1.5px)';
    tCtx.fillStyle = '#000';
    tCtx.beginPath();
    tracePoly(tCtx, lm, eyePolyIndices, w, h);
    tCtx.fill();

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(temp, 0, 0);
    ctx.restore();
  };

  drawSide(LEFT_EYE_UPPER, LEFT_EYE_POLY, true);
  drawSide(RIGHT_EYE_UPPER, RIGHT_EYE_POLY, false);
}

/**
 * アイライン（上まつ毛ライン＋目尻ウィング）
 */
function drawEyeliner(ctx, w, h, lm, faceW, makeup) {
  const intensity = makeup.eyelinerIntensity / 100;
  const color = makeup.eyelinerColor || '#2a1d18';
  const wing = (makeup.eyelinerWing ?? 40) / 100;

  const drawSide = (upperIndices, isLeft) => {
    const pts = upperIndices.map((i) => getPt(lm, i, w, h));
    const lineW = Math.max(1.2, faceW * 0.011);

    ctx.save();
    ctx.strokeStyle = rgbaStr(color, intensity * 0.85);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.filter = `blur(${Math.max(0.6, faceW * 0.003).toFixed(1)}px)`;

    // 目頭は細く、目尻に向かって少し太く描く
    for (let i = 0; i < pts.length - 1; i++) {
      const ratio = i / (pts.length - 1);
      ctx.lineWidth = lineW * (0.45 + ratio * 0.95);
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y - lineW * 0.25);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y - lineW * 0.25);
      ctx.stroke();
    }

    // 目尻ウィング（跳ね上げ／延長）
    if (wing > 0.05) {
      const outer = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      const dirX = isLeft ? -1 : 1;
      const wingLen = faceW * 0.038 * wing;
      const endX = outer.x + dirX * wingLen;
      const endY = outer.y - wingLen * 0.28;

      ctx.fillStyle = rgbaStr(color, intensity * 0.82);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y - lineW * 0.65);
      ctx.lineTo(outer.x, outer.y - lineW * 0.75);
      ctx.lineTo(endX, endY);
      ctx.lineTo(outer.x, outer.y + lineW * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  drawSide(LEFT_EYE_UPPER, true);
  drawSide(RIGHT_EYE_UPPER, false);
}

/**
 * アイブロウ（眉の色味補整）
 */
function drawEyebrows(ctx, w, h, lm, faceW, makeup) {
  const intensity = makeup.eyebrowIntensity / 100;
  const color = makeup.eyebrowColor || '#3d2c24';

  const drawBrow = (indices) => {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${Math.max(2.5, faceW * 0.014).toFixed(1)}px)`;
    ctx.fillStyle = rgbaStr(color, intensity * 0.58);
    ctx.beginPath();
    tracePoly(ctx, lm, indices, w, h);
    ctx.fill();
    ctx.restore();
  };

  drawBrow(LEFT_BROW);
  drawBrow(RIGHT_BROW);
}

/**
 * カラコン（虹彩着色＋フチ）＆ 瞳の輝き（キャッチライト）
 */
function drawEyeContactsAndSparkle(ctx, w, h, lm, faceW, makeup) {
  // 478点モデル（虹彩ランドマーク468〜477）があるか確認
  if (lm.length < 478) return;

  const contactsIntensity = (makeup.contactsIntensity || 0) / 100;
  const sparkle = (makeup.eyeSparkle || 0) / 100;
  const color = makeup.contactsColor || '#6b4228';

  const drawEye = (centerIdx, rimIndices, eyePolyIndices) => {
    const center = getPt(lm, centerIdx, w, h);
    let radius = 0;
    for (const ri of rimIndices) {
      const rp = getPt(lm, ri, w, h);
      radius += Math.hypot(rp.x - center.x, rp.y - center.y);
    }
    radius /= rimIndices.length;
    if (radius < 2) return;

    ctx.save();
    // 目の開口ポリゴンでクリップ（まぶたにはみ出さないように）
    ctx.beginPath();
    tracePoly(ctx, lm, eyePolyIndices, w, h);
    ctx.clip();

    if (contactsIntensity > 0) {
      // 虹彩リング（中心の瞳孔は暗く保ち、中間リングを発色＋外周に自然なフチ）
      const grad = ctx.createRadialGradient(
        center.x, center.y, radius * 0.25,
        center.x, center.y, radius * 1.05
      );
      grad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.32, rgbaStr(color, contactsIntensity * 0.72));
      grad.addColorStop(0.78, rgbaStr(color, contactsIntensity * 0.62));
      grad.addColorStop(0.95, `rgba(25, 18, 16, ${(contactsIntensity * 0.55).toFixed(3)})`);
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

      ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // 明るさも少し足して透明感を出す
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius * 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // 瞳のキラキラ（キャッチライト）
    if (sparkle > 0) {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255, 255, 255, ${(sparkle * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(center.x - radius * 0.34, center.y - radius * 0.32, Math.max(1.2, radius * 0.22), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${(sparkle * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(center.x + radius * 0.3, center.y + radius * 0.28, Math.max(0.9, radius * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  drawEye(468, [469, 470, 471, 472], LEFT_EYE_POLY);
  drawEye(473, [474, 475, 476, 477], RIGHT_EYE_POLY);
}

/**
 * シェーディング（フェイスライン・ノーズシャドウ）
 */
function drawContour(ctx, w, h, lm, faceW, intensity) {
  const shadeColor = `rgba(92, 62, 46, ${(intensity * 0.28).toFixed(3)})`;

  const strokeSoft = (indices, widthRatio, offsetX = 0) => {
    const pts = indices.map((i) => getPt(lm, i, w, h));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${Math.max(6, faceW * 0.04).toFixed(1)}px)`;
    ctx.strokeStyle = shadeColor;
    ctx.lineWidth = faceW * widthRatio;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x + offsetX, p.y);
      else ctx.lineTo(p.x + offsetX, p.y);
    });
    ctx.stroke();
    ctx.restore();
  };

  // フェイスライン左右
  strokeSoft(LEFT_JAW, 0.055, faceW * 0.015);
  strokeSoft(RIGHT_JAW, 0.055, -faceW * 0.015);

  // ノーズシャドウ（鼻筋の両脇）
  strokeSoft(NOSE_BRIDGE, 0.025, -faceW * 0.042);
  strokeSoft(NOSE_BRIDGE, 0.025, faceW * 0.042);
}

/**
 * ハイライト（鼻筋・頬骨上部・おでこ中央）
 */
function drawHighlight(ctx, w, h, lm, faceW, intensity) {
  const hiColor = `rgba(255, 250, 245, ${(intensity * 0.32).toFixed(3)})`;

  // 鼻筋ハイライト
  const nosePts = NOSE_BRIDGE.map((i) => getPt(lm, i, w, h));
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.filter = `blur(${Math.max(4, faceW * 0.022).toFixed(1)}px)`;
  ctx.strokeStyle = hiColor;
  ctx.lineWidth = faceW * 0.026;
  ctx.lineCap = 'round';
  ctx.beginPath();
  nosePts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  // 頬骨のツヤハイライト
  const drawSpot = (idx, r) => {
    const p = getPt(lm, idx, w, h);
    const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    grad.addColorStop(0, `rgba(255, 252, 248, ${(intensity * 0.3).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 252, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  drawSpot(117, faceW * 0.075);
  drawSpot(346, faceW * 0.075);
  drawSpot(151, faceW * 0.09); // おでこ中央
  ctx.restore();
}

/**
 * デバッグ＆調整確認用：検出ランドマークガイドを描画
 */
function drawLandmarkGuide(ctx, w, h, lm) {
  if (!lm) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 114, 182, 0.75)';
  ctx.lineWidth = 1.5;

  const strokeLoop = (indices) => {
    ctx.beginPath();
    tracePoly(ctx, lm, indices, w, h);
    ctx.stroke();
  };

  strokeLoop(LIPS_OUTER);
  strokeLoop(LEFT_EYE_POLY);
  strokeLoop(RIGHT_EYE_POLY);
  strokeLoop(LEFT_BROW);
  strokeLoop(RIGHT_BROW);

  // 虹彩点
  if (lm.length >= 478) {
    ctx.fillStyle = '#34d399';
    for (const idx of [468, 473]) {
      const p = getPt(lm, idx, w, h);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

PB.applyMakeupEffects = applyMakeupEffects;
PB.drawLandmarkGuide = drawLandmarkGuide;
})(window.PureBeauty);
