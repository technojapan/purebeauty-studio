// PureBeauty Studio Mobile — スマホ専用コントローラ（共通エンジン利用・タッチ操作最適化）
(function (PB) {
  const {
    COLOR_PALETTES,
    BLUSH_STYLES,
    SKIN_SCOPES,
    FLASH_PRESETS,
    MAKEUP_PRESETS,
    FILTER_PRESETS,
    SLIDER_SPECS,
    createDefaultParams,
    initFaceDetector,
    detectFaceLandmarks,
    segmentPersonMask,
    detectHandLandmarks,
    applyBlemishHealing,
    applyReshapeWarp,
    applySkinBeauty,
    applyNailColor,
    applyBackgroundBlur,
    applyPrivacyLayer,
    applyFlashLight,
    applyToneAdjustments,
    applyMakeupEffects,
    EXTERNAL_AI_SITES,
    scanBufferForAiMetadata,
    encodeRecipeCode,
    decodeRecipeCode,
    loadSavedRecipes,
    saveRecipeToStorage,
    deleteRecipeFromStorage,
    COLLAGE_TEMPLATES,
    COLLAGE_ASPECTS,
    buildTemplateSvg,
    renderCollageToCanvas,
  } = PB;

  const PREVIEW_MAX_SIDE = 960;

  const MENU_CATS = {
    beauty_cat: [
      { id: 'presets', label: '✨ プリセット' },
      { id: 'beauty', label: '🫧 美肌' },
      { id: 'makeup', label: '💄 メイク' },
      { id: 'reshape', label: '🪞 輪郭' },
      { id: 'nail', label: '💅 ネイル' },
    ],
    color_cat: [
      { id: 'tone', label: '🎨 色補正' },
      { id: 'flash', label: '⚡ フラッシュ' },
    ],
    edit_cat: [
      { id: 'retouch', label: '🩹 シミ消し' },
      { id: 'mosaic', label: '🌫️ モザイク' },
      { id: 'transform', label: '✂️ 切抜・回転' },
      { id: 'collage', label: '🧩 コラージュ' },
    ],
    tools_cat: [
      { id: 'aicheck', label: '🔍 AI判定' },
      { id: 'recipes', label: '🔑 レシピ' },
    ],
  };

  const st = {
    activeCat: 'beauty_cat',
    activeTabByCat: {
      beauty_cat: 'presets',
      color_cat: 'tone',
      edit_cat: 'retouch',
      tools_cat: 'aicheck',
    },
    originalLoadedImage: null,
    sourceImage: null,
    workCanvas: null,
    processedCanvas: null,
    landmarks: null,
    personMask: null,
    handLandmarks: [],
    params: createDefaultParams(),
    blemishSpots: [],
    nailMaskCanvas: null,
    nailEraseCanvas: null,
    nailHistory: [],
    hasNailPaint: false,
    hasNailErase: false,
    mosaicMaskCanvas: null,
    mosaicHistory: [],
    hasMosaicPaint: false,
    bgMaskCanvas: null,
    // モード
    isCompareHold: false,
    activeMakeupPreset: 'none',
    activeFilterPreset: 'none',
    activeFlashPreset: 'none',
    makeupPresetBase: null,
    filterPresetBase: null,
    activeMakeupSub: 'lip',
    blemishMode: false,
    blemishSize: 18,
    nailBrushMode: false,
    nailTool: 'paint',
    mosaicMode: false,
    mosaicTool: 'paint',
    bgBlurBrushMode: false,
    bgBlurTool: 'add_bg',
    rotateAngle: 0,
    imageScale: 100,
    cropMode: false,
    cropRatio: 'off',
    cropRect: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
    hasAppliedTransform: false,
    // コラージュ
    collageImages: [],
    selectedCollageIdx: 0,
    collageTplId: '',
    collageAspect: '2:3',
    collageGap: 6,
    isCollageActive: false,
    // ポインタードラッグ
    pointerAct: null,
    renderQueued: false,
  };

  const $ = (id) => document.getElementById(id);
  const previewCanvas = $('m-preview-canvas');
  const overlayCanvas = $('m-overlay-canvas');

  function init() {
    applyIncomingRecipeFromUrl();
    renderSubtabs();
    buildPresetsUI();
    buildSkinScopeUI();
    buildSliderList('m-beauty-sliders', 'beauty');
    buildSliderList('m-reshape-sliders', 'reshape');
    buildSliderList('m-tone-sliders', 'tone');
    renderMakeupSubbody();
    buildNailUI();
    buildFlashUI();
    buildCollageStaticUI();
    buildAiSitesUI();
    renderSavedRecipes();
    refreshRecipeCode();
    bindEvents();
    preloadModels();
  }

  // PC版から引き継いだレシピパスワード（#recipe=PB1-...）があれば自動復元
  function applyIncomingRecipeFromUrl() {
    try {
      const hash = location.hash || '';
      const m = hash.match(/recipe=([^&]+)/);
      const code = m ? decodeURIComponent(m[1]) : sessionStorage.getItem('pb_handoff_recipe');
      if (code && code.startsWith('PB1-')) {
        const { params } = decodeRecipeCode(code);
        st.params = params;
        sessionStorage.removeItem('pb_handoff_recipe');
      }
    } catch {}
  }

  async function preloadModels() {
    setStatus('loading', '顔検出準備中...');
    try {
      await initFaceDetector();
      setStatus('ok', '準備完了');
    } catch {
      setStatus('warn', 'オフライン動作');
    }
  }

  function setStatus(type, text) {
    const el = $('m-face-status');
    el.className = `m-pill m-pill-${type}`;
    el.textContent = text;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- ナビ・サブタブ ----------

  function renderSubtabs() {
    const wrap = $('m-subtabs');
    const list = MENU_CATS[st.activeCat] || [];
    const cur = st.activeTabByCat[st.activeCat] || list[0]?.id;
    wrap.innerHTML = '';
    for (const item of list) {
      const btn = document.createElement('button');
      btn.className = `m-subtab-btn ${item.id === cur ? 'active' : ''}`;
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        st.activeTabByCat[st.activeCat] = item.id;
        renderSubtabs();
        activateTab(item.id);
      });
      wrap.appendChild(btn);
    }
  }

  function activateTab(tabId) {
    document.querySelectorAll('.m-panel').forEach((p) => p.classList.remove('active'));
    const target = $(`m-tab-${tabId}`);
    if (target) target.classList.add('active');

    // シートが閉じていたら開く
    $('m-dock').classList.remove('collapsed');
    $('m-btn-sheet-toggle').textContent = '▼';

    if (tabId === 'recipes') refreshRecipeCode();
    if (tabId === 'collage' && st.collageImages.length > 0) {
      renderCollagePreview();
    } else if (tabId !== 'collage' && st.isCollageActive && st.workCanvas) {
      st.isCollageActive = false;
      previewCanvas.width = st.workCanvas.width;
      previewCanvas.height = st.workCanvas.height;
      overlayCanvas.width = st.workCanvas.width;
      overlayCanvas.height = st.workCanvas.height;
      drawComposite();
      drawOverlay();
    }
  }

  function switchCatTab(catId, tabId) {
    st.activeCat = catId;
    st.activeTabByCat[catId] = tabId;
    document.querySelectorAll('.m-nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cat === catId);
    });
    renderSubtabs();
    activateTab(tabId);
  }

  // ---------- 共通UIビルダ ----------

  function makeSlider(label, min, max, val, onChange, step = 1, suffix = '') {
    const row = document.createElement('div');
    row.className = 'm-slider-row';
    row.innerHTML = `<div class="m-slider-head"><span>${label}</span><span class="m-val">${val}${suffix}</span></div>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = val;
    const valEl = row.querySelector('.m-val');
    input.addEventListener('input', () => {
      const n = Number(input.value);
      valEl.textContent = `${n}${suffix}`;
      onChange(n);
    });
    row.appendChild(input);
    return row;
  }

  function buildSliderList(containerId, groupKey) {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = '';
    for (const spec of SLIDER_SPECS[groupKey]) {
      el.appendChild(
        makeSlider(spec.label, spec.min, spec.max, st.params[groupKey][spec.key], (v) => {
          st.params[groupKey][spec.key] = v;
          scheduleRender();
        })
      );
    }
  }

  function buildPresetsUI() {
    const mp = $('m-makeup-presets');
    mp.innerHTML = '';
    for (const p of MAKEUP_PRESETS) {
      const btn = document.createElement('button');
      btn.className = `m-pcard ${st.activeMakeupPreset === p.id ? 'active' : ''}`;
      btn.innerHTML = `<strong>${p.name}</strong><span>${p.desc}</span>`;
      btn.addEventListener('click', () => {
        const base = createDefaultParams();
        const keepTone = { ...st.params.tone };
        const keepReshape = { ...st.params.reshape };
        const keepScope = st.params.beauty.scope;
        const keepNail = { ...st.params.nail };
        const keepMosaic = { ...st.params.mosaic };
        const keepBg = { ...st.params.bgBlur };
        const keepFlash = { ...st.params.flash };
        if (p.patch) {
          if (p.patch.beauty) Object.assign(base.beauty, p.patch.beauty);
          if (p.patch.makeup) Object.assign(base.makeup, p.patch.makeup);
        }
        base.tone = keepTone;
        base.reshape = keepReshape;
        base.beauty.scope = keepScope;
        base.nail = keepNail;
        base.mosaic = keepMosaic;
        base.bgBlur = keepBg;
        base.flash = keepFlash;
        st.params = base;
        st.activeMakeupPreset = p.id;
        st.makeupPresetBase = p.patch
          ? { beauty: { ...(p.patch.beauty || {}) }, makeup: { ...(p.patch.makeup || {}) } }
          : null;
        $('m-makeup-str').value = 100;
        $('m-makeup-str-val').textContent = '100%';
        syncAllControls();
        scheduleRender();
      });
      mp.appendChild(btn);
    }

    const fp = $('m-filter-presets');
    fp.innerHTML = '';
    for (const f of FILTER_PRESETS) {
      const btn = document.createElement('button');
      btn.className = `m-chip ${st.activeFilterPreset === f.id ? 'active' : ''}`;
      btn.textContent = f.name;
      btn.addEventListener('click', () => {
        Object.assign(st.params.tone, f.tone);
        st.activeFilterPreset = f.id;
        st.filterPresetBase = { ...f.tone };
        $('m-filter-str').value = 100;
        $('m-filter-str-val').textContent = '100%';
        syncAllControls();
        scheduleRender();
      });
      fp.appendChild(btn);
    }
  }

  function buildSkinScopeUI() {
    const el = $('m-skin-scopes');
    el.innerHTML = '';
    for (const sc of SKIN_SCOPES) {
      const btn = document.createElement('button');
      btn.className = `m-chip ${st.params.beauty.scope === sc.id ? 'active' : ''}`;
      btn.textContent = sc.label;
      btn.addEventListener('click', () => {
        st.params.beauty.scope = sc.id;
        buildSkinScopeUI();
        scheduleRender();
      });
      el.appendChild(btn);
    }
  }

  function makeSwatches(paletteKey, current, onPick) {
    const row = document.createElement('div');
    row.className = 'm-swatch-row';
    for (const c of COLOR_PALETTES[paletteKey]) {
      const b = document.createElement('button');
      b.className = `m-swatch ${c.color.toLowerCase() === current.toLowerCase() ? 'active' : ''}`;
      b.style.backgroundColor = c.color;
      b.title = c.name;
      b.addEventListener('click', () => onPick(c.color));
      row.appendChild(b);
    }
    return row;
  }

  function renderMakeupSubbody() {
    const body = $('m-makeup-subbody');
    body.innerHTML = '';
    const m = st.params.makeup;
    const sub = st.activeMakeupSub;

    const addS = (label, key) =>
      body.appendChild(
        makeSlider(label, 0, 100, m[key], (v) => {
          m[key] = v;
          scheduleRender();
        })
      );

    if (sub === 'lip') {
      addS('リップの濃さ', 'lipIntensity');
      addS('ツヤ・水膜グロス', 'lipGloss');
      body.appendChild(
        makeSwatches('lip', m.lipColor, (c) => {
          m.lipColor = c;
          if (m.lipIntensity === 0) m.lipIntensity = 40;
          renderMakeupSubbody();
          scheduleRender();
        })
      );
    } else if (sub === 'blush') {
      addS('チークの濃さ', 'blushIntensity');
      body.appendChild(
        makeSwatches('blush', m.blushColor, (c) => {
          m.blushColor = c;
          if (m.blushIntensity === 0) m.blushIntensity = 30;
          renderMakeupSubbody();
          scheduleRender();
        })
      );
      const row = document.createElement('div');
      row.className = 'm-chip-row';
      for (const s of BLUSH_STYLES) {
        const b = document.createElement('button');
        b.className = `m-chip ${m.blushStyle === s.id ? 'active' : ''}`;
        b.textContent = s.label;
        b.addEventListener('click', () => {
          m.blushStyle = s.id;
          if (m.blushIntensity === 0) m.blushIntensity = 30;
          renderMakeupSubbody();
          scheduleRender();
        });
        row.appendChild(b);
      }
      body.appendChild(row);
    } else if (sub === 'eyeshadow') {
      addS('アイシャドウの濃さ', 'eyeshadowIntensity');
      addS('涙袋（ぷっくり）', 'aegyoSal');
      body.appendChild(
        makeSwatches('eyeshadow', m.eyeshadowColor, (c) => {
          m.eyeshadowColor = c;
          if (m.eyeshadowIntensity === 0) m.eyeshadowIntensity = 30;
          renderMakeupSubbody();
          scheduleRender();
        })
      );
    } else if (sub === 'eyeliner') {
      addS('アイラインの濃さ', 'eyelinerIntensity');
      addS('目尻ウィング長さ', 'eyelinerWing');
      body.appendChild(
        makeSwatches('eyeliner', m.eyelinerColor, (c) => {
          m.eyelinerColor = c;
          if (m.eyelinerIntensity === 0) m.eyelinerIntensity = 35;
          renderMakeupSubbody();
          scheduleRender();
        })
      );
    } else if (sub === 'eyebrow') {
      addS('眉の濃さ・補正', 'eyebrowIntensity');
      body.appendChild(
        makeSwatches('eyebrow', m.eyebrowColor, (c) => {
          m.eyebrowColor = c;
          if (m.eyebrowIntensity === 0) m.eyebrowIntensity = 28;
          renderMakeupSubbody();
          scheduleRender();
        })
      );
    } else if (sub === 'contacts') {
      addS('カラコンの発色', 'contactsIntensity');
      addS('瞳の輝き', 'eyeSparkle');
      body.appendChild(
        makeSwatches('contacts', m.contactsColor, (c) => {
          m.contactsColor = c;
          if (m.contactsIntensity === 0) m.contactsIntensity = 32;
          renderMakeupSubbody();
          scheduleRender();
        })
      );
    } else if (sub === 'contour') {
      addS('シェーディング', 'contourIntensity');
      addS('ハイライト', 'highlightIntensity');
    }
  }

  function buildNailUI() {
    const n = st.params.nail;
    $('m-nail-auto').checked = Boolean(n.autoEnabled);
    const sw = $('m-nail-swatches');
    sw.innerHTML = '';
    for (const c of COLOR_PALETTES.nail) {
      const b = document.createElement('button');
      b.className = `m-swatch ${c.color.toLowerCase() === n.color.toLowerCase() ? 'active' : ''}`;
      b.style.backgroundColor = c.color;
      b.addEventListener('click', () => {
        n.color = c.color;
        if (st.handLandmarks.length > 0 && !n.autoEnabled) {
          n.autoEnabled = true;
          $('m-nail-auto').checked = true;
        }
        buildNailUI();
        scheduleRender();
      });
      sw.appendChild(b);
    }

    const sl = $('m-nail-sliders');
    sl.innerHTML = '';
    sl.appendChild(makeSlider('発色', 0, 100, n.intensity, (v) => { n.intensity = v; scheduleRender(); }));
    sl.appendChild(makeSlider('透け感', 0, 100, n.sheer, (v) => { n.sheer = v; scheduleRender(); }));
    sl.appendChild(makeSlider('ツヤ', 0, 100, n.gloss, (v) => { n.gloss = v; scheduleRender(); }));
    sl.appendChild(makeSlider('爪サイズ', 60, 160, n.nailScale, (v) => { n.nailScale = v; scheduleRender(); }, 1, '%'));
    sl.appendChild(makeSlider('爪の位置', -40, 40, n.nailOffset, (v) => { n.nailOffset = v; scheduleRender(); }));
  }

  function buildFlashUI() {
    const fp = $('m-flash-presets');
    fp.innerHTML = '';
    for (const p of FLASH_PRESETS) {
      const b = document.createElement('button');
      b.className = `m-pcard ${st.activeFlashPreset === p.id ? 'active' : ''}`;
      b.innerHTML = `<strong>${p.name}</strong><span>${p.desc}</span>`;
      b.addEventListener('click', () => {
        Object.assign(st.params.flash, p.flash);
        st.activeFlashPreset = p.id;
        buildFlashUI();
        scheduleRender();
      });
      fp.appendChild(b);
    }

    const f = st.params.flash;
    const sl = $('m-flash-sliders');
    sl.innerHTML = '';
    sl.appendChild(makeSlider('フラッシュ強さ', 0, 100, f.intensity, (v) => { f.intensity = v; scheduleRender(); }));
    sl.appendChild(makeSlider('背景の暗転', 0, 100, f.bgDarken, (v) => { f.bgDarken = v; scheduleRender(); }));
    sl.appendChild(makeSlider('顔のツヤ反射', 0, 100, f.faceSpec, (v) => { f.faceSpec = v; scheduleRender(); }));
    sl.appendChild(makeSlider('壁への落ち影', 0, 100, f.wallShadow, (v) => { f.wallShadow = v; scheduleRender(); }));
    sl.appendChild(makeSlider('粒状感', 0, 100, f.grain, (v) => { f.grain = v; scheduleRender(); }));
  }

  function syncAllControls() {
    buildPresetsUI();
    buildSkinScopeUI();
    buildSliderList('m-beauty-sliders', 'beauty');
    buildSliderList('m-reshape-sliders', 'reshape');
    buildSliderList('m-tone-sliders', 'tone');
    renderMakeupSubbody();
    buildNailUI();
    buildFlashUI();
    $('m-lock-bg').checked = st.params.reshape.lockBackground !== false;
  }

  // ---------- イベントバインド ----------

  function disableOtherTouchModes(except) {
    if (except !== 'blemish') { st.blemishMode = false; $('m-blemish-on').checked = false; }
    if (except !== 'nail') { st.nailBrushMode = false; $('m-nail-brush-on').checked = false; }
    if (except !== 'mosaic') { st.mosaicMode = false; $('m-mosaic-on').checked = false; }
    if (except !== 'bgblur') {
      st.bgBlurBrushMode = false;
      $('m-bgblur-brush').checked = false;
      st.params.bgBlur.showMask = false;
    }
  }

  function bindEvents() {
    // PC版へ切替（現在のレシピを自動引き継ぎ）
    $('m-btn-to-pc').addEventListener('click', () => {
      try {
        const code = encodeRecipeCode(st.params);
        sessionStorage.setItem('pb_handoff_recipe', code);
        location.href = `index.html#recipe=${encodeURIComponent(code)}`;
      } catch {
        location.href = 'index.html';
      }
    });

    // 下部4大カテゴリナビ
    document.querySelectorAll('.m-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchCatTab(btn.dataset.cat, st.activeTabByCat[btn.dataset.cat]);
      });
    });

    // シート開閉トグル
    $('m-btn-sheet-toggle').addEventListener('click', () => {
      const collapsed = $('m-dock').classList.toggle('collapsed');
      $('m-btn-sheet-toggle').textContent = collapsed ? '▲' : '▼';
    });

    // 画像読み込み
    $('m-file-input').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) loadImageFile(f);
      e.target.value = '';
    });

    // 長押し比較
    const cmpBtn = $('m-btn-compare');
    cmpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!st.workCanvas) return;
      st.isCompareHold = true;
      drawComposite();
    });
    const endCmp = () => {
      if (!st.isCompareHold) return;
      st.isCompareHold = false;
      drawComposite();
    };
    window.addEventListener('pointerup', endCmp);
    window.addEventListener('pointercancel', endCmp);

    // リセット
    $('m-btn-reset').addEventListener('click', () => {
      st.params = createDefaultParams();
      st.blemishSpots = [];
      clearNailMasks();
      clearMosaicMask();
      populateBgMask();
      st.activeMakeupPreset = 'none';
      st.activeFilterPreset = 'none';
      st.activeFlashPreset = 'none';
      syncAllControls();
      scheduleRender();
    });

    // プリセット全体強度
    $('m-makeup-str').addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      $('m-makeup-str-val').textContent = `${pct}%`;
      const ratio = pct / 100;
      if (!st.makeupPresetBase) {
        st.makeupPresetBase = { beauty: { ...st.params.beauty }, makeup: { ...st.params.makeup } };
      }
      for (const [k, v] of Object.entries(st.makeupPresetBase.beauty || {})) {
        if (typeof v === 'number') st.params.beauty[k] = Math.round(v * ratio);
      }
      for (const [k, v] of Object.entries(st.makeupPresetBase.makeup || {})) {
        if (typeof v === 'number') st.params.makeup[k] = Math.round(v * ratio);
      }
      buildSliderList('m-beauty-sliders', 'beauty');
      renderMakeupSubbody();
      scheduleRender();
    });

    $('m-filter-str').addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      $('m-filter-str-val').textContent = `${pct}%`;
      const ratio = pct / 100;
      if (!st.filterPresetBase) st.filterPresetBase = { ...st.params.tone };
      for (const [k, v] of Object.entries(st.filterPresetBase)) {
        if (typeof v === 'number') st.params.tone[k] = Math.round(v * ratio);
      }
      buildSliderList('m-tone-sliders', 'tone');
      scheduleRender();
    });

    // メイクサブタブ
    $('m-makeup-subtabs').querySelectorAll('[data-msub]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-makeup-subtabs').querySelectorAll('[data-msub]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.activeMakeupSub = b.dataset.msub;
        renderMakeupSubbody();
      });
    });

    // 輪郭背景固定
    $('m-lock-bg').addEventListener('change', (e) => {
      st.params.reshape.lockBackground = e.target.checked;
      scheduleRender();
    });

    // ネイル
    $('m-nail-auto').addEventListener('change', (e) => {
      st.params.nail.autoEnabled = e.target.checked;
      scheduleRender();
    });
    $('m-nail-shapes').querySelectorAll('[data-nshape]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-nail-shapes').querySelectorAll('[data-nshape]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.params.nail.nailShape = b.dataset.nshape;
        scheduleRender();
      });
    });
    $('m-nail-brush-on').addEventListener('change', (e) => {
      st.nailBrushMode = e.target.checked;
      if (st.nailBrushMode) disableOtherTouchModes('nail');
    });
    $('m-nail-tools').querySelectorAll('[data-ntool]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-nail-tools').querySelectorAll('[data-ntool]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.nailTool = b.dataset.ntool;
      });
    });
    $('m-nail-undo').addEventListener('click', undoNail);
    $('m-nail-clear').addEventListener('click', () => { clearNailMasks(); scheduleRender(); });

    // フラッシュ色味
    $('m-flash-temps').querySelectorAll('[data-ftemp]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-flash-temps').querySelectorAll('[data-ftemp]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.params.flash.colorTemp = b.dataset.ftemp;
        scheduleRender();
      });
    });

    // シミ消し
    $('m-blemish-on').addEventListener('change', (e) => {
      st.blemishMode = e.target.checked;
      if (st.blemishMode) disableOtherTouchModes('blemish');
    });
    $('m-blemish-sz').addEventListener('input', (e) => {
      st.blemishSize = Number(e.target.value);
      $('m-blemish-sz-val').textContent = `${st.blemishSize}px`;
    });
    $('m-blemish-undo').addEventListener('click', () => {
      st.blemishSpots.pop();
      updateBlemishBtns();
      scheduleRender();
    });
    $('m-blemish-clear').addEventListener('click', () => {
      st.blemishSpots = [];
      updateBlemishBtns();
      scheduleRender();
    });

    // モザイク・背景ボカシ
    $('m-mosaic-layer').addEventListener('change', (e) => {
      st.params.mosaic.enabled = e.target.checked;
      scheduleRender();
    });
    $('m-mosaic-on').addEventListener('change', (e) => {
      st.mosaicMode = e.target.checked;
      if (st.mosaicMode) disableOtherTouchModes('mosaic');
    });
    $('m-mosaic-styles').querySelectorAll('[data-mstyle]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-mosaic-styles').querySelectorAll('.m-chip').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.params.mosaic.style = b.dataset.mstyle;
        st.mosaicTool = 'paint';
        scheduleRender();
      });
    });
    $('m-mosaic-erase-btn').addEventListener('click', () => {
      $('m-mosaic-styles').querySelectorAll('.m-chip').forEach((x) => x.classList.remove('active'));
      $('m-mosaic-erase-btn').classList.add('active');
      st.mosaicTool = 'erase';
    });
    $('m-mosaic-sz').addEventListener('input', (e) => {
      st.params.mosaic.size = Number(e.target.value);
      $('m-mosaic-sz-val').textContent = String(st.params.mosaic.size);
      scheduleRender();
    });
    $('m-mosaic-undo').addEventListener('click', undoMosaic);
    $('m-mosaic-clear').addEventListener('click', () => { clearMosaicMask(); scheduleRender(); });

    $('m-bgblur-on').addEventListener('change', (e) => {
      st.params.bgBlur.enabled = e.target.checked;
      scheduleRender();
    });
    $('m-bgblur-str').addEventListener('input', (e) => {
      st.params.bgBlur.strength = Number(e.target.value);
      $('m-bgblur-str-val').textContent = String(st.params.bgBlur.strength);
      if (!st.params.bgBlur.enabled && st.params.bgBlur.strength > 0) {
        st.params.bgBlur.enabled = true;
        $('m-bgblur-on').checked = true;
      }
      scheduleRender();
    });
    $('m-bgblur-brush').addEventListener('change', (e) => {
      st.bgBlurBrushMode = e.target.checked;
      st.params.bgBlur.showMask = st.bgBlurBrushMode;
      if (st.bgBlurBrushMode) disableOtherTouchModes('bgblur');
      drawOverlay();
    });
    $('m-bgblur-tools').querySelectorAll('[data-bgtool]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-bgblur-tools').querySelectorAll('[data-bgtool]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.bgBlurTool = b.dataset.bgtool;
      });
    });
    $('m-bgblur-reset').addEventListener('click', () => {
      populateBgMask();
      scheduleRender();
      drawOverlay();
    });

    // 切抜・回転
    const updateTfBtns = () => {
      const dirty = st.rotateAngle !== 0 || st.imageScale !== 100 || st.cropMode;
      $('m-tf-apply').disabled = !st.sourceImage || !dirty;
      $('m-tf-revert').disabled = !st.hasAppliedTransform;
    };
    const setRot = (deg) => {
      let w = (((deg + 180) % 360) + 360) % 360 - 180;
      st.rotateAngle = w;
      $('m-rot').value = w;
      $('m-rot-val').textContent = `${w}°`;
      updateTfBtns();
      drawComposite();
    };
    $('m-rot').addEventListener('input', (e) => setRot(Number(e.target.value)));
    $('m-rot-l').addEventListener('click', () => setRot(st.rotateAngle - 90));
    $('m-rot-0').addEventListener('click', () => setRot(0));
    $('m-rot-r').addEventListener('click', () => setRot(st.rotateAngle + 90));
    $('m-scale').addEventListener('input', (e) => {
      st.imageScale = Number(e.target.value);
      $('m-scale-val').textContent = `${st.imageScale}%`;
      updateTfBtns();
      drawComposite();
    });
    $('m-crop-ratios').querySelectorAll('[data-cratio]').forEach((b) => {
      b.addEventListener('click', () => {
        $('m-crop-ratios').querySelectorAll('[data-cratio]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        st.cropRatio = b.dataset.cratio;
        st.cropMode = st.cropRatio !== 'off';
        if (st.cropMode) resetCropRect(st.cropRatio);
        updateTfBtns();
        drawOverlay();
      });
    });
    $('m-tf-apply').addEventListener('click', () => {
      if (!st.sourceImage) return;
      const out = renderTransformed(st.sourceImage, st.rotateAngle, st.imageScale, st.cropMode, st.cropRect);
      st.hasAppliedTransform = true;
      setSourceImage(out, false);
    });
    $('m-tf-revert').addEventListener('click', () => {
      if (st.originalLoadedImage) setSourceImage(st.originalLoadedImage, true);
    });

    // コラージュ
    $('m-collage-input').addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) {
        switchCatTab('edit_cat', 'collage');
        addCollageFiles(files);
      }
      e.target.value = '';
    });
    $('m-collage-clear').addEventListener('click', () => {
      st.collageImages = [];
      st.isCollageActive = false;
      renderCollageUI();
      if (st.workCanvas) {
        previewCanvas.width = st.workCanvas.width;
        previewCanvas.height = st.workCanvas.height;
        drawComposite();
      }
    });
    $('m-collage-gap').addEventListener('input', (e) => {
      st.collageGap = Number(e.target.value);
      $('m-collage-gap-val').textContent = `${st.collageGap}px`;
      renderCollagePreview();
    });
    $('m-cc-scale').addEventListener('input', (e) => {
      const item = st.collageImages[st.selectedCollageIdx];
      if (!item) return;
      item.transform.scale = Number(e.target.value);
      $('m-cc-scale-val').textContent = `${item.transform.scale}%`;
      renderCollagePreview();
    });
    $('m-cc-rot').addEventListener('input', (e) => {
      const item = st.collageImages[st.selectedCollageIdx];
      if (!item) return;
      item.transform.rotate = Number(e.target.value);
      $('m-cc-rot-val').textContent = `${item.transform.rotate}°`;
      renderCollagePreview();
    });
    $('m-cc-reset').addEventListener('click', () => {
      const item = st.collageImages[st.selectedCollageIdx];
      if (!item) return;
      item.transform = { scale: 100, rotate: 0, offsetX: 0, offsetY: 0 };
      syncCollageCellUI();
      renderCollagePreview();
    });
    $('m-collage-apply').addEventListener('click', () => {
      const tpl = getActiveCollageTpl();
      if (!tpl || st.collageImages.length < 2) return;
      const hi = document.createElement('canvas');
      renderCollageToCanvas(hi, st.collageImages, tpl, { aspectId: st.collageAspect, maxSide: 2048, gap: st.collageGap });
      st.isCollageActive = false;
      setSourceImage(hi, true);
    });
    $('m-collage-save').addEventListener('click', () => {
      const tpl = getActiveCollageTpl();
      if (!tpl || st.collageImages.length < 2) return;
      const hi = document.createElement('canvas');
      renderCollageToCanvas(hi, st.collageImages, tpl, { aspectId: st.collageAspect, maxSide: 2048, gap: st.collageGap });
      hi.toBlob((blob) => blob && triggerDownload(blob, `purebeauty_collage_${hi.width}x${hi.height}.jpg`), 'image/jpeg', 0.95);
    });

    // AI判定
    $('m-ai-scan-btn').addEventListener('click', async () => {
      if (!st.sourceImage) return;
      $('m-ai-out').textContent = 'スキャン中...';
      const blob = await buildExportBlob('image/jpeg', 0.95);
      const rep = scanBufferForAiMetadata(await blob.arrayBuffer());
      renderScanSummary($('m-ai-out'), rep, true);
    });
    $('m-ai-save-btn').addEventListener('click', async () => {
      if (!st.sourceImage) return;
      const blob = await buildExportBlob('image/jpeg', 0.95);
      triggerDownload(blob, 'purebeauty_check.jpg');
    });

    // レシピ
    $('m-rcp-copy').addEventListener('click', async () => {
      const code = refreshRecipeCode();
      try {
        await navigator.clipboard.writeText(code);
        $('m-rcp-toast').textContent = `コピーしました（${code.length}文字）`;
      } catch {
        $('m-rcp-out').select();
        $('m-rcp-toast').textContent = '選択しました。コピーして共有してください。';
      }
    });
    $('m-rcp-save').addEventListener('click', () => {
      const code = refreshRecipeCode();
      const name = $('m-rcp-name').value.trim() || 'マイレシピ';
      saveRecipeToStorage(name, code);
      $('m-rcp-name').value = '';
      renderSavedRecipes();
      $('m-rcp-toast').textContent = `「${name}」を保存しました`;
    });
    $('m-rcp-import').addEventListener('click', () => {
      const code = $('m-rcp-in').value.trim();
      try {
        const { params, appliedCount } = decodeRecipeCode(code);
        st.params = params;
        syncAllControls();
        refreshRecipeCode();
        scheduleRender();
        $('m-rcp-toast').textContent = `レシピを適用しました（${appliedCount}項目）`;
      } catch (err) {
        $('m-rcp-toast').textContent = err.message;
      }
    });

    // 書き出しモーダル
    $('m-btn-export').addEventListener('click', () => {
      if (!st.sourceImage) return;
      const d = getDims(st.sourceImage);
      $('m-exp-w').value = d.w;
      $('m-exp-h').value = d.h;
      $('m-export-modal').classList.remove('hidden');
    });
    $('m-exp-cancel').addEventListener('click', () => $('m-export-modal').classList.add('hidden'));
    $('m-exp-run').addEventListener('click', async () => {
      const fmt = $('m-exp-format').value;
      const ext = fmt === 'image/png' ? 'png' : fmt === 'image/webp' ? 'webp' : 'jpg';
      const w = Number($('m-exp-w').value) || 0;
      const h = Number($('m-exp-h').value) || 0;
      const blob = await buildExportBlob(fmt, 0.95, w, h);
      triggerDownload(blob, `purebeauty_${Date.now()}.${ext}`);
      $('m-export-modal').classList.add('hidden');
    });

    // ---------- Pointer Events（指タッチ＆マウス統一キャンバス操作） ----------
    const getPt = (e) => {
      const rect = previewCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * previewCanvas.width,
        y: ((e.clientY - rect.top) / rect.height) * previewCanvas.height,
      };
    };

    previewCanvas.addEventListener('pointerdown', (e) => {
      if (!previewCanvas.width) return;
      previewCanvas.setPointerCapture?.(e.pointerId);
      const pt = getPt(e);

      if (st.isCollageActive && st.collageImages.length > 0) {
        const tpl = getActiveCollageTpl();
        if (!tpl) return;
        const nx = pt.x / previewCanvas.width;
        const ny = pt.y / previewCanvas.height;
        const idx = tpl.cells.findIndex((c) => nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h);
        if (idx >= 0 && idx < st.collageImages.length) {
          st.selectedCollageIdx = idx;
          const item = st.collageImages[idx];
          const cell = tpl.cells[idx];
          st.pointerAct = {
            type: 'collage',
            idx,
            startX: pt.x,
            startY: pt.y,
            startOx: item.transform.offsetX,
            startOy: item.transform.offsetY,
            cw: Math.max(10, cell.w * previewCanvas.width),
            ch: Math.max(10, cell.h * previewCanvas.height),
          };
          renderCollageUI();
          renderCollagePreview();
        }
        return;
      }

      if (st.blemishMode && st.workCanvas) {
        const maxSide = Math.max(st.workCanvas.width, st.workCanvas.height);
        st.blemishSpots.push({
          x: pt.x / previewCanvas.width,
          y: pt.y / previewCanvas.height,
          radiusRatio: st.blemishSize / maxSide,
          strength: 0.85,
        });
        updateBlemishBtns();
        scheduleRender();
        return;
      }

      if (st.nailBrushMode && st.nailMaskCanvas) {
        pushNailHistory();
        st.pointerAct = { type: 'nail', last: pt };
        paintNail(pt, pt);
        return;
      }

      if (st.mosaicMode && st.mosaicMaskCanvas) {
        pushMosaicHistory();
        st.pointerAct = { type: 'mosaic', last: pt };
        paintMosaic(pt, pt);
        return;
      }

      if (st.bgBlurBrushMode && st.bgMaskCanvas) {
        st.pointerAct = { type: 'bgblur', last: pt };
        paintBg(pt, pt);
        return;
      }

      if (st.cropMode) {
        st.pointerAct = {
          type: 'crop',
          startX: pt.x / previewCanvas.width,
          startY: pt.y / previewCanvas.height,
          startRect: { ...st.cropRect },
        };
      }
    });

    previewCanvas.addEventListener('pointermove', (e) => {
      if (!st.pointerAct) return;
      const pt = getPt(e);
      const act = st.pointerAct;

      if (act.type === 'collage') {
        const item = st.collageImages[act.idx];
        if (!item) return;
        item.transform.offsetX = Math.max(-100, Math.min(100, Math.round(act.startOx + ((pt.x - act.startX) / act.cw) * 100)));
        item.transform.offsetY = Math.max(-100, Math.min(100, Math.round(act.startOy + ((pt.y - act.startY) / act.ch) * 100)));
        renderCollagePreview();
      } else if (act.type === 'nail') {
        paintNail(act.last, pt);
        act.last = pt;
      } else if (act.type === 'mosaic') {
        paintMosaic(act.last, pt);
        act.last = pt;
      } else if (act.type === 'bgblur') {
        paintBg(act.last, pt);
        act.last = pt;
      } else if (act.type === 'crop') {
        const dx = pt.x / previewCanvas.width - act.startX;
        const dy = pt.y / previewCanvas.height - act.startY;
        st.cropRect.x = Math.max(0, Math.min(1 - act.startRect.w, act.startRect.x + dx));
        st.cropRect.y = Math.max(0, Math.min(1 - act.startRect.h, act.startRect.y + dy));
        drawOverlay();
      }
    });

    const endPtr = () => {
      st.pointerAct = null;
      updateNailBtns();
      updateMosaicBtns();
    };
    previewCanvas.addEventListener('pointerup', endPtr);
    previewCanvas.addEventListener('pointercancel', endPtr);
  }

  // ---------- マスク＆画像読み込み ----------

  function getDims(src) {
    return { w: src.naturalWidth || src.width || 0, h: src.naturalHeight || src.height || 0 };
  }

  function updateBlemishBtns() {
    const n = st.blemishSpots.length;
    $('m-blemish-undo').disabled = n === 0;
    $('m-blemish-clear').disabled = n === 0;
  }

  function initMasks(w, h) {
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    st.nailMaskCanvas = mk();
    st.nailEraseCanvas = mk();
    st.nailHistory = [];
    st.hasNailPaint = false;
    st.hasNailErase = false;
    st.mosaicMaskCanvas = mk();
    st.mosaicHistory = [];
    st.hasMosaicPaint = false;
    st.bgMaskCanvas = mk();
    updateNailBtns();
    updateMosaicBtns();
  }

  function pushNailHistory() {
    const w = st.nailMaskCanvas.width, h = st.nailMaskCanvas.height;
    st.nailHistory.push({
      p: st.nailMaskCanvas.getContext('2d').getImageData(0, 0, w, h),
      e: st.nailEraseCanvas.getContext('2d').getImageData(0, 0, w, h),
    });
    if (st.nailHistory.length > 10) st.nailHistory.shift();
  }
  function paintNail(a, b) {
    const draw = (c, comp, col) => {
      const ctx = c.getContext('2d');
      ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 26; ctx.globalCompositeOperation = comp; ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    };
    if (st.nailTool === 'erase') {
      draw(st.nailMaskCanvas, 'destination-out', '#000');
      draw(st.nailEraseCanvas, 'source-over', '#fff');
      st.hasNailErase = true;
    } else {
      draw(st.nailEraseCanvas, 'destination-out', '#000');
      draw(st.nailMaskCanvas, 'source-over', '#fff');
      st.hasNailPaint = true;
    }
    scheduleRender();
  }
  function undoNail() {
    const prev = st.nailHistory.pop();
    if (!prev) return;
    st.nailMaskCanvas.getContext('2d').putImageData(prev.p, 0, 0);
    st.nailEraseCanvas.getContext('2d').putImageData(prev.e, 0, 0);
    updateNailBtns();
    scheduleRender();
  }
  function clearNailMasks() {
    if (st.nailMaskCanvas) st.nailMaskCanvas.getContext('2d').clearRect(0, 0, st.nailMaskCanvas.width, st.nailMaskCanvas.height);
    if (st.nailEraseCanvas) st.nailEraseCanvas.getContext('2d').clearRect(0, 0, st.nailEraseCanvas.width, st.nailEraseCanvas.height);
    st.nailHistory = []; st.hasNailPaint = false; st.hasNailErase = false;
    updateNailBtns();
  }
  function updateNailBtns() {
    $('m-nail-undo').disabled = st.nailHistory.length === 0;
    $('m-nail-clear').disabled = !st.hasNailPaint && !st.hasNailErase;
  }

  function pushMosaicHistory() {
    const w = st.mosaicMaskCanvas.width, h = st.mosaicMaskCanvas.height;
    st.mosaicHistory.push(st.mosaicMaskCanvas.getContext('2d').getImageData(0, 0, w, h));
    if (st.mosaicHistory.length > 10) st.mosaicHistory.shift();
  }
  function paintMosaic(a, b) {
    const ctx = st.mosaicMaskCanvas.getContext('2d');
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 44;
    ctx.globalCompositeOperation = st.mosaicTool === 'erase' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    if (st.mosaicTool !== 'erase') st.hasMosaicPaint = true;
    scheduleRender();
  }
  function undoMosaic() {
    const prev = st.mosaicHistory.pop();
    if (!prev) return;
    st.mosaicMaskCanvas.getContext('2d').putImageData(prev, 0, 0);
    updateMosaicBtns();
    scheduleRender();
  }
  function clearMosaicMask() {
    if (st.mosaicMaskCanvas) st.mosaicMaskCanvas.getContext('2d').clearRect(0, 0, st.mosaicMaskCanvas.width, st.mosaicMaskCanvas.height);
    st.mosaicHistory = []; st.hasMosaicPaint = false;
    updateMosaicBtns();
  }
  function updateMosaicBtns() {
    $('m-mosaic-undo').disabled = st.mosaicHistory.length === 0;
    $('m-mosaic-clear').disabled = !st.hasMosaicPaint;
  }

  function populateBgMask() {
    if (!st.bgMaskCanvas) return;
    const w = st.bgMaskCanvas.width, h = st.bgMaskCanvas.height;
    const ctx = st.bgMaskCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (st.personMask) {
      const pm = st.personMask;
      const tmp = document.createElement('canvas');
      tmp.width = pm.width; tmp.height = pm.height;
      const tCtx = tmp.getContext('2d');
      const id = tCtx.createImageData(pm.width, pm.height);
      for (let i = 0; i < pm.data.length; i++) {
        const bg = 1 - pm.data[i];
        const a = bg > 0.45 ? Math.min(255, Math.round(((bg - 0.35) / 0.45) * 255)) : 0;
        id.data[i * 4] = 255; id.data[i * 4 + 1] = 255; id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = a;
      }
      tCtx.putImageData(id, 0, 0);
      ctx.drawImage(tmp, 0, 0, w, h);
    }
  }

  function paintBg(a, b) {
    const ctx = st.bgMaskCanvas.getContext('2d');
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 54;
    ctx.globalCompositeOperation = st.bgBlurTool === 'remove_bg' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    scheduleRender();
  }

  function loadImageFile(file) {
    if (file.arrayBuffer) {
      file.arrayBuffer().then((buf) => {
        renderScanSummary($('m-ai-orig'), scanBufferForAiMetadata(buf), false);
      }).catch(() => {});
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => alert('画像を読み込めませんでした（JPG/PNG/WebP を選択してください）。');
      img.onload = () => setSourceImage(img, true);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function setSourceImage(imgOrCanvas, isOriginal) {
    if (isOriginal) {
      st.originalLoadedImage = imgOrCanvas;
      st.hasAppliedTransform = false;
    }
    st.sourceImage = imgOrCanvas;
    st.landmarks = null; st.personMask = null; st.handLandmarks = [];
    st.blemishSpots = []; st.rotateAngle = 0; st.imageScale = 100; st.cropMode = false;
    $('m-rot').value = 0; $('m-rot-val').textContent = '0°';
    $('m-scale').value = 100; $('m-scale-val').textContent = '100%';
    $('m-tf-apply').disabled = true;
    $('m-tf-revert').disabled = !st.hasAppliedTransform;
    updateBlemishBtns();

    const { w: ow, h: oh } = getDims(imgOrCanvas);
    const sc = Math.min(1, PREVIEW_MAX_SIDE / Math.max(ow, oh));
    const pw = Math.max(1, Math.round(ow * sc));
    const ph = Math.max(1, Math.round(oh * sc));

    const work = document.createElement('canvas');
    work.width = pw; work.height = ph;
    work.getContext('2d').drawImage(imgOrCanvas, 0, 0, pw, ph);
    st.workCanvas = work;

    const proc = document.createElement('canvas');
    proc.width = pw; proc.height = ph;
    st.processedCanvas = proc;

    initMasks(pw, ph);
    previewCanvas.width = pw; previewCanvas.height = ph;
    overlayCanvas.width = pw; overlayCanvas.height = ph;

    $('m-empty').classList.add('hidden');
    $('m-canvas-wrap').classList.remove('hidden');
    $('m-btn-export').disabled = false;
    $('m-ai-scan-btn').disabled = false;
    $('m-ai-save-btn').disabled = false;

    scheduleRender();
    setStatus('loading', '顔・手・背景を解析中...');
    const [lm, pm, hands] = await Promise.all([
      detectFaceLandmarks(work).catch(() => null),
      segmentPersonMask(work).catch(() => null),
      detectHandLandmarks(work).catch(() => []),
    ]);
    st.landmarks = lm; st.personMask = pm; st.handLandmarks = hands || [];
    populateBgMask();

    const ns = $('m-nail-status');
    if (st.handLandmarks.length > 0) {
      ns.className = 'm-pill m-pill-ok';
      ns.textContent = `✅ 手を検出（${st.handLandmarks.length}手・色を選ぶだけで適用）`;
    } else {
      ns.className = 'm-pill m-pill-warn';
      ns.textContent = '手が未検出（下の微調整ブラシで塗れます）';
    }

    if (lm && pm) setStatus('ok', pm.isMulticlass ? '顔＋肌・服分離OK' : '顔＋背景分離OK');
    else if (lm) setStatus('ok', '顔認識OK');
    else setStatus('warn', '顔未検出（美肌・色補正OK）');

    scheduleRender();
  }

  // ---------- レンダリング ----------

  function scheduleRender() {
    if (!st.workCanvas || st.renderQueued || st.isCollageActive) return;
    st.renderQueued = true;
    requestAnimationFrame(() => {
      st.renderQueued = false;
      runPipeline(
        st.workCanvas, st.processedCanvas, st.landmarks, st.personMask, st.handLandmarks,
        st.params, st.blemishSpots,
        st.hasNailPaint ? st.nailMaskCanvas : null,
        st.hasNailErase ? st.nailEraseCanvas : null,
        st.bgMaskCanvas,
        st.hasMosaicPaint ? st.mosaicMaskCanvas : null
      );
      drawComposite();
      drawOverlay();
    });
  }

  function runPipeline(src, dst, lm, pm, hands, params, spots, nailM, nailE, bgM, mosM) {
    const w = dst.width, h = dst.height;
    const ctx = dst.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    if (spots.length > 0) applyBlemishHealing(ctx, w, h, spots);
    if (lm) applyReshapeWarp(ctx, w, h, lm, params.reshape, pm);
    applySkinBeauty(ctx, w, h, params.beauty, lm, pm);
    if (lm) applyMakeupEffects(ctx, w, h, lm, params.beauty, params.makeup);
    if (nailM || (params.nail?.autoEnabled && hands && hands.length > 0)) {
      applyNailColor(ctx, w, h, nailM, params.nail, hands, pm, nailE);
    }
    if (bgM && params.bgBlur?.enabled) applyBackgroundBlur(ctx, w, h, bgM, params.bgBlur);
    if (mosM && params.mosaic?.enabled) applyPrivacyLayer(ctx, w, h, mosM, params.mosaic);
    if (params.flash && params.flash.intensity > 0) applyFlashLight(ctx, w, h, params.flash, lm, pm);
    applyToneAdjustments(ctx, w, h, params.tone);
  }

  function drawComposite() {
    if (!st.workCanvas || !st.processedCanvas) return;
    const w = previewCanvas.width, h = previewCanvas.height;
    const ctx = previewCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (st.rotateAngle !== 0 || st.imageScale !== 100) {
      ctx.fillStyle = '#0e0f13'; ctx.fillRect(0, 0, w, h);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate((st.rotateAngle * Math.PI) / 180);
      const sc = st.imageScale / 100;
      ctx.scale(sc, sc);
      ctx.translate(-w * 0.5, -h * 0.5);
    }
    ctx.drawImage(st.isCompareHold ? st.workCanvas : st.processedCanvas, 0, 0);
    ctx.restore();
  }

  function drawOverlay() {
    if (!st.workCanvas || st.isCollageActive) return;
    const w = overlayCanvas.width, h = overlayCanvas.height;
    const ctx = overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    if (st.params.bgBlur?.showMask && st.bgMaskCanvas) {
      const t = document.createElement('canvas');
      t.width = w; t.height = h;
      const tc = t.getContext('2d');
      tc.drawImage(st.bgMaskCanvas, 0, 0, w, h);
      tc.globalCompositeOperation = 'source-in';
      tc.fillStyle = 'rgba(236, 72, 153, 0.42)';
      tc.fillRect(0, 0, w, h);
      ctx.drawImage(t, 0, 0);
    }

    if (st.cropMode) {
      const r = st.cropRect;
      const rx = r.x * w, ry = r.y * h, rw = r.w * w, rh = r.h * h;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(rx, ry, rw, rh); ctx.fill('evenodd');
      ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 3; ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }

  // ---------- 回転・切抜・コラージュ・AI・レシピ・書き出し ----------

  function resetCropRect(ratioStr) {
    if (!st.workCanvas) return;
    const w = st.workCanvas.width, h = st.workCanvas.height;
    if (ratioStr === 'free') { st.cropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }; return; }
    const [rw, rh] = ratioStr.split(':').map(Number);
    const target = rw / rh;
    let nw, nh;
    if (w / h > target) { nh = 0.86; nw = (nh * h * target) / w; }
    else { nw = 0.86; nh = (nw * w) / (target * h); }
    st.cropRect = { x: (1 - nw) * 0.5, y: (1 - nh) * 0.5, w: nw, h: nh };
  }

  function renderTransformed(src, deg, scalePct, useCrop, rect) {
    const { w: sw, h: sh } = getDims(src);
    const rot = document.createElement('canvas');
    rot.width = sw; rot.height = sh;
    const rc = rot.getContext('2d');
    rc.translate(sw * 0.5, sh * 0.5);
    rc.rotate((deg * Math.PI) / 180);
    const sc = scalePct / 100;
    rc.scale(sc, sc);
    rc.drawImage(src, -sw * 0.5, -sh * 0.5, sw, sh);
    if (!useCrop) return rot;
    const cx = Math.round(rect.x * sw), cy = Math.round(rect.y * sh);
    const cw = Math.max(32, Math.round(rect.w * sw)), ch = Math.max(32, Math.round(rect.h * sh));
    const out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(rot, cx, cy, cw, ch, 0, 0, cw, ch);
    return out;
  }

  function buildCollageStaticUI() {
    const aspWrap = $('m-collage-aspects');
    aspWrap.innerHTML = '';
    for (const a of COLLAGE_ASPECTS) {
      const b = document.createElement('button');
      b.className = `m-chip ${st.collageAspect === a.id ? 'active' : ''}`;
      b.textContent = a.id;
      b.addEventListener('click', () => {
        st.collageAspect = a.id;
        buildCollageStaticUI();
        renderCollagePreview();
      });
      aspWrap.appendChild(b);
    }
    renderCollageUI();
  }

  function getActiveCollageTpl() {
    const key = Math.max(2, Math.min(9, st.collageImages.length));
    const list = COLLAGE_TEMPLATES[key] || [];
    return list.find((t) => t.id === st.collageTplId) || list[0] || null;
  }

  function addCollageFiles(files) {
    const remain = 9 - st.collageImages.length;
    const list = files.slice(0, remain);
    let done = 0;
    list.forEach((f) => {
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          st.collageImages.push({ img, src: r.result, transform: { scale: 100, rotate: 0, offsetX: 0, offsetY: 0 } });
          done++;
          if (done === list.length) {
            renderCollageUI();
            renderCollagePreview();
          }
        };
        img.src = r.result;
      };
      r.readAsDataURL(f);
    });
  }

  function syncCollageCellUI() {
    const item = st.collageImages[st.selectedCollageIdx];
    const box = $('m-collage-cell-box');
    if (!item) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('m-collage-cell-title').textContent = `選択中（#${st.selectedCollageIdx + 1}）を個別調整（枠内ドラッグで移動）`;
    $('m-cc-scale').value = item.transform.scale;
    $('m-cc-scale-val').textContent = `${item.transform.scale}%`;
    $('m-cc-rot').value = item.transform.rotate;
    $('m-cc-rot-val').textContent = `${item.transform.rotate}°`;
  }

  function renderCollageUI() {
    const n = st.collageImages.length;
    $('m-collage-count').textContent = `読み込み済み: ${n} / 9 枚`;
    $('m-collage-clear').disabled = n === 0;
    $('m-collage-apply').disabled = n < 2;
    $('m-collage-save').disabled = n < 2;
    if (st.selectedCollageIdx >= n) st.selectedCollageIdx = Math.max(0, n - 1);

    const th = $('m-collage-thumbs');
    th.innerHTML = '';
    st.collageImages.forEach((item, idx) => {
      const el = document.createElement('div');
      el.className = `m-cthumb ${idx === st.selectedCollageIdx ? 'active' : ''}`;
      el.innerHTML = `<img src="${item.src}" /><span class="m-cnum">${idx + 1}</span><button class="m-cdel">×</button>`;
      el.addEventListener('click', (e) => {
        if (e.target.classList.contains('m-cdel')) {
          st.collageImages.splice(idx, 1);
          renderCollageUI();
          renderCollagePreview();
          return;
        }
        st.selectedCollageIdx = idx;
        renderCollageUI();
        renderCollagePreview();
      });
      th.appendChild(el);
    });

    const key = Math.max(2, Math.min(9, n));
    const tpls = COLLAGE_TEMPLATES[key] || [];
    if (!tpls.some((t) => t.id === st.collageTplId)) st.collageTplId = tpls[0]?.id || '';
    const tg = $('m-collage-tpls');
    tg.innerHTML = '';
    for (const tpl of tpls) {
      const b = document.createElement('button');
      b.className = `m-tpl-btn ${tpl.id === st.collageTplId ? 'active' : ''}`;
      b.innerHTML = `${buildTemplateSvg(tpl)}<span>${tpl.name}</span>`;
      b.addEventListener('click', () => {
        st.collageTplId = tpl.id;
        renderCollageUI();
        renderCollagePreview();
      });
      tg.appendChild(b);
    }
    syncCollageCellUI();
  }

  function renderCollagePreview() {
    if (st.collageImages.length === 0) return;
    const tpl = getActiveCollageTpl();
    if (!tpl) return;
    st.isCollageActive = true;
    $('m-empty').classList.add('hidden');
    $('m-canvas-wrap').classList.remove('hidden');

    renderCollageToCanvas(previewCanvas, st.collageImages, tpl, {
      aspectId: st.collageAspect, maxSide: 960, gap: st.collageGap,
    });

    overlayCanvas.width = previewCanvas.width;
    overlayCanvas.height = previewCanvas.height;
    const oc = overlayCanvas.getContext('2d');
    oc.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    const sel = tpl.cells[st.selectedCollageIdx];
    if (sel) {
      const g = Math.round(st.collageGap * (960 / 1000));
      const iw = previewCanvas.width - g, ih = previewCanvas.height - g;
      oc.strokeStyle = '#f472b6'; oc.lineWidth = 4;
      oc.strokeRect(sel.x * iw + g + 2, sel.y * ih + g + 2, sel.w * iw - g - 4, sel.h * ih - g - 4);
    }
  }

  function buildAiSitesUI() {
    const wrap = $('m-ai-sites');
    wrap.innerHTML = '';
    for (const s of EXTERNAL_AI_SITES) {
      const card = document.createElement('div');
      card.className = 'm-site-card';
      card.innerHTML = `<span>${s.name}</span><a class="m-btn m-btn-sub" href="${s.url}" target="_blank" rel="noopener">開く</a>`;
      wrap.appendChild(card);
    }
  }

  function renderScanSummary(el, rep, isOut) {
    const n = rep.details ? rep.details.length : 0;
    const head = rep.hasHighRisk ? '⚠️ AI関連メタデータ検出' : isOut ? '✅ クリーン（メタデータ0件）' : '✅ AIタグ未検出';
    let html = `<strong>${head}</strong> (${rep.format} / ${rep.sizeLabel} / ${n}件)`;
    if (n > 0) {
      html += '<div style="margin-top:4px;font-size:10.5px;color:#9ea4b8;">' +
        rep.details.slice(0, 6).map((d) => `${escapeHtml(d.key)}: ${escapeHtml(d.value)}`).join('<br>') +
        '</div>';
    }
    el.innerHTML = html;
  }

  function refreshRecipeCode() {
    const code = encodeRecipeCode(st.params);
    $('m-rcp-out').value = code;
    return code;
  }

  function renderSavedRecipes() {
    const list = loadSavedRecipes();
    const wrap = $('m-rcp-list');
    wrap.innerHTML = '';
    for (const item of list) {
      const card = document.createElement('div');
      card.className = 'm-site-card';
      card.innerHTML = `<span>${escapeHtml(item.name)}</span><div style="display:flex;gap:4px;"><button class="m-btn m-btn-primary" data-a="apply">適用</button><button class="m-btn m-btn-ghost" data-a="del">×</button></div>`;
      card.querySelector('[data-a="apply"]').addEventListener('click', () => {
        const { params } = decodeRecipeCode(item.code);
        st.params = params;
        syncAllControls();
        scheduleRender();
        $('m-rcp-toast').textContent = `「${item.name}」を適用しました`;
      });
      card.querySelector('[data-a="del"]').addEventListener('click', () => {
        deleteRecipeFromStorage(item.id);
        renderSavedRecipes();
      });
      wrap.appendChild(card);
    }
  }

  function buildExportBlob(fmt, quality, reqW = 0, reqH = 0) {
    return new Promise((resolve) => {
      const { w: bw, h: bh } = getDims(st.sourceImage);
      const src = document.createElement('canvas'); src.width = bw; src.height = bh;
      src.getContext('2d').drawImage(st.sourceImage, 0, 0, bw, bh);
      const dst = document.createElement('canvas'); dst.width = bw; dst.height = bh;
      runPipeline(
        src, dst, st.landmarks, st.personMask, st.handLandmarks, st.params, st.blemishSpots,
        st.hasNailPaint ? st.nailMaskCanvas : null,
        st.hasNailErase ? st.nailEraseCanvas : null,
        st.bgMaskCanvas,
        st.hasMosaicPaint ? st.mosaicMaskCanvas : null
      );
      let fin = dst;
      if (st.rotateAngle !== 0 || st.imageScale !== 100 || st.cropMode) {
        fin = renderTransformed(dst, st.rotateAngle, st.imageScale, st.cropMode, st.cropRect);
      }
      if (reqW >= 32 && reqH >= 32 && (reqW !== fin.width || reqH !== fin.height)) {
        const rs = document.createElement('canvas'); rs.width = reqW; rs.height = reqH;
        rs.getContext('2d').drawImage(fin, 0, 0, reqW, reqH);
        fin = rs;
      }
      fin.toBlob((blob) => resolve(blob), fmt, quality);
    });
  }

  function triggerDownload(blob, filename) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  init();
})(window.PureBeauty);
