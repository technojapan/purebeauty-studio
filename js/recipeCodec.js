// 超短縮マイレシピパスワード（PB1-...）エンコーダ／デコーダ & ローカル保存管理
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
  const STORAGE_KEY = 'purebeauty_saved_recipes_v1';
  const CODE_PREFIX = 'PB1-';

  const ENUM_TABLES = {
    scope: ['all', 'face', 'body'],
    blushStyle: ['natural', 'igari', 'nose_bridge', 'blur_wide', 'diagonal'],
    nailShape: ['oval', 'round', 'square'],
    shadowDir: ['br', 'bl', 'center'],
    colorTemp: ['cool', 'neutral', 'warm'],
  };

  // 固定IDスキーマ（デフォルト値と異なる項目だけを 2〜4 バイトでスパースエンコード）
  // type: 'num' (-60..195 を +60 オフセットで 1 byte), 'enum' (1 byte), 'color' (パレット一致なら 1 byte, カスタムなら 0xFF + 3 bytes)
  const RECIPE_SCHEMA = [
    // Beauty (1..10)
    { id: 1, sec: 'beauty', key: 'smooth', type: 'num' },
    { id: 2, sec: 'beauty', key: 'whiten', type: 'num' },
    { id: 3, sec: 'beauty', key: 'skinWarmth', type: 'num' },
    { id: 4, sec: 'beauty', key: 'rosy', type: 'num' },
    { id: 5, sec: 'beauty', key: 'underEye', type: 'num' },
    { id: 6, sec: 'beauty', key: 'nasolabial', type: 'num' },
    { id: 7, sec: 'beauty', key: 'matte', type: 'num' },
    { id: 8, sec: 'beauty', key: 'teethWhiten', type: 'num' },
    { id: 9, sec: 'beauty', key: 'scope', type: 'enum', table: 'scope' },

    // Makeup (11..30)
    { id: 11, sec: 'makeup', key: 'lipIntensity', type: 'num' },
    { id: 12, sec: 'makeup', key: 'lipGloss', type: 'num' },
    { id: 13, sec: 'makeup', key: 'lipColor', type: 'color', palette: 'lip' },
    { id: 14, sec: 'makeup', key: 'blushIntensity', type: 'num' },
    { id: 15, sec: 'makeup', key: 'blushColor', type: 'color', palette: 'blush' },
    { id: 16, sec: 'makeup', key: 'blushStyle', type: 'enum', table: 'blushStyle' },
    { id: 17, sec: 'makeup', key: 'eyeshadowIntensity', type: 'num' },
    { id: 18, sec: 'makeup', key: 'eyeshadowColor', type: 'color', palette: 'eyeshadow' },
    { id: 19, sec: 'makeup', key: 'aegyoSal', type: 'num' },
    { id: 20, sec: 'makeup', key: 'eyelinerIntensity', type: 'num' },
    { id: 21, sec: 'makeup', key: 'eyelinerColor', type: 'color', palette: 'eyeliner' },
    { id: 22, sec: 'makeup', key: 'eyelinerWing', type: 'num' },
    { id: 23, sec: 'makeup', key: 'eyebrowIntensity', type: 'num' },
    { id: 24, sec: 'makeup', key: 'eyebrowColor', type: 'color', palette: 'eyebrow' },
    { id: 25, sec: 'makeup', key: 'contactsIntensity', type: 'num' },
    { id: 26, sec: 'makeup', key: 'contactsColor', type: 'color', palette: 'contacts' },
    { id: 27, sec: 'makeup', key: 'eyeSparkle', type: 'num' },
    { id: 28, sec: 'makeup', key: 'contourIntensity', type: 'num' },
    { id: 29, sec: 'makeup', key: 'highlightIntensity', type: 'num' },

    // Reshape (31..49)
    { id: 31, sec: 'reshape', key: 'slimFace', type: 'num' },
    { id: 32, sec: 'reshape', key: 'cheekbone', type: 'num' },
    { id: 33, sec: 'reshape', key: 'jawHide', type: 'num' },
    { id: 34, sec: 'reshape', key: 'vChin', type: 'num' },
    { id: 35, sec: 'reshape', key: 'chinLength', type: 'num' },
    { id: 36, sec: 'reshape', key: 'hairline', type: 'num' },
    { id: 37, sec: 'reshape', key: 'philtrum', type: 'num' },
    { id: 38, sec: 'reshape', key: 'eyeSize', type: 'num' },
    { id: 39, sec: 'reshape', key: 'eyeDistance', type: 'num' },
    { id: 40, sec: 'reshape', key: 'eyeHeight', type: 'num' },
    { id: 41, sec: 'reshape', key: 'eyeTilt', type: 'num' },
    { id: 42, sec: 'reshape', key: 'noseSlim', type: 'num' },
    { id: 43, sec: 'reshape', key: 'noseLength', type: 'num' },
    { id: 44, sec: 'reshape', key: 'lipSize', type: 'num' },
    { id: 45, sec: 'reshape', key: 'smileLift', type: 'num' },

    // Tone (50..59)
    { id: 50, sec: 'tone', key: 'brightness', type: 'num' },
    { id: 51, sec: 'tone', key: 'contrast', type: 'num' },
    { id: 52, sec: 'tone', key: 'saturation', type: 'num' },
    { id: 53, sec: 'tone', key: 'warmth', type: 'num' },
    { id: 54, sec: 'tone', key: 'tint', type: 'num' },
    { id: 55, sec: 'tone', key: 'fade', type: 'num' },
    { id: 56, sec: 'tone', key: 'sharpen', type: 'num' },
    { id: 57, sec: 'tone', key: 'vignette', type: 'num' },

    // Nail (60..69)
    { id: 60, sec: 'nail', key: 'autoEnabled', type: 'bool' },
    { id: 61, sec: 'nail', key: 'color', type: 'color', palette: 'nail' },
    { id: 62, sec: 'nail', key: 'intensity', type: 'num' },
    { id: 63, sec: 'nail', key: 'sheer', type: 'num' },
    { id: 64, sec: 'nail', key: 'gloss', type: 'num' },
    { id: 65, sec: 'nail', key: 'nailScale', type: 'num' },
    { id: 66, sec: 'nail', key: 'nailOffset', type: 'num' },
    { id: 67, sec: 'nail', key: 'nailShape', type: 'enum', table: 'nailShape' },

    // Flash (70..79)
    { id: 70, sec: 'flash', key: 'intensity', type: 'num' },
    { id: 71, sec: 'flash', key: 'bgDarken', type: 'num' },
    { id: 72, sec: 'flash', key: 'faceSpec', type: 'num' },
    { id: 73, sec: 'flash', key: 'wallShadow', type: 'num' },
    { id: 74, sec: 'flash', key: 'shadowDir', type: 'enum', table: 'shadowDir' },
    { id: 75, sec: 'flash', key: 'colorTemp', type: 'enum', table: 'colorTemp' },
    { id: 76, sec: 'flash', key: 'grain', type: 'num' },
    { id: 77, sec: 'flash', key: 'vignette', type: 'num' },
  ];

  const ID_MAP = new Map(RECIPE_SCHEMA.map((f) => [f.id, f]));

  function bytesToBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(str) {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function parseHexRgb(hex) {
    const clean = String(hex || '#000000').replace('#', '');
    const n = parseInt(clean, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    return (
      '#' +
      [r, g, b]
        .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
        .join('')
    );
  }

  /**
   * 現在のパラメータを極短パスワード文字列（PB1-...）に変換
   */
  function encodeRecipeCode(params, options = {}) {
    const defaults = PB.createDefaultParams();
    const includeSections = options.sections || {
      beauty: true,
      makeup: true,
      reshape: true,
      tone: true,
      flash: true,
      nail: false,
    };

    const bytes = [1]; // Version 1

    for (const field of RECIPE_SCHEMA) {
      if (!includeSections[field.sec]) continue;
      const curVal = params[field.sec]?.[field.key];
      const defVal = defaults[field.sec]?.[field.key];
      if (curVal === undefined || curVal === defVal) continue;

      if (field.type === 'num') {
        const clamped = Math.max(-60, Math.min(195, Math.round(Number(curVal) || 0)));
        if (clamped === defVal) continue;
        bytes.push(field.id, clamped + 60);
      } else if (field.type === 'bool') {
        bytes.push(field.id, curVal ? 1 : 0);
      } else if (field.type === 'enum') {
        const tbl = ENUM_TABLES[field.table] || [];
        const idx = tbl.indexOf(curVal);
        if (idx >= 0) {
          bytes.push(field.id, idx);
        }
      } else if (field.type === 'color') {
        if (String(curVal).toLowerCase() === String(defVal).toLowerCase()) continue;
        const pal = PB.COLOR_PALETTES?.[field.palette] || [];
        const idx = pal.findIndex((p) => p.color.toLowerCase() === String(curVal).toLowerCase());
        if (idx >= 0 && idx < 250) {
          bytes.push(field.id, idx);
        } else {
          const [r, g, b] = parseHexRgb(curVal);
          bytes.push(field.id, 0xff, r, g, b);
        }
      }
    }

    return CODE_PREFIX + bytesToBase64Url(new Uint8Array(bytes));
  }

  /**
   * 短縮パスワード文字列（PB1-...）をパラメータオブジェクトへ復元
   */
  function decodeRecipeCode(codeStr) {
    const trimmed = String(codeStr || '').trim();
    if (!trimmed.startsWith(CODE_PREFIX)) {
      throw new Error('レシピパスワードは「PB1-」で始まるコードを入力してください。');
    }

    const payload = trimmed.slice(CODE_PREFIX.length);
    const bytes = base64UrlToBytes(payload);
    if (bytes.length < 1 || bytes[0] !== 1) {
      throw new Error('対応していないレシピコード形式です。');
    }

    const result = PB.createDefaultParams();
    let appliedCount = 0;
    let i = 1;

    while (i < bytes.length) {
      const id = bytes[i++];
      const field = ID_MAP.get(id);
      if (!field || i >= bytes.length) {
        throw new Error('レシピコードが途中で切れているか破損しています。');
      }

      if (field.type === 'num') {
        result[field.sec][field.key] = bytes[i++] - 60;
        appliedCount++;
      } else if (field.type === 'bool') {
        result[field.sec][field.key] = bytes[i++] === 1;
        appliedCount++;
      } else if (field.type === 'enum') {
        const tbl = ENUM_TABLES[field.table] || [];
        const idx = bytes[i++];
        if (tbl[idx] !== undefined) {
          result[field.sec][field.key] = tbl[idx];
          appliedCount++;
        }
      } else if (field.type === 'color') {
        const tag = bytes[i++];
        if (tag === 0xff) {
          if (i + 2 >= bytes.length) throw new Error('カラーデータが破損しています。');
          const r = bytes[i++], g = bytes[i++], b = bytes[i++];
          result[field.sec][field.key] = rgbToHex(r, g, b);
          appliedCount++;
        } else {
          const pal = PB.COLOR_PALETTES?.[field.palette] || [];
          if (pal[tag]) {
            result[field.sec][field.key] = pal[tag].color;
            appliedCount++;
          }
        }
      }
    }

    return { params: result, appliedCount };
  }

  // ---------- ローカル保存（マイレシピ一覧） ----------

  function loadSavedRecipes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveRecipeToStorage(name, code) {
    const list = loadSavedRecipes();
    const item = {
      id: `r_${Date.now()}`,
      name: String(name || 'マイレシピ').trim().slice(0, 32),
      code,
      createdAt: new Date().toLocaleDateString('ja-JP'),
    };
    list.unshift(item);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 30)));
    } catch (e) {
      console.warn('localStorage save failed:', e);
    }
    return item;
  }

  function deleteRecipeFromStorage(id) {
    const list = loadSavedRecipes().filter((item) => item.id !== id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {}
    return list;
  }

  PB.encodeRecipeCode = encodeRecipeCode;
  PB.decodeRecipeCode = decodeRecipeCode;
  PB.loadSavedRecipes = loadSavedRecipes;
  PB.saveRecipeToStorage = saveRecipeToStorage;
  PB.deleteRecipeFromStorage = deleteRecipeFromStorage;
})(window.PureBeauty);
