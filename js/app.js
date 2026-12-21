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
    drawLandmarkGuide,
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

  const PREVIEW_MAX_SIDE = 1080;

  const MENU_CATEGORIES = {
    beauty_cat: [
      { id: 'presets', icon: '✨', label: 'プリセット' },
      { id: 'beauty', icon: '🫧', label: '美肌' },
      { id: 'makeup', icon: '💄', label: 'メイク' },
      { id: 'reshape', icon: '🪞', label: '輪郭' },
      { id: 'nail', icon: '💅', label: 'ネイル' },
    ],
    color_cat: [
      { id: 'tone', icon: '🎨', label: '色補正' },
      { id: 'flash', icon: '⚡', label: 'フラッシュ' },
    ],
    edit_cat: [
      { id: 'retouch', icon: '🩹', label: 'シミ消し' },
      { id: 'mosaic', icon: '🌫️', label: 'モザイク' },
      { id: 'transform', icon: '✂️', label: '切抜・回転' },
      { id: 'collage', icon: '🧩', label: 'コラージュ' },
    ],
    tools_cat: [
      { id: 'aicheck', icon: '🔍', label: 'AI判定' },
      { id: 'recipes', icon: '🔑', label: 'レシピ' },
    ],
  };

  const appState = {
    activeCategory: 'beauty_cat',
    activeTabByCategory: {
      beauty_cat: 'presets',
      color_cat: 'tone',
      edit_cat: 'retouch',
      tools_cat: 'aicheck',
    },
    originalLoadedImage: null,  // 最初に読み込んだ元画像（やり直し用）
    sourceImage: null,          // 現在のベース画像（Image または Canvas）
    workCanvas: null,
    processedCanvas: null,
    nailMaskCanvas: null,       // ネイル手動塗り足しマスク
    nailEraseCanvas: null,      // ネイル手動消しゴムマスク（自動検出のはみ出し削り用）
    nailHistory: [],            // Undo用 { paint, erase } 履歴（最大15手）
    hasNailPaint: false,
    hasNailErase: false,
    handLandmarks: [],          // 検出された手ランドマーク（最大2手）
    mosaicMaskCanvas: null,     // モザイク・ぼかし・油絵レイヤーマスク
    mosaicHistory: [],
    hasMosaicPaint: false,
    bgMaskCanvas: null,         // 背景ボカシ用マスク（白=背景, 透明=人物）
    bgMaskHistory: [],
    landmarks: null,
    personMask: null,           // Selfie Segmentation 人物マスク
    params: createDefaultParams(),
    blemishSpots: [],
    activeMakeupPreset: 'none',
    activeFilterPreset: 'none',
    activeFlashPreset: 'none',
    makeupPresetBase: null,     // プリセット100%時の基準値（全体強度スライダー用）
    filterPresetBase: null,
    makeupStrength: 100,
    filterStrength: 100,
    activeMakeupSubtab: 'lip',
    isComparingHold: false,
    isSplitMode: false,
    splitRatio: 0.5,
    zoom: 1,
    showLandmarks: false,
    blemishMode: false,
    blemishSize: 18,
    blemishStrength: 85,
    nailMode: false,
    nailTool: 'paint',          // 'paint' | 'erase'
    nailBrushSize: 14,
    isPaintingNail: false,
    lastNailPt: null,
    // モザイク・油絵ペン＆背景範囲調整ブラシ状態
    mosaicMode: false,
    mosaicTool: 'paint',        // 'paint' | 'erase'
    mosaicBrushSize: 26,
    isPaintingMosaic: false,
    lastMosaicPt: null,
    bgBlurBrushMode: false,
    bgBlurTool: 'add_bg',       // 'add_bg' | 'remove_bg'
    bgBlurBrushSize: 32,
    isPaintingBgMask: false,
    lastBgPt: null,
    // 回転・トリミング・拡大縮小・出力サイズ状態
    rotateAngle: 0,             // -180..180
    imageScale: 100,            // 50..200 (%)
    cropMode: false,
    cropRatio: 'free',          // 'free' | '1:1' | '4:3' | '3:4' | '16:9' | '9:16' | '4:5'
    cropRect: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, // 正規化座標 (0..1)
    cropDragState: null,        // { mode: 'move'|'nw'|'ne'|'sw'|'se', startX, startY, startRect }
    hasAppliedTransform: false,
    exportWidth: 0,
    exportHeight: 0,
    exportAspectLock: true,
    // コラージュ状態
    collageImages: [],          // [{ id, img, src, name, transform: { scale, rotate, offsetX, offsetY } }] 最大9枚
    selectedCollageIdx: 0,
    collageDragState: null,
    collageTemplateId: '',
    collageAspect: '2:3',
    collageFit: 'cover',
    collageGap: 6,
    collageRadius: 0,
    collageBgColor: '#000000',
    isCollagePreviewActive: false,
    renderQueued: false,
  };

  const dom = {
    fileInput: document.getElementById('file-input'),
    dropZone: document.getElementById('drop-zone'),
    emptyState: document.getElementById('empty-state'),
    canvasWrapper: document.getElementById('canvas-wrapper'),
    canvasViewport: document.getElementById('canvas-viewport'),
    previewCanvas: document.getElementById('preview-canvas'),
    overlayCanvas: document.getElementById('overlay-canvas'),
    splitHandle: document.getElementById('split-handle'),
    faceStatus: document.getElementById('face-status'),
    imageDims: document.getElementById('image-dims'),
    zoomLabel: document.getElementById('zoom-label'),
    btnCompareHold: document.getElementById('btn-compare-hold'),
    btnSplitToggle: document.getElementById('btn-split-toggle'),
    btnResetAll: document.getElementById('btn-reset-all'),
    btnSwitchMobile: document.getElementById('btn-switch-mobile'),
    btnExportOpen: document.getElementById('btn-export-open'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomFit: document.getElementById('btn-zoom-fit'),
    toggleLandmarks: document.getElementById('toggle-landmarks'),
    categorySubtabs: document.getElementById('category-subtabs'),
    makeupPresetGrid: document.getElementById('makeup-preset-grid'),
    filterPresetGrid: document.getElementById('filter-preset-grid'),
    makeupStrength: document.getElementById('makeup-strength'),
    makeupStrengthVal: document.getElementById('makeup-strength-val'),
    filterStrength: document.getElementById('filter-strength'),
    filterStrengthVal: document.getElementById('filter-strength-val'),
    skinScopeChips: document.getElementById('skin-scope-chips'),
    beautyQuickBlush: document.getElementById('beauty-quick-blush'),
    makeupSubtabs: document.getElementById('makeup-subtabs'),
    makeupSubpanel: document.getElementById('makeup-subpanel'),
    toggleLockBg: document.getElementById('toggle-lock-bg'),
    // ネイルUI
    nailDetectStatus: document.getElementById('nail-detect-status'),
    toggleNailAuto: document.getElementById('toggle-nail-auto'),
    nailShapeChips: document.getElementById('nail-shape-chips'),
    nailScale: document.getElementById('nail-scale'),
    nailScaleVal: document.getElementById('nail-scale-val'),
    nailOffset: document.getElementById('nail-offset'),
    nailOffsetVal: document.getElementById('nail-offset-val'),
    toggleNailMode: document.getElementById('toggle-nail-mode'),
    nailToolChips: document.getElementById('nail-tool-chips'),
    toggleNailSkinGuard: document.getElementById('toggle-nail-skin-guard'),
    nailBrushSize: document.getElementById('nail-brush-size'),
    nailBrushSizeVal: document.getElementById('nail-brush-size-val'),
    btnNailUndo: document.getElementById('btn-nail-undo'),
    btnNailClear: document.getElementById('btn-nail-clear'),
    nailSwatchGrid: document.getElementById('nail-swatch-grid'),
    nailCustomColor: document.getElementById('nail-custom-color'),
    nailIntensity: document.getElementById('nail-intensity'),
    nailIntensityVal: document.getElementById('nail-intensity-val'),
    nailSheer: document.getElementById('nail-sheer'),
    nailSheerVal: document.getElementById('nail-sheer-val'),
    nailGloss: document.getElementById('nail-gloss'),
    nailGlossVal: document.getElementById('nail-gloss-val'),
    // フラッシュUI
    flashPresetGrid: document.getElementById('flash-preset-grid'),
    flashIntensity: document.getElementById('flash-intensity'),
    flashIntensityVal: document.getElementById('flash-intensity-val'),
    flashBgDarken: document.getElementById('flash-bgdarken'),
    flashBgDarkenVal: document.getElementById('flash-bgdarken-val'),
    flashFaceSpec: document.getElementById('flash-facespec'),
    flashFaceSpecVal: document.getElementById('flash-facespec-val'),
    flashWallShadow: document.getElementById('flash-wallshadow'),
    flashWallShadowVal: document.getElementById('flash-wallshadow-val'),
    flashShadowDirChips: document.getElementById('flash-shadowdir-chips'),
    flashTempChips: document.getElementById('flash-temp-chips'),
    flashGrain: document.getElementById('flash-grain'),
    flashGrainVal: document.getElementById('flash-grain-val'),
    flashVignette: document.getElementById('flash-vignette'),
    flashVignetteVal: document.getElementById('flash-vignette-val'),
    // シミ消しUI
    toggleBlemishMode: document.getElementById('toggle-blemish-mode'),
    blemishSize: document.getElementById('blemish-size'),
    blemishSizeVal: document.getElementById('blemish-size-val'),
    blemishStrength: document.getElementById('blemish-strength'),
    blemishStrengthVal: document.getElementById('blemish-strength-val'),
    btnBlemishUndo: document.getElementById('btn-blemish-undo'),
    btnBlemishClear: document.getElementById('btn-blemish-clear'),
    blemishCount: document.getElementById('blemish-count'),
    // モザイク・油絵・背景ボカシUI
    toggleMosaicLayer: document.getElementById('toggle-mosaic-layer'),
    toggleMosaicMode: document.getElementById('toggle-mosaic-mode'),
    mosaicStyleChips: document.getElementById('mosaic-style-chips'),
    mosaicToolChips: document.getElementById('mosaic-tool-chips'),
    mosaicSize: document.getElementById('mosaic-size'),
    mosaicSizeVal: document.getElementById('mosaic-size-val'),
    mosaicBrush: document.getElementById('mosaic-brush'),
    mosaicBrushVal: document.getElementById('mosaic-brush-val'),
    btnMosaicUndo: document.getElementById('btn-mosaic-undo'),
    btnMosaicClear: document.getElementById('btn-mosaic-clear'),
    toggleBgBlurEnable: document.getElementById('toggle-bgblur-enable'),
    bgBlurStrength: document.getElementById('bgblur-strength'),
    bgBlurStrengthVal: document.getElementById('bgblur-strength-val'),
    toggleBgBlurShowMask: document.getElementById('toggle-bgblur-showmask'),
    toggleBgBlurBrush: document.getElementById('toggle-bgblur-brush'),
    bgBlurToolChips: document.getElementById('bgblur-tool-chips'),
    bgBlurBrush: document.getElementById('bgblur-brush'),
    bgBlurBrushVal: document.getElementById('bgblur-brush-val'),
    btnBgBlurUndo: document.getElementById('btn-bgblur-undo'),
    btnBgBlurReset: document.getElementById('btn-bgblur-reset'),
    // 切り抜き・回転・サイズ変更UI
    rotateAngle: document.getElementById('rotate-angle'),
    rotateAngleVal: document.getElementById('rotate-angle-val'),
    btnRotateLeft: document.getElementById('btn-rotate-left'),
    btnRotateReset: document.getElementById('btn-rotate-reset'),
    btnRotateRight: document.getElementById('btn-rotate-right'),
    imageScale: document.getElementById('image-scale'),
    imageScaleVal: document.getElementById('image-scale-val'),
    toggleCropMode: document.getElementById('toggle-crop-mode'),
    cropRatioChips: document.getElementById('crop-ratio-chips'),
    cropDimsHint: document.getElementById('crop-dims-hint'),
    btnTransformApply: document.getElementById('btn-transform-apply'),
    btnTransformRevert: document.getElementById('btn-transform-revert'),
    resizeWidth: document.getElementById('resize-width'),
    resizeHeight: document.getElementById('resize-height'),
    toggleResizeLock: document.getElementById('toggle-resize-lock'),
    btnResizeOrig: document.getElementById('btn-resize-orig'),
    btnOpenExportFromTab: document.getElementById('btn-open-export-from-tab'),
    // AI判定チェックUI
    aiScanOrigResult: document.getElementById('ai-scan-orig-result'),
    aiScanOutResult: document.getElementById('ai-scan-out-result'),
    btnAiScanOutput: document.getElementById('btn-ai-scan-output'),
    btnAiCopyImg: document.getElementById('btn-ai-copy-img'),
    btnAiSaveJpg: document.getElementById('btn-ai-save-jpg'),
    aiActionToast: document.getElementById('ai-action-toast'),
    aiSiteList: document.getElementById('ai-site-list'),
    // コラージュUI
    collageFileInput: document.getElementById('collage-file-input'),
    btnCollageClear: document.getElementById('btn-collage-clear'),
    collageCountText: document.getElementById('collage-count-text'),
    collageThumbList: document.getElementById('collage-thumb-list'),
    collageCellEditor: document.getElementById('collage-cell-editor'),
    collageCellTitle: document.getElementById('collage-cell-title'),
    collageCellScale: document.getElementById('collage-cell-scale'),
    collageCellScaleVal: document.getElementById('collage-cell-scale-val'),
    collageCellRotate: document.getElementById('collage-cell-rotate'),
    collageCellRotateVal: document.getElementById('collage-cell-rotate-val'),
    collageCellOx: document.getElementById('collage-cell-ox'),
    collageCellOxVal: document.getElementById('collage-cell-ox-val'),
    collageCellOy: document.getElementById('collage-cell-oy'),
    collageCellOyVal: document.getElementById('collage-cell-oy-val'),
    btnCollageCellRotL: document.getElementById('btn-collage-cell-rotl'),
    btnCollageCellRotR: document.getElementById('btn-collage-cell-rotr'),
    btnCollageCellReset: document.getElementById('btn-collage-cell-reset'),
    collageTplGrid: document.getElementById('collage-tpl-grid'),
    collageAspectChips: document.getElementById('collage-aspect-chips'),
    collageFitChips: document.getElementById('collage-fit-chips'),
    collageGap: document.getElementById('collage-gap'),
    collageGapVal: document.getElementById('collage-gap-val'),
    collageRadius: document.getElementById('collage-radius'),
    collageRadiusVal: document.getElementById('collage-radius-val'),
    collageBgSwatches: document.getElementById('collage-bg-swatches'),
    collageBgCustom: document.getElementById('collage-bg-custom'),
    btnCollageApply: document.getElementById('btn-collage-apply'),
    btnCollageDownload: document.getElementById('btn-collage-download'),
    // マイレシピ & パスワードUI
    rcpIncBeauty: document.getElementById('rcp-inc-beauty'),
    rcpIncMakeup: document.getElementById('rcp-inc-makeup'),
    rcpIncReshape: document.getElementById('rcp-inc-reshape'),
    rcpIncTone: document.getElementById('rcp-inc-tone'),
    rcpIncNail: document.getElementById('rcp-inc-nail'),
    recipeCodeOutput: document.getElementById('recipe-code-output'),
    recipeCodeLen: document.getElementById('recipe-code-len'),
    btnRecipeCopy: document.getElementById('btn-recipe-copy'),
    btnRecipeRefresh: document.getElementById('btn-recipe-refresh'),
    recipeNameInput: document.getElementById('recipe-name-input'),
    btnRecipeSave: document.getElementById('btn-recipe-save'),
    recipeToast: document.getElementById('recipe-toast'),
    recipeCodeInput: document.getElementById('recipe-code-input'),
    btnRecipeImport: document.getElementById('btn-recipe-import'),
    savedRecipeList: document.getElementById('saved-recipe-list'),
    // 書き出しUI
    exportModal: document.getElementById('export-modal'),
    exportFormat: document.getElementById('export-format'),
    exportQualityRow: document.getElementById('export-quality-row'),
    exportQuality: document.getElementById('export-quality'),
    exportQualityVal: document.getElementById('export-quality-val'),
    exportWidth: document.getElementById('export-width'),
    exportHeight: document.getElementById('export-height'),
    exportAspectLock: document.getElementById('export-aspect-lock'),
    exportScale: document.getElementById('export-scale'),
    btnExportCancel: document.getElementById('btn-export-cancel'),
    btnExportRun: document.getElementById('btn-export-run'),
  };

  function init() {
    applyIncomingHandoffRecipe();
    renderCategorySubtabs();
    buildPresetsUI();
    buildSkinScopeUI();
    buildSliderGroup('beauty');
    buildSliderGroup('reshape');
    buildSliderGroup('tone');
    renderQuickBlushPanel();
    renderMakeupSubpanel();
    buildNailPaletteUI();
    buildFlashPresetsUI();
    buildCollageStaticUI();
    buildAiSitesUI();
    renderSavedRecipesUI();
    refreshCurrentRecipeCode();
    bindEvents();
    preloadFaceDetector();
  }

  function applyIncomingHandoffRecipe() {
    try {
      const hash = location.hash || '';
      const m = hash.match(/recipe=([^&]+)/);
      const code = m ? decodeURIComponent(m[1]) : sessionStorage.getItem('pb_handoff_recipe');
      if (code && code.startsWith('PB1-')) {
        const { params } = decodeRecipeCode(code);
        appState.params = params;
        sessionStorage.removeItem('pb_handoff_recipe');
      }
    } catch {}
  }

  async function preloadFaceDetector() {
    setFaceStatus('loading', '顔検出エンジン準備中...');
    try {
      await initFaceDetector();
      setFaceStatus('ok', '顔検出エンジン準備完了');
    } catch (err) {
      console.warn('FaceDetector preload failed:', err);
      setFaceStatus('warn', '顔検出オフライン（美肌・色補正・ネイルは利用可能）');
    }
  }

  function setFaceStatus(type, text) {
    dom.faceStatus.className = `status-pill status-${type}`;
    dom.faceStatus.textContent = text;
  }

  // ---------- UI 構築 ----------

  function renderCategorySubtabs() {
    if (!dom.categorySubtabs) return;
    const catId = appState.activeCategory;
    const tabs = MENU_CATEGORIES[catId] || [];
    const currentTab = appState.activeTabByCategory[catId] || tabs[0]?.id;

    dom.categorySubtabs.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.className = `cat-tab-btn ${t.id === currentTab ? 'active' : ''}`;
      btn.dataset.tab = t.id;
      btn.innerHTML = `<span>${t.icon}</span><span>${t.label}</span>`;
      btn.addEventListener('click', () => {
        appState.activeTabByCategory[catId] = t.id;
        dom.categorySubtabs.querySelectorAll('.cat-tab-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.tab === t.id);
        });
        activateTab(t.id);
      });
      dom.categorySubtabs.appendChild(btn);
    }
  }

  function activateTab(tabId) {
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    const target = document.getElementById(`tab-${tabId}`);
    if (target) target.classList.add('active');

    if (tabId === 'nail' && appState.blemishMode) {
      appState.blemishMode = false;
      if (dom.toggleBlemishMode) dom.toggleBlemishMode.checked = false;
    } else if (tabId === 'retouch' && appState.nailMode) {
      appState.nailMode = false;
      if (dom.toggleNailMode) dom.toggleNailMode.checked = false;
    }
    if (tabId === 'recipes') {
      refreshCurrentRecipeCode();
    }
    if (tabId === 'collage' && appState.collageImages.length > 0) {
      renderCollagePreview();
    } else if (tabId !== 'collage' && appState.isCollagePreviewActive && appState.workCanvas) {
      appState.isCollagePreviewActive = false;
      dom.previewCanvas.width = appState.workCanvas.width;
      dom.previewCanvas.height = appState.workCanvas.height;
      dom.overlayCanvas.width = appState.workCanvas.width;
      dom.overlayCanvas.height = appState.workCanvas.height;
      fitCanvasToViewport();
      drawCompositePreview();
      drawOverlay();
    }
    updateViewportCursor();
  }

  function buildPresetsUI() {
    dom.makeupPresetGrid.innerHTML = '';
    for (const preset of MAKEUP_PRESETS) {
      const btn = document.createElement('button');
      btn.className = `preset-card ${appState.activeMakeupPreset === preset.id ? 'active' : ''}`;
      btn.dataset.presetId = preset.id;
      btn.innerHTML = `
        <span class="preset-title">${preset.name}</span>
        <span class="preset-desc">${preset.desc}</span>
      `;
      btn.addEventListener('click', () => applyMakeupPreset(preset));
      dom.makeupPresetGrid.appendChild(btn);
    }

    dom.filterPresetGrid.innerHTML = '';
    for (const fp of FILTER_PRESETS) {
      const btn = document.createElement('button');
      btn.className = `preset-card ${appState.activeFilterPreset === fp.id ? 'active' : ''}`;
      btn.dataset.filterId = fp.id;
      btn.innerHTML = `<span class="preset-title">${fp.name}</span>`;
      btn.addEventListener('click', () => applyFilterPreset(fp));
      dom.filterPresetGrid.appendChild(btn);
    }
  }

  function buildSkinScopeUI() {
    if (!dom.skinScopeChips) return;
    dom.skinScopeChips.innerHTML = '';
    for (const sc of SKIN_SCOPES) {
      const chip = document.createElement('button');
      chip.className = `chip-btn ${appState.params.beauty.scope === sc.id ? 'active' : ''}`;
      chip.textContent = sc.label;
      chip.addEventListener('click', () => {
        appState.params.beauty.scope = sc.id;
        buildSkinScopeUI();
        scheduleRender();
      });
      dom.skinScopeChips.appendChild(chip);
    }
  }

  function buildNailPaletteUI() {
    if (!dom.nailSwatchGrid) return;
    dom.nailSwatchGrid.innerHTML = '';
    const current = appState.params.nail.color.toLowerCase();
    for (const item of COLOR_PALETTES.nail) {
      const btn = document.createElement('button');
      btn.className = `swatch-btn ${item.color.toLowerCase() === current ? 'active' : ''}`;
      btn.style.backgroundColor = item.color;
      btn.title = item.name;
      btn.addEventListener('click', () => {
        appState.params.nail.color = item.color;
        dom.nailCustomColor.value = item.color;
        // 手が検出されていればカラー選択だけで自動的にネイルをONにする
        if (appState.handLandmarks.length > 0 && !appState.params.nail.autoEnabled) {
          appState.params.nail.autoEnabled = true;
          if (dom.toggleNailAuto) dom.toggleNailAuto.checked = true;
        }
        buildNailPaletteUI();
        scheduleRender();
      });
      dom.nailSwatchGrid.appendChild(btn);
    }
  }

  function buildSliderGroup(groupKey) {
    const container = document.querySelector(`[data-controls="${groupKey}"]`);
    if (!container) return;
    container.innerHTML = '';

    for (const spec of SLIDER_SPECS[groupKey]) {
      const val = appState.params[groupKey][spec.key];
      const item = createSliderElement({
        label: spec.label,
        min: spec.min,
        max: spec.max,
        value: val,
        onChange: (v) => {
          appState.params[groupKey][spec.key] = v;
          if (groupKey !== 'reshape') {
            appState.activeMakeupPreset = '';
            updatePresetHighlights();
          }
          scheduleRender();
        },
      });
      item.dataset.group = groupKey;
      item.dataset.key = spec.key;
      container.appendChild(item);
    }
  }

  function createSliderElement({ label, min, max, value, onChange }) {
    const wrap = document.createElement('div');
    wrap.className = 'slider-item';

    const top = document.createElement('div');
    top.className = 'slider-top';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = label;
    const valSpan = document.createElement('span');
    valSpan.className = 'slider-val';
    valSpan.textContent = String(value);

    top.appendChild(nameSpan);
    top.appendChild(valSpan);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.value = value;

    input.addEventListener('input', () => {
      const num = Number(input.value);
      valSpan.textContent = String(num);
      onChange(num);
    });

    input.addEventListener('dblclick', () => {
      input.value = 0;
      valSpan.textContent = '0';
      onChange(0);
    });

    wrap.appendChild(top);
    wrap.appendChild(input);
    return wrap;
  }

  function createSwatchSection(title, paletteKey, currentColor, onSelect) {
    const sec = document.createElement('div');
    const heading = document.createElement('div');
    heading.className = 'swatch-section-title';
    heading.textContent = title;
    sec.appendChild(heading);

    const grid = document.createElement('div');
    grid.className = 'swatch-grid';

    for (const item of COLOR_PALETTES[paletteKey]) {
      const btn = document.createElement('button');
      btn.className = `swatch-btn ${item.color.toLowerCase() === currentColor.toLowerCase() ? 'active' : ''}`;
      btn.style.backgroundColor = item.color;
      btn.title = item.name;
      btn.addEventListener('click', () => {
        grid.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        onSelect(item.color);
      });
      grid.appendChild(btn);
    }

    sec.appendChild(grid);
    return sec;
  }

  /**
   * チークUI生成ヘルパー（メイクタブ・美肌タブの両方で共有し完全同期）
   */
  function populateBlushControls(container) {
    const m = appState.params.makeup;
    container.innerHTML = '';

    container.appendChild(
      createSliderElement({
        label: 'チークの濃さ',
        min: 0,
        max: 100,
        value: m.blushIntensity,
        onChange: (v) => {
          m.blushIntensity = v;
          appState.activeMakeupPreset = '';
          updatePresetHighlights();
          // 反対側のパネルとも同期
          syncBlushPanels(container);
          scheduleRender();
        },
      })
    );

    container.appendChild(
      createSwatchSection('チークカラー', 'blush', m.blushColor, (c) => {
        m.blushColor = c;
        if (m.blushIntensity === 0) m.blushIntensity = 28;
        renderQuickBlushPanel();
        if (appState.activeMakeupSubtab === 'blush') renderMakeupSubpanel();
        scheduleRender();
      })
    );

    const styleWrap = document.createElement('div');
    const stTitle = document.createElement('div');
    stTitle.className = 'swatch-section-title';
    stTitle.textContent = '入れ方スタイル';
    styleWrap.appendChild(stTitle);

    const row = document.createElement('div');
    row.className = 'chip-row';
    for (const st of BLUSH_STYLES) {
      const chip = document.createElement('button');
      chip.className = `chip-btn ${m.blushStyle === st.id ? 'active' : ''}`;
      chip.textContent = st.label;
      chip.addEventListener('click', () => {
        m.blushStyle = st.id;
        if (m.blushIntensity === 0) m.blushIntensity = 28;
        renderQuickBlushPanel();
        if (appState.activeMakeupSubtab === 'blush') renderMakeupSubpanel();
        scheduleRender();
      });
      row.appendChild(chip);
    }
    styleWrap.appendChild(row);
    container.appendChild(styleWrap);
  }

  function syncBlushPanels(sourceContainer) {
    if (sourceContainer !== dom.beautyQuickBlush) {
      renderQuickBlushPanel();
    }
    if (sourceContainer !== dom.makeupSubpanel && appState.activeMakeupSubtab === 'blush') {
      renderMakeupSubpanel();
    }
  }

  function renderQuickBlushPanel() {
    if (!dom.beautyQuickBlush) return;
    populateBlushControls(dom.beautyQuickBlush);
  }

  function renderMakeupSubpanel() {
    const m = appState.params.makeup;
    const sub = appState.activeMakeupSubtab;
    dom.makeupSubpanel.innerHTML = '';

    const addMakeupSlider = (label, key, min = 0, max = 100) => {
      dom.makeupSubpanel.appendChild(
        createSliderElement({
          label,
          min,
          max,
          value: m[key],
          onChange: (v) => {
            m[key] = v;
            appState.activeMakeupPreset = '';
            updatePresetHighlights();
            scheduleRender();
          },
        })
      );
    };

    if (sub === 'lip') {
      addMakeupSlider('リップの濃さ', 'lipIntensity');
      addMakeupSlider('ツヤ・水膜グロス感', 'lipGloss');
      dom.makeupSubpanel.appendChild(
        createSwatchSection('リップカラー', 'lip', m.lipColor, (c) => {
          m.lipColor = c;
          if (m.lipIntensity === 0) m.lipIntensity = 38;
          renderMakeupSubpanel();
          scheduleRender();
        })
      );
    } else if (sub === 'blush') {
      populateBlushControls(dom.makeupSubpanel);
    } else if (sub === 'eyeshadow') {
      addMakeupSlider('アイシャドウの濃さ', 'eyeshadowIntensity');
      addMakeupSlider('涙袋（ぷっくり立体感）', 'aegyoSal');
      dom.makeupSubpanel.appendChild(
        createSwatchSection('シャドウカラー', 'eyeshadow', m.eyeshadowColor, (c) => {
          m.eyeshadowColor = c;
          if (m.eyeshadowIntensity === 0) m.eyeshadowIntensity = 30;
          renderMakeupSubpanel();
          scheduleRender();
        })
      );
    } else if (sub === 'eyeliner') {
      addMakeupSlider('アイラインの濃さ', 'eyelinerIntensity');
      addMakeupSlider('目尻ラインの長さ', 'eyelinerWing');
      dom.makeupSubpanel.appendChild(
        createSwatchSection('ラインカラー', 'eyeliner', m.eyelinerColor, (c) => {
          m.eyelinerColor = c;
          if (m.eyelinerIntensity === 0) m.eyelinerIntensity = 35;
          renderMakeupSubpanel();
          scheduleRender();
        })
      );
    } else if (sub === 'eyebrow') {
      addMakeupSlider('眉の濃さ・補正', 'eyebrowIntensity');
      dom.makeupSubpanel.appendChild(
        createSwatchSection('眉カラー', 'eyebrow', m.eyebrowColor, (c) => {
          m.eyebrowColor = c;
          if (m.eyebrowIntensity === 0) m.eyebrowIntensity = 28;
          renderMakeupSubpanel();
          scheduleRender();
        })
      );
    } else if (sub === 'contacts') {
      addMakeupSlider('カラコンの発色', 'contactsIntensity');
      addMakeupSlider('瞳の輝き（キャッチライト）', 'eyeSparkle');
      dom.makeupSubpanel.appendChild(
        createSwatchSection('カラコンカラー', 'contacts', m.contactsColor, (c) => {
          m.contactsColor = c;
          if (m.contactsIntensity === 0) m.contactsIntensity = 32;
          renderMakeupSubpanel();
          scheduleRender();
        })
      );
    } else if (sub === 'contour') {
      addMakeupSlider('シェーディング（小顔・ノーズ）', 'contourIntensity');
      addMakeupSlider('ハイライト（鼻筋・ツヤ）', 'highlightIntensity');
    }
  }

  function syncAllSlidersFromState() {
    for (const groupKey of ['beauty', 'reshape', 'tone']) {
      const items = document.querySelectorAll(`[data-group="${groupKey}"]`);
      items.forEach((item) => {
        const key = item.dataset.key;
        const val = appState.params[groupKey][key];
        const input = item.querySelector('input[type="range"]');
        const label = item.querySelector('.slider-val');
        if (input) input.value = val;
        if (label) label.textContent = String(val);
      });
    }
    if (dom.toggleLockBg) {
      dom.toggleLockBg.checked = appState.params.reshape.lockBackground !== false;
    }
    buildSkinScopeUI();
    renderQuickBlushPanel();
    renderMakeupSubpanel();
    updatePresetHighlights();
  }

  function updatePresetHighlights() {
    dom.makeupPresetGrid.querySelectorAll('.preset-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.presetId === appState.activeMakeupPreset);
    });
    dom.filterPresetGrid.querySelectorAll('.preset-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.filterId === appState.activeFilterPreset);
    });
  }

  /**
   * ワンタップメイク適用（※顔・素肌の美肌とメイクのみ適用。全体色補正 tone・輪郭 reshape・美肌範囲・ネイル・モザイク・背景ボカシは一切変更しない）
   */
  function applyMakeupPreset(preset) {
    const base = createDefaultParams();
    const preservedTone = { ...appState.params.tone };
    const preservedReshape = { ...appState.params.reshape };
    const preservedScope = appState.params.beauty.scope;
    const preservedNail = { ...appState.params.nail };
    const preservedMosaic = { ...appState.params.mosaic };
    const preservedBgBlur = { ...appState.params.bgBlur };

    if (preset.patch) {
      for (const sec of ['beauty', 'makeup']) {
        if (preset.patch[sec]) {
          Object.assign(base[sec], preset.patch[sec]);
        }
      }
    }

    base.tone = preservedTone;
    base.reshape = preservedReshape;
    base.beauty.scope = preservedScope;
    base.nail = preservedNail;
    base.mosaic = preservedMosaic;
    base.bgBlur = preservedBgBlur;
    base.flash = { ...appState.params.flash };

    appState.params = base;
    appState.activeMakeupPreset = preset.id;
    appState.makeupPresetBase = preset.patch
      ? {
          beauty: { ...(preset.patch.beauty || {}) },
          makeup: { ...(preset.patch.makeup || {}) },
        }
      : null;
    appState.makeupStrength = 100;
    if (dom.makeupStrength) dom.makeupStrength.value = 100;
    if (dom.makeupStrengthVal) dom.makeupStrengthVal.textContent = '100%';
    syncAllSlidersFromState();
    refreshCurrentRecipeCode();
    scheduleRender();
  }

  function applyFilterPreset(fp) {
    Object.assign(appState.params.tone, fp.tone);
    appState.activeFilterPreset = fp.id;
    appState.filterPresetBase = { ...fp.tone };
    appState.filterStrength = 100;
    if (dom.filterStrength) dom.filterStrength.value = 100;
    if (dom.filterStrengthVal) dom.filterStrengthVal.textContent = '100%';
    syncAllSlidersFromState();
    refreshCurrentRecipeCode();
    scheduleRender();
  }

  function applyMakeupStrengthScaling(pct) {
    const ratio = pct / 100;
    const defaults = createDefaultParams();
    if (!appState.makeupPresetBase) {
      // プリセット未選択時は現在の美肌・メイク値を基準にスナップショットを取る
      appState.makeupPresetBase = {
        beauty: { ...appState.params.beauty },
        makeup: { ...appState.params.makeup },
      };
    }
    const base = appState.makeupPresetBase;
    for (const [k, v] of Object.entries(base.beauty || {})) {
      if (typeof v === 'number') {
        appState.params.beauty[k] = Math.round(v * ratio);
      }
    }
    for (const [k, v] of Object.entries(base.makeup || {})) {
      if (typeof v === 'number') {
        const def = defaults.makeup[k] ?? 0;
        // 濃さ・強さ系（デフォルト0のもの）を比率でスケーリング
        if (def === 0 || k === 'lipGloss' || k === 'eyelinerWing') {
          appState.params.makeup[k] = Math.round(v * ratio);
        }
      }
    }
    syncAllSlidersFromState();
    refreshCurrentRecipeCode();
    scheduleRender();
  }

  function applyFilterStrengthScaling(pct) {
    const ratio = pct / 100;
    if (!appState.filterPresetBase) {
      appState.filterPresetBase = { ...appState.params.tone };
    }
    for (const [k, v] of Object.entries(appState.filterPresetBase)) {
      if (typeof v === 'number') {
        appState.params.tone[k] = Math.round(v * ratio);
      }
    }
    syncAllSlidersFromState();
    refreshCurrentRecipeCode();
    scheduleRender();
  }

  // ---------- イベントバインド ----------

  function bindEvents() {
    // 左レール：大カテゴリ切替
    document.querySelectorAll('.rail-btn[data-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const catId = btn.dataset.category;
        if (!MENU_CATEGORIES[catId]) return;
        appState.activeCategory = catId;
        document.querySelectorAll('.rail-btn[data-category]').forEach((b) => {
          b.classList.toggle('active', b.dataset.category === catId);
        });
        renderCategorySubtabs();
        activateTab(appState.activeTabByCategory[catId]);
      });
    });

    // メイク＆フィルター全体強度スライダー
    dom.makeupStrength?.addEventListener('input', () => {
      const pct = Number(dom.makeupStrength.value);
      appState.makeupStrength = pct;
      dom.makeupStrengthVal.textContent = `${pct}%`;
      applyMakeupStrengthScaling(pct);
    });

    dom.filterStrength?.addEventListener('input', () => {
      const pct = Number(dom.filterStrength.value);
      appState.filterStrength = pct;
      dom.filterStrengthVal.textContent = `${pct}%`;
      applyFilterStrengthScaling(pct);
    });

    // メイクサブタブ切替
    dom.makeupSubtabs.querySelectorAll('.subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.makeupSubtabs.querySelectorAll('.subtab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.activeMakeupSubtab = btn.dataset.subtab;
        renderMakeupSubpanel();
      });
    });

    // 輪郭：背景固定トグル
    dom.toggleLockBg?.addEventListener('change', () => {
      appState.params.reshape.lockBackground = dom.toggleLockBg.checked;
      scheduleRender();
    });

    // ファイル選択
    dom.fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) loadImageFile(file);
      e.target.value = '';
    });

    // ドラッグ＆ドロップ（1枚なら通常編集、2枚以上またはコラージュタブ中ならコラージュに追加）
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      dom.dropZone.classList.add('drag-over');
    });
    window.addEventListener('dragleave', (e) => {
      if (e.relatedTarget === null) {
        dom.dropZone.classList.remove('drag-over');
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dom.dropZone.classList.remove('drag-over');
      const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) return;

      const isCollageTabOpen =
        appState.activeCategory === 'edit_cat' && appState.activeTabByCategory.edit_cat === 'collage';
      if (files.length >= 2 || isCollageTabOpen) {
        switchToCategoryAndTab('edit_cat', 'collage');
        addCollageFiles(files);
      } else {
        loadImageFile(files[0]);
      }
    });

    // クリップボード貼り付け (Ctrl+V)
    window.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) loadImageFile(file);
          break;
        }
      }
    });

    // 長押し比較
    const startHold = () => {
      if (!appState.sourceImage) return;
      appState.isComparingHold = true;
      drawCompositePreview();
    };
    const endHold = () => {
      if (!appState.isComparingHold) return;
      appState.isComparingHold = false;
      drawCompositePreview();
    };
    dom.btnCompareHold.addEventListener('mousedown', startHold);
    dom.btnCompareHold.addEventListener('touchstart', startHold, { passive: true });
    window.addEventListener('mouseup', endHold);
    window.addEventListener('touchend', endHold);

    // 分割比較トグル
    dom.btnSplitToggle.addEventListener('click', () => {
      appState.isSplitMode = !appState.isSplitMode;
      dom.btnSplitToggle.classList.toggle('active', appState.isSplitMode);
      dom.splitHandle.classList.toggle('hidden', !appState.isSplitMode);
      updateSplitHandlePosition();
      drawCompositePreview();
    });

    // 分割ハンドルドラッグ
    let draggingSplit = false;
    dom.splitHandle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      draggingSplit = true;
    });
    window.addEventListener('mousemove', (e) => {
      if (!draggingSplit) return;
      const rect = dom.previewCanvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = (e.clientX - rect.left) / rect.width;
      appState.splitRatio = Math.max(0.05, Math.min(0.95, ratio));
      updateSplitHandlePosition();
      drawCompositePreview();
    });
    window.addEventListener('mouseup', () => {
      draggingSplit = false;
    });

    // スマホ版へ切替（現在のレシピを自動引き継ぎ）
    dom.btnSwitchMobile?.addEventListener('click', () => {
      try {
        const code = encodeRecipeCode(appState.params, { sections: getRecipeIncludeSections() });
        sessionStorage.setItem('pb_handoff_recipe', code);
        location.href = `mobile.html#recipe=${encodeURIComponent(code)}`;
      } catch {
        location.href = 'mobile.html';
      }
    });

    // すべてリセット
    dom.btnResetAll.addEventListener('click', () => {
      appState.params = createDefaultParams();
      appState.blemishSpots = [];
      clearNailMask();
      clearMosaicMask();
      populateBgMaskFromPersonMask();
      appState.activeMakeupPreset = 'none';
      appState.activeFilterPreset = 'none';
      appState.activeFlashPreset = 'none';
      updateBlemishUI();
      syncAllSlidersFromState();
      syncNailSlidersUI();
      syncMosaicAndBgBlurUI();
      syncFlashUI();
      scheduleRender();
    });

    // ズーム（ボタン＋マウスホイール対応）
    dom.btnZoomIn.addEventListener('click', () => setZoom(appState.zoom * 1.2));
    dom.btnZoomOut.addEventListener('click', () => setZoom(appState.zoom / 1.2));
    dom.btnZoomFit.addEventListener('click', () => fitCanvasToViewport());
    dom.canvasViewport.addEventListener(
      'wheel',
      (e) => {
        if (!appState.workCanvas) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        setZoom(appState.zoom * factor);
      },
      { passive: false }
    );
    window.addEventListener('resize', () => {
      if (appState.sourceImage) {
        applyZoomTransform();
        updateSplitHandlePosition();
      }
    });

    // ガイド表示トグル
    dom.toggleLandmarks.addEventListener('change', () => {
      appState.showLandmarks = dom.toggleLandmarks.checked;
      drawOverlay();
    });

    // ---------- ネイルUIイベント ----------
    dom.toggleNailAuto?.addEventListener('change', () => {
      appState.params.nail.autoEnabled = dom.toggleNailAuto.checked;
      scheduleRender();
    });

    dom.nailShapeChips?.querySelectorAll('[data-nail-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.nailShapeChips.querySelectorAll('[data-nail-shape]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.params.nail.nailShape = btn.dataset.nailShape;
        scheduleRender();
      });
    });

    dom.nailScale?.addEventListener('input', () => {
      appState.params.nail.nailScale = Number(dom.nailScale.value);
      dom.nailScaleVal.textContent = `${appState.params.nail.nailScale}%`;
      scheduleRender();
    });

    dom.nailOffset?.addEventListener('input', () => {
      appState.params.nail.nailOffset = Number(dom.nailOffset.value);
      dom.nailOffsetVal.textContent = String(appState.params.nail.nailOffset);
      scheduleRender();
    });

    dom.toggleNailMode?.addEventListener('change', () => {
      appState.nailMode = dom.toggleNailMode.checked;
      if (appState.nailMode) disableOtherCanvasModes('nail');
      updateViewportCursor();
      drawOverlay();
    });

    dom.nailToolChips?.querySelectorAll('[data-nail-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.nailToolChips.querySelectorAll('[data-nail-tool]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.nailTool = btn.dataset.nailTool;
      });
    });

    dom.toggleNailSkinGuard?.addEventListener('change', () => {
      appState.params.nail.smartSkinGuard = dom.toggleNailSkinGuard.checked;
      scheduleRender();
    });

    dom.nailBrushSize?.addEventListener('input', () => {
      appState.nailBrushSize = Number(dom.nailBrushSize.value);
      dom.nailBrushSizeVal.textContent = `${appState.nailBrushSize}px`;
    });

    dom.nailCustomColor?.addEventListener('input', () => {
      appState.params.nail.color = dom.nailCustomColor.value;
      if (appState.handLandmarks.length > 0 && !appState.params.nail.autoEnabled) {
        appState.params.nail.autoEnabled = true;
        if (dom.toggleNailAuto) dom.toggleNailAuto.checked = true;
      }
      buildNailPaletteUI();
      scheduleRender();
    });

    dom.nailIntensity?.addEventListener('input', () => {
      appState.params.nail.intensity = Number(dom.nailIntensity.value);
      dom.nailIntensityVal.textContent = String(appState.params.nail.intensity);
      scheduleRender();
    });

    dom.nailSheer?.addEventListener('input', () => {
      appState.params.nail.sheer = Number(dom.nailSheer.value);
      dom.nailSheerVal.textContent = String(appState.params.nail.sheer);
      scheduleRender();
    });

    dom.nailGloss?.addEventListener('input', () => {
      appState.params.nail.gloss = Number(dom.nailGloss.value);
      dom.nailGlossVal.textContent = String(appState.params.nail.gloss);
      scheduleRender();
    });

    dom.btnNailUndo?.addEventListener('click', undoNailStroke);
    dom.btnNailClear?.addEventListener('click', () => {
      clearNailMask();
      scheduleRender();
    });

    // ネイルブラシ描画（マウスドラッグ対応）
    const getCanvasCoords = (e) => {
      const rect = dom.previewCanvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * dom.previewCanvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * dom.previewCanvas.height;
      return { x, y };
    };

    dom.previewCanvas.addEventListener('mousedown', (e) => {
      if (!appState.nailMode || !appState.nailMaskCanvas) return;
      e.preventDefault();
      pushNailHistory();
      appState.isPaintingNail = true;
      const pt = getCanvasCoords(e);
      appState.lastNailPt = pt;
      paintNailStroke(pt, pt);
    });

    window.addEventListener('mousemove', (e) => {
      if (appState.isPaintingNail && appState.nailMode && appState.nailMaskCanvas) {
        const pt = getCanvasCoords(e);
        paintNailStroke(appState.lastNailPt || pt, pt);
        appState.lastNailPt = pt;
      }
    });

    window.addEventListener('mouseup', () => {
      if (appState.isPaintingNail) {
        appState.isPaintingNail = false;
        appState.lastNailPt = null;
        updateNailButtons();
      }
    });

    // ---------- シミ消しUIイベント ----------
    dom.toggleBlemishMode.addEventListener('change', () => {
      appState.blemishMode = dom.toggleBlemishMode.checked;
      if (appState.blemishMode) disableOtherCanvasModes('blemish');
      updateViewportCursor();
      drawOverlay();
    });
    dom.blemishSize.addEventListener('input', () => {
      appState.blemishSize = Number(dom.blemishSize.value);
      dom.blemishSizeVal.textContent = `${appState.blemishSize}px`;
    });
    dom.blemishStrength.addEventListener('input', () => {
      appState.blemishStrength = Number(dom.blemishStrength.value);
      dom.blemishStrengthVal.textContent = `${appState.blemishStrength}%`;
    });
    dom.btnBlemishUndo.addEventListener('click', () => {
      appState.blemishSpots.pop();
      updateBlemishUI();
      scheduleRender();
    });
    dom.btnBlemishClear.addEventListener('click', () => {
      appState.blemishSpots = [];
      updateBlemishUI();
      scheduleRender();
    });

    // キャンバスクリック（シミ修復）
    dom.previewCanvas.addEventListener('click', (e) => {
      if (!appState.blemishMode || !appState.workCanvas) return;
      const rect = dom.previewCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

      const maxSide = Math.max(appState.workCanvas.width, appState.workCanvas.height);
      const radiusRatio = appState.blemishSize / maxSide;

      appState.blemishSpots.push({
        x: nx,
        y: ny,
        radiusRatio,
        strength: appState.blemishStrength / 100,
      });
      updateBlemishUI();
      scheduleRender();
    });

    // ブラシ円プレビュー（シミ消し・ネイル・モザイク・背景範囲共通）
    dom.previewCanvas.addEventListener('mousemove', (e) => {
      if (
        (!appState.blemishMode && !appState.nailMode && !appState.mosaicMode && !appState.bgBlurBrushMode) ||
        !appState.workCanvas
      ) {
        return;
      }
      const pt = getCanvasCoords(e);
      drawOverlay(pt);
    });
    dom.previewCanvas.addEventListener('mouseleave', () => {
      if (appState.blemishMode || appState.nailMode || appState.mosaicMode || appState.bgBlurBrushMode) {
        drawOverlay();
      }
    });

    // ---------- モザイク・油絵・背景ボカシ UI イベント ----------
    dom.toggleMosaicLayer?.addEventListener('change', () => {
      appState.params.mosaic.enabled = dom.toggleMosaicLayer.checked;
      scheduleRender();
    });

    dom.toggleMosaicMode?.addEventListener('change', () => {
      appState.mosaicMode = dom.toggleMosaicMode.checked;
      if (appState.mosaicMode) {
        disableOtherCanvasModes('mosaic');
        if (!appState.params.mosaic.enabled) {
          appState.params.mosaic.enabled = true;
          if (dom.toggleMosaicLayer) dom.toggleMosaicLayer.checked = true;
        }
      }
      updateViewportCursor();
      drawOverlay();
    });

    dom.mosaicStyleChips?.querySelectorAll('[data-mosaic-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.mosaicStyleChips.querySelectorAll('[data-mosaic-style]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.params.mosaic.style = btn.dataset.mosaicStyle;
        scheduleRender();
      });
    });

    dom.mosaicToolChips?.querySelectorAll('[data-mosaic-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.mosaicToolChips.querySelectorAll('[data-mosaic-tool]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.mosaicTool = btn.dataset.mosaicTool;
      });
    });

    dom.mosaicSize?.addEventListener('input', () => {
      appState.params.mosaic.size = Number(dom.mosaicSize.value);
      dom.mosaicSizeVal.textContent = String(appState.params.mosaic.size);
      scheduleRender();
    });

    dom.mosaicBrush?.addEventListener('input', () => {
      appState.mosaicBrushSize = Number(dom.mosaicBrush.value);
      dom.mosaicBrushVal.textContent = `${appState.mosaicBrushSize}px`;
    });

    dom.btnMosaicUndo?.addEventListener('click', undoMosaicStroke);
    dom.btnMosaicClear?.addEventListener('click', () => {
      clearMosaicMask();
      scheduleRender();
    });

    // 背景ボカシUIイベント
    dom.toggleBgBlurEnable?.addEventListener('change', () => {
      appState.params.bgBlur.enabled = dom.toggleBgBlurEnable.checked;
      scheduleRender();
    });

    dom.bgBlurStrength?.addEventListener('input', () => {
      appState.params.bgBlur.strength = Number(dom.bgBlurStrength.value);
      dom.bgBlurStrengthVal.textContent = String(appState.params.bgBlur.strength);
      if (!appState.params.bgBlur.enabled && appState.params.bgBlur.strength > 0) {
        appState.params.bgBlur.enabled = true;
        if (dom.toggleBgBlurEnable) dom.toggleBgBlurEnable.checked = true;
      }
      scheduleRender();
    });

    dom.toggleBgBlurShowMask?.addEventListener('change', () => {
      appState.params.bgBlur.showMask = dom.toggleBgBlurShowMask.checked;
      drawOverlay();
    });

    dom.toggleBgBlurBrush?.addEventListener('change', () => {
      appState.bgBlurBrushMode = dom.toggleBgBlurBrush.checked;
      if (appState.bgBlurBrushMode) {
        disableOtherCanvasModes('bgblur');
        // 調整ブラシON時は範囲が分かりやすいように色付き表示も自動でONに
        appState.params.bgBlur.showMask = true;
        if (dom.toggleBgBlurShowMask) dom.toggleBgBlurShowMask.checked = true;
      }
      updateViewportCursor();
      drawOverlay();
    });

    dom.bgBlurToolChips?.querySelectorAll('[data-bgblur-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.bgBlurToolChips.querySelectorAll('[data-bgblur-tool]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.bgBlurTool = btn.dataset.bgblurTool;
      });
    });

    dom.bgBlurBrush?.addEventListener('input', () => {
      appState.bgBlurBrushSize = Number(dom.bgBlurBrush.value);
      dom.bgBlurBrushVal.textContent = `${appState.bgBlurBrushSize}px`;
    });

    dom.btnBgBlurUndo?.addEventListener('click', undoBgMaskStroke);
    dom.btnBgBlurReset?.addEventListener('click', () => {
      populateBgMaskFromPersonMask();
      scheduleRender();
      drawOverlay();
    });

    // モザイクペン＆背景範囲調整ブラシのドラッグ描画
    dom.previewCanvas.addEventListener('mousedown', (e) => {
      if (appState.mosaicMode && appState.mosaicMaskCanvas) {
        e.preventDefault();
        pushMosaicHistory();
        appState.isPaintingMosaic = true;
        const pt = getCanvasCoords(e);
        appState.lastMosaicPt = pt;
        paintMosaicStroke(pt, pt);
      } else if (appState.bgBlurBrushMode && appState.bgMaskCanvas) {
        e.preventDefault();
        pushBgMaskHistory();
        appState.isPaintingBgMask = true;
        const pt = getCanvasCoords(e);
        appState.lastBgPt = pt;
        paintBgMaskStroke(pt, pt);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (appState.isPaintingMosaic && appState.mosaicMode && appState.mosaicMaskCanvas) {
        const pt = getCanvasCoords(e);
        paintMosaicStroke(appState.lastMosaicPt || pt, pt);
        appState.lastMosaicPt = pt;
      } else if (appState.isPaintingBgMask && appState.bgBlurBrushMode && appState.bgMaskCanvas) {
        const pt = getCanvasCoords(e);
        paintBgMaskStroke(appState.lastBgPt || pt, pt);
        appState.lastBgPt = pt;
      }
    });

    window.addEventListener('mouseup', () => {
      if (appState.isPaintingMosaic) {
        appState.isPaintingMosaic = false;
        appState.lastMosaicPt = null;
        updateMosaicButtons();
      }
      if (appState.isPaintingBgMask) {
        appState.isPaintingBgMask = false;
        appState.lastBgPt = null;
        updateBgBlurButtons();
      }
    });

    // ---------- 切り抜き・回転・拡大縮小・ピクセルサイズ変更イベント ----------
    const updateTransformButtons = () => {
      const dirty = appState.rotateAngle !== 0 || appState.imageScale !== 100 || appState.cropMode;
      if (dom.btnTransformApply) dom.btnTransformApply.disabled = !appState.sourceImage || !dirty;
      if (dom.btnTransformRevert) dom.btnTransformRevert.disabled = !appState.hasAppliedTransform;
      updateCropDimsHint();
    };

    dom.rotateAngle?.addEventListener('input', () => {
      appState.rotateAngle = Number(dom.rotateAngle.value);
      dom.rotateAngleVal.textContent = `${appState.rotateAngle}°`;
      updateTransformButtons();
      drawCompositePreview();
    });

    const setRotateAngle = (deg) => {
      let wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
      if (wrapped === -180 && deg > 0) wrapped = 180;
      appState.rotateAngle = wrapped;
      dom.rotateAngle.value = wrapped;
      dom.rotateAngleVal.textContent = `${wrapped}°`;
      updateTransformButtons();
      drawCompositePreview();
    };

    dom.btnRotateLeft?.addEventListener('click', () => setRotateAngle(appState.rotateAngle - 90));
    dom.btnRotateRight?.addEventListener('click', () => setRotateAngle(appState.rotateAngle + 90));
    dom.btnRotateReset?.addEventListener('click', () => setRotateAngle(0));

    dom.imageScale?.addEventListener('input', () => {
      appState.imageScale = Number(dom.imageScale.value);
      dom.imageScaleVal.textContent = `${appState.imageScale}%`;
      updateTransformButtons();
      drawCompositePreview();
    });

    dom.toggleCropMode?.addEventListener('change', () => {
      appState.cropMode = dom.toggleCropMode.checked;
      if (appState.cropMode) {
        // ブラシモードと排他
        appState.blemishMode = false;
        appState.nailMode = false;
        if (dom.toggleBlemishMode) dom.toggleBlemishMode.checked = false;
        if (dom.toggleNailMode) dom.toggleNailMode.checked = false;
        resetCropRectForRatio(appState.cropRatio);
      }
      updateViewportCursor();
      updateTransformButtons();
      drawOverlay();
    });

    dom.cropRatioChips?.querySelectorAll('[data-ratio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.cropRatioChips.querySelectorAll('[data-ratio]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.cropRatio = btn.dataset.ratio;
        if (!appState.cropMode && dom.toggleCropMode) {
          appState.cropMode = true;
          dom.toggleCropMode.checked = true;
        }
        resetCropRectForRatio(appState.cropRatio);
        updateTransformButtons();
        drawOverlay();
      });
    });

    dom.btnTransformApply?.addEventListener('click', () => {
      applyTransformToSource();
    });

    dom.btnTransformRevert?.addEventListener('click', () => {
      if (appState.originalLoadedImage) {
        setActiveSourceImage(appState.originalLoadedImage, true);
      }
    });

    // トリミング枠のドラッグ（移動＆四隅リサイズ）
    dom.previewCanvas.addEventListener('mousedown', (e) => {
      if (!appState.cropMode || !appState.workCanvas) return;
      const pt = getCanvasCoords(e);
      const w = dom.previewCanvas.width;
      const h = dom.previewCanvas.height;
      const r = appState.cropRect;
      const rx = r.x * w, ry = r.y * h, rw = r.w * w, rh = r.h * h;
      const hitTol = Math.max(16, Math.min(w, h) * 0.035);

      const corners = [
        { mode: 'nw', x: rx, y: ry },
        { mode: 'ne', x: rx + rw, y: ry },
        { mode: 'sw', x: rx, y: ry + rh },
        { mode: 'se', x: rx + rw, y: ry + rh },
      ];
      let hitMode = null;
      for (const c of corners) {
        if (Math.hypot(pt.x - c.x, pt.y - c.y) <= hitTol) {
          hitMode = c.mode;
          break;
        }
      }
      if (!hitMode && pt.x >= rx && pt.x <= rx + rw && pt.y >= ry && pt.y <= ry + rh) {
        hitMode = 'move';
      }
      if (hitMode) {
        e.preventDefault();
        appState.cropDragState = {
          mode: hitMode,
          startX: pt.x / w,
          startY: pt.y / h,
          startRect: { ...r },
        };
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!appState.cropDragState || !appState.workCanvas) return;
      const pt = getCanvasCoords(e);
      const w = dom.previewCanvas.width;
      const h = dom.previewCanvas.height;
      const nx = Math.max(0, Math.min(1, pt.x / w));
      const ny = Math.max(0, Math.min(1, pt.y / h));
      const st = appState.cropDragState;
      const sr = st.startRect;
      const dx = nx - st.startX;
      const dy = ny - st.startY;
      const minSize = 0.08;

      if (st.mode === 'move') {
        appState.cropRect.x = Math.max(0, Math.min(1 - sr.w, sr.x + dx));
        appState.cropRect.y = Math.max(0, Math.min(1 - sr.h, sr.y + dy));
      } else {
        let x1 = sr.x;
        let y1 = sr.y;
        let x2 = sr.x + sr.w;
        let y2 = sr.y + sr.h;

        if (st.mode.includes('w')) x1 = Math.max(0, Math.min(x2 - minSize, sr.x + dx));
        if (st.mode.includes('e')) x2 = Math.min(1, Math.max(x1 + minSize, sr.x + sr.w + dx));
        if (st.mode.includes('n')) y1 = Math.max(0, Math.min(y2 - minSize, sr.y + dy));
        if (st.mode.includes('s')) y2 = Math.min(1, Math.max(y1 + minSize, sr.y + sr.h + dy));

        let nw = x2 - x1;
        let nh = y2 - y1;

        const targetAspect = parseCropRatio(appState.cropRatio);
        if (targetAspect) {
          // ピクセル空間での比率 (nw * w) / (nh * h) = targetAspect
          const normAspect = targetAspect * (h / w);
          nh = nw / normAspect;
          if (st.mode.includes('n')) {
            y1 = y2 - nh;
            if (y1 < 0) {
              y1 = 0;
              nh = y2;
              nw = nh * normAspect;
              if (st.mode.includes('w')) x1 = x2 - nw;
            }
          } else {
            y2 = y1 + nh;
            if (y2 > 1) {
              y2 = 1;
              nh = 1 - y1;
              nw = nh * normAspect;
              if (st.mode.includes('w')) x1 = x2 - nw;
            }
          }
          if (x1 < 0) {
            x1 = 0;
            nw = x2;
            nh = nw / normAspect;
          }
          if (x1 + nw > 1) {
            nw = 1 - x1;
            nh = nw / normAspect;
          }
        }

        appState.cropRect = {
          x: Math.max(0, Math.min(1 - minSize, x1)),
          y: Math.max(0, Math.min(1 - minSize, y1)),
          w: Math.max(minSize, Math.min(1 - x1, nw)),
          h: Math.max(minSize, Math.min(1 - y1, nh)),
        };
      }

      updateCropDimsHint();
      drawOverlay();
    });

    window.addEventListener('mouseup', () => {
      appState.cropDragState = null;
    });

    // ピクセルサイズ変更（切抜タブと書き出しモーダルを完全同期）
    const onResizeInput = (changedDim, rawVal) => {
      const val = Math.max(32, Math.min(8192, Math.round(Number(rawVal) || 0)));
      if (!val || !appState.sourceImage) return;
      const baseDims = getEffectiveOutputBaseDimensions();
      const aspect = baseDims.w / baseDims.h;

      if (changedDim === 'w') {
        appState.exportWidth = val;
        if (appState.exportAspectLock) {
          appState.exportHeight = Math.max(32, Math.round(val / aspect));
        }
      } else {
        appState.exportHeight = val;
        if (appState.exportAspectLock) {
          appState.exportWidth = Math.max(32, Math.round(val * aspect));
        }
      }
      if (dom.exportScale) dom.exportScale.value = 'custom';
      syncResizeInputsUI();
    };

    dom.resizeWidth?.addEventListener('change', () => onResizeInput('w', dom.resizeWidth.value));
    dom.resizeHeight?.addEventListener('change', () => onResizeInput('h', dom.resizeHeight.value));
    dom.exportWidth?.addEventListener('change', () => onResizeInput('w', dom.exportWidth.value));
    dom.exportHeight?.addEventListener('change', () => onResizeInput('h', dom.exportHeight.value));

    const setAspectLock = (locked) => {
      appState.exportAspectLock = locked;
      if (dom.toggleResizeLock) dom.toggleResizeLock.checked = locked;
      if (dom.exportAspectLock) dom.exportAspectLock.checked = locked;
    };
    dom.toggleResizeLock?.addEventListener('change', () => setAspectLock(dom.toggleResizeLock.checked));
    dom.exportAspectLock?.addEventListener('change', () => setAspectLock(dom.exportAspectLock.checked));

    dom.btnResizeOrig?.addEventListener('click', () => {
      resetExportDimensionsToBase();
    });

    dom.btnOpenExportFromTab?.addEventListener('click', () => {
      openExportModal();
    });

    // 書き出しモーダル
    dom.btnExportOpen.addEventListener('click', () => {
      openExportModal();
    });
    dom.btnExportCancel.addEventListener('click', () => {
      dom.exportModal.classList.add('hidden');
    });
    dom.exportFormat.addEventListener('change', () => {
      const isPng = dom.exportFormat.value === 'image/png';
      dom.exportQualityRow.classList.toggle('hidden', isPng);
    });
    dom.exportQuality.addEventListener('input', () => {
      dom.exportQualityVal.textContent = `${dom.exportQuality.value}%`;
    });
    dom.exportScale?.addEventListener('change', () => {
      const val = dom.exportScale.value;
      if (val === 'custom') return;
      const base = getEffectiveOutputBaseDimensions();
      if (val === '1') {
        appState.exportWidth = base.w;
        appState.exportHeight = base.h;
      } else {
        const maxSide = Number(val);
        const ratio = Math.min(1, maxSide / Math.max(base.w, base.h));
        appState.exportWidth = Math.max(32, Math.round(base.w * ratio));
        appState.exportHeight = Math.max(32, Math.round(base.h * ratio));
      }
      syncResizeInputsUI();
    });
    dom.btnExportRun.addEventListener('click', exportCleanImage);

    // ---------- AI判定チェックイベント ----------
    dom.btnAiScanOutput?.addEventListener('click', async () => {
      if (!appState.sourceImage) return;
      dom.aiScanOutResult.textContent = '加工後画像をスキャン中...';
      try {
        const blob = await buildOutputBlob('image/jpeg', 0.95);
        const buf = await blob.arrayBuffer();
        const report = scanBufferForAiMetadata(buf);
        renderScanReport(dom.aiScanOutResult, report, true);
      } catch (err) {
        console.error(err);
        dom.aiScanOutResult.textContent = 'スキャンに失敗しました。';
      }
    });

    dom.btnAiCopyImg?.addEventListener('click', async () => {
      await copyProcessedImageToClipboard();
    });

    dom.btnAiSaveJpg?.addEventListener('click', async () => {
      if (!appState.sourceImage) return;
      const blob = await buildOutputBlob('image/jpeg', 0.95);
      downloadBlob(blob, 'jpg');
      showAiToast('判定用のクリーンJPGを保存しました。各サイトへドロップしてください。');
    });

    // ---------- マイレシピ & パスワード共有イベント ----------
    [dom.rcpIncBeauty, dom.rcpIncMakeup, dom.rcpIncReshape, dom.rcpIncTone, dom.rcpIncNail].forEach((el) => {
      el?.addEventListener('change', refreshCurrentRecipeCode);
    });

    dom.btnRecipeRefresh?.addEventListener('click', () => {
      refreshCurrentRecipeCode();
      showRecipeToast('現在の設定から最新パスワードを更新しました。');
    });

    dom.btnRecipeCopy?.addEventListener('click', async () => {
      const code = refreshCurrentRecipeCode();
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        showRecipeToast(`コピーしました（${code.length}文字）。このままSNSやメッセージで共有できます。`);
      } catch {
        dom.recipeCodeOutput?.select();
        document.execCommand?.('copy');
        showRecipeToast(`パスワードを選択しました（${code.length}文字）。Ctrl+C でコピーしてください。`);
      }
    });

    dom.btnRecipeSave?.addEventListener('click', () => {
      const code = refreshCurrentRecipeCode();
      if (!code) return;
      const name = dom.recipeNameInput?.value.trim() || `マイレシピ ${new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}`;
      saveRecipeToStorage(name, code);
      if (dom.recipeNameInput) dom.recipeNameInput.value = '';
      renderSavedRecipesUI();
      showRecipeToast(`「${name}」をブラウザに保存しました。`);
    });

    dom.btnRecipeImport?.addEventListener('click', () => {
      const raw = dom.recipeCodeInput?.value.trim();
      if (!raw) {
        showRecipeToast('パスワード（PB1-...）を入力してください。');
        return;
      }
      applyRecipeFromCode(raw);
    });

    // ---------- フラッシュライト UI イベント ----------
    const bindFlashSlider = (inputEl, valEl, key) => {
      inputEl?.addEventListener('input', () => {
        const v = Number(inputEl.value);
        appState.params.flash[key] = v;
        if (valEl) valEl.textContent = String(v);
        appState.activeFlashPreset = '';
        updateFlashPresetHighlights();
        scheduleRender();
      });
    };

    bindFlashSlider(dom.flashIntensity, dom.flashIntensityVal, 'intensity');
    bindFlashSlider(dom.flashBgDarken, dom.flashBgDarkenVal, 'bgDarken');
    bindFlashSlider(dom.flashFaceSpec, dom.flashFaceSpecVal, 'faceSpec');
    bindFlashSlider(dom.flashWallShadow, dom.flashWallShadowVal, 'wallShadow');
    bindFlashSlider(dom.flashGrain, dom.flashGrainVal, 'grain');
    bindFlashSlider(dom.flashVignette, dom.flashVignetteVal, 'vignette');

    dom.flashShadowDirChips?.querySelectorAll('[data-shadow-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.params.flash.shadowDir = btn.dataset.shadowDir;
        syncFlashUI();
        scheduleRender();
      });
    });

    dom.flashTempChips?.querySelectorAll('[data-flash-temp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.params.flash.colorTemp = btn.dataset.flashTemp;
        syncFlashUI();
        scheduleRender();
      });
    });

    // ---------- コラージュ UI イベント ----------
    dom.collageFileInput?.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) addCollageFiles(files);
      e.target.value = '';
    });

    dom.btnCollageClear?.addEventListener('click', () => {
      appState.collageImages = [];
      appState.isCollagePreviewActive = false;
      renderCollageUI();
      if (appState.workCanvas) {
        dom.previewCanvas.width = appState.workCanvas.width;
        dom.previewCanvas.height = appState.workCanvas.height;
        dom.overlayCanvas.width = appState.workCanvas.width;
        dom.overlayCanvas.height = appState.workCanvas.height;
        fitCanvasToViewport();
        drawCompositePreview();
      }
    });

    dom.collageFitChips?.querySelectorAll('[data-collage-fit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.collageFitChips.querySelectorAll('[data-collage-fit]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.collageFit = btn.dataset.collageFit;
        renderCollagePreview();
      });
    });

    dom.collageGap?.addEventListener('input', () => {
      appState.collageGap = Number(dom.collageGap.value);
      dom.collageGapVal.textContent = `${appState.collageGap}px`;
      renderCollagePreview();
    });

    dom.collageRadius?.addEventListener('input', () => {
      appState.collageRadius = Number(dom.collageRadius.value);
      dom.collageRadiusVal.textContent = `${appState.collageRadius}px`;
      renderCollagePreview();
    });

    dom.collageBgSwatches?.querySelectorAll('[data-collage-bg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.collageBgSwatches.querySelectorAll('[data-collage-bg]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.collageBgColor = btn.dataset.collageBg;
        if (dom.collageBgCustom) dom.collageBgCustom.value = appState.collageBgColor;
        renderCollagePreview();
      });
    });

    dom.collageBgCustom?.addEventListener('input', () => {
      appState.collageBgColor = dom.collageBgCustom.value;
      dom.collageBgSwatches?.querySelectorAll('[data-collage-bg]').forEach((b) => b.classList.remove('active'));
      renderCollagePreview();
    });

    dom.btnCollageApply?.addEventListener('click', () => {
      const tpl = getActiveCollageTemplate();
      if (!tpl || appState.collageImages.length < 2) return;
      const hiRes = document.createElement('canvas');
      renderCollageToCanvas(hiRes, appState.collageImages, tpl, {
        aspectId: appState.collageAspect,
        maxSide: 2400,
        gap: appState.collageGap,
        radius: appState.collageRadius,
        bgColor: appState.collageBgColor,
        fitMode: appState.collageFit,
      });
      appState.isCollagePreviewActive = false;
      setActiveSourceImage(hiRes, true);
    });

    dom.btnCollageDownload?.addEventListener('click', () => {
      const tpl = getActiveCollageTemplate();
      if (!tpl || appState.collageImages.length < 2) return;
      const hiRes = document.createElement('canvas');
      renderCollageToCanvas(hiRes, appState.collageImages, tpl, {
        aspectId: appState.collageAspect,
        maxSide: 2400,
        gap: appState.collageGap,
        radius: appState.collageRadius,
        bgColor: appState.collageBgColor,
        fitMode: appState.collageFit,
      });
      hiRes.toBlob(
        (blob) => {
          if (!blob) return;
          const a = document.createElement('a');
          const url = URL.createObjectURL(blob);
          const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          a.href = url;
          a.download = `purebeauty_collage_${hiRes.width}x${hiRes.height}_${ts}.jpg`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        },
        'image/jpeg',
        0.95
      );
    });

    // コラージュ個別枠のスライダー操作
    const updateSelectedCollageTransform = (patch) => {
      const item = appState.collageImages[appState.selectedCollageIdx];
      if (!item) return;
      Object.assign(item.transform, patch);
      syncCollageCellEditorUI();
      renderCollagePreview();
    };

    dom.collageCellScale?.addEventListener('input', () => {
      updateSelectedCollageTransform({ scale: Number(dom.collageCellScale.value) });
    });
    dom.collageCellRotate?.addEventListener('input', () => {
      updateSelectedCollageTransform({ rotate: Number(dom.collageCellRotate.value) });
    });
    dom.collageCellOx?.addEventListener('input', () => {
      updateSelectedCollageTransform({ offsetX: Number(dom.collageCellOx.value) });
    });
    dom.collageCellOy?.addEventListener('input', () => {
      updateSelectedCollageTransform({ offsetY: Number(dom.collageCellOy.value) });
    });
    dom.btnCollageCellRotL?.addEventListener('click', () => {
      const item = appState.collageImages[appState.selectedCollageIdx];
      if (!item) return;
      let deg = (((item.transform.rotate - 90 + 180) % 360) + 360) % 360 - 180;
      updateSelectedCollageTransform({ rotate: deg });
    });
    dom.btnCollageCellRotR?.addEventListener('click', () => {
      const item = appState.collageImages[appState.selectedCollageIdx];
      if (!item) return;
      let deg = (((item.transform.rotate + 90 + 180) % 360) + 360) % 360 - 180;
      updateSelectedCollageTransform({ rotate: deg });
    });
    dom.btnCollageCellReset?.addEventListener('click', () => {
      updateSelectedCollageTransform({ scale: 100, rotate: 0, offsetX: 0, offsetY: 0 });
    });

    // コラージュプレビュー上で枠をクリック選択＆ドラッグ移動
    dom.previewCanvas.addEventListener('mousedown', (e) => {
      if (!appState.isCollagePreviewActive || appState.collageImages.length === 0) return;
      const tpl = getActiveCollageTemplate();
      if (!tpl) return;
      const pt = getCanvasCoords(e);
      const w = dom.previewCanvas.width;
      const h = dom.previewCanvas.height;
      const nx = pt.x / w;
      const ny = pt.y / h;

      let hitIdx = -1;
      for (let i = 0; i < tpl.cells.length; i++) {
        const c = tpl.cells[i];
        if (nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h) {
          hitIdx = i;
          break;
        }
      }
      if (hitIdx >= 0 && hitIdx < appState.collageImages.length) {
        e.preventDefault();
        appState.selectedCollageIdx = hitIdx;
        const item = appState.collageImages[hitIdx];
        const cell = tpl.cells[hitIdx];
        appState.collageDragState = {
          idx: hitIdx,
          startX: pt.x,
          startY: pt.y,
          startOx: item.transform.offsetX,
          startOy: item.transform.offsetY,
          cellW: Math.max(10, cell.w * w),
          cellH: Math.max(10, cell.h * h),
        };
        renderCollageUI();
        renderCollagePreview();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!appState.collageDragState || !appState.isCollagePreviewActive) return;
      const st = appState.collageDragState;
      const item = appState.collageImages[st.idx];
      if (!item) return;
      const pt = getCanvasCoords(e);
      const dxPct = ((pt.x - st.startX) / st.cellW) * 100;
      const dyPct = ((pt.y - st.startY) / st.cellH) * 100;
      item.transform.offsetX = Math.max(-100, Math.min(100, Math.round(st.startOx + dxPct)));
      item.transform.offsetY = Math.max(-100, Math.min(100, Math.round(st.startOy + dyPct)));
      syncCollageCellEditorUI();
      renderCollagePreview();
    });

    window.addEventListener('mouseup', () => {
      appState.collageDragState = null;
    });
  }

  function switchToCategoryAndTab(catId, tabId) {
    if (!MENU_CATEGORIES[catId]) return;
    appState.activeCategory = catId;
    appState.activeTabByCategory[catId] = tabId;
    document.querySelectorAll('.rail-btn[data-category]').forEach((b) => {
      b.classList.toggle('active', b.dataset.category === catId);
    });
    renderCategorySubtabs();
    activateTab(tabId);
  }

  function buildCollageStaticUI() {
    if (!dom.collageAspectChips || !COLLAGE_ASPECTS) return;
    dom.collageAspectChips.innerHTML = '';
    for (const asp of COLLAGE_ASPECTS) {
      const btn = document.createElement('button');
      btn.className = `chip-btn ${appState.collageAspect === asp.id ? 'active' : ''}`;
      btn.textContent = asp.label;
      btn.addEventListener('click', () => {
        appState.collageAspect = asp.id;
        buildCollageStaticUI();
        renderCollagePreview();
      });
      dom.collageAspectChips.appendChild(btn);
    }
    renderCollageUI();
  }

  function getActiveCollageCountKey() {
    const n = appState.collageImages.length;
    return Math.max(2, Math.min(9, n));
  }

  function getActiveCollageTemplate() {
    const list = COLLAGE_TEMPLATES?.[getActiveCollageCountKey()] || [];
    return list.find((t) => t.id === appState.collageTemplateId) || list[0] || null;
  }

  function addCollageFiles(files) {
    const remain = 9 - appState.collageImages.length;
    if (remain <= 0) {
      alert('コラージュは最大 9 枚まで読み込めます。不要な画像を削除してから追加してください。');
      return;
    }
    const targetFiles = files.slice(0, remain);
    let loaded = 0;

    targetFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          appState.collageImages.push({
            id: `ci_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            img,
            src: reader.result,
            name: file.name,
            transform: { scale: 100, rotate: 0, offsetX: 0, offsetY: 0 },
          });
          loaded++;
          if (loaded === targetFiles.length) {
            // 枚数に合ったデフォルトテンプレートへ自動切替
            const list = COLLAGE_TEMPLATES?.[getActiveCollageCountKey()] || [];
            if (!list.some((t) => t.id === appState.collageTemplateId)) {
              appState.collageTemplateId = list[0]?.id || '';
            }
            renderCollageUI();
            renderCollagePreview();
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderCollageUI() {
    const count = appState.collageImages.length;
    if (dom.collageCountText) {
      dom.collageCountText.textContent = `読み込み済み: ${count} / 9 枚（2〜9枚でレイアウト可能）`;
    }
    if (dom.btnCollageClear) dom.btnCollageClear.disabled = count === 0;
    if (dom.btnCollageApply) dom.btnCollageApply.disabled = count < 2;
    if (dom.btnCollageDownload) dom.btnCollageDownload.disabled = count < 2;

    // 選択インデックスを安全範囲に補正
    if (count === 0) {
      appState.selectedCollageIdx = 0;
    } else if (appState.selectedCollageIdx >= count) {
      appState.selectedCollageIdx = count - 1;
    }

    // サムネイル＆並替・削除リスト
    if (dom.collageThumbList) {
      dom.collageThumbList.innerHTML = '';
      appState.collageImages.forEach((item, idx) => {
        const el = document.createElement('div');
        el.className = `collage-thumb-item ${idx === appState.selectedCollageIdx ? 'active' : ''}`;
        el.innerHTML = `
          <img src="${item.src}" alt="" />
          <span class="collage-thumb-num">${idx + 1}</span>
          <div class="collage-thumb-ctrl">
            <button class="collage-mini-btn" data-act="left" title="前へ">◀</button>
            <button class="collage-mini-btn" data-act="del" title="削除">×</button>
            <button class="collage-mini-btn" data-act="right" title="次へ">▶</button>
          </div>
        `;
        el.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          appState.selectedCollageIdx = idx;
          renderCollageUI();
          renderCollagePreview();
        });
        el.querySelector('[data-act="left"]').addEventListener('click', () => {
          if (idx <= 0) return;
          const arr = appState.collageImages;
          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
          appState.selectedCollageIdx = idx - 1;
          renderCollageUI();
          renderCollagePreview();
        });
        el.querySelector('[data-act="right"]').addEventListener('click', () => {
          if (idx >= appState.collageImages.length - 1) return;
          const arr = appState.collageImages;
          [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
          appState.selectedCollageIdx = idx + 1;
          renderCollageUI();
          renderCollagePreview();
        });
        el.querySelector('[data-act="del"]').addEventListener('click', () => {
          appState.collageImages.splice(idx, 1);
          const list = COLLAGE_TEMPLATES?.[getActiveCollageCountKey()] || [];
          if (!list.some((t) => t.id === appState.collageTemplateId)) {
            appState.collageTemplateId = list[0]?.id || '';
          }
          renderCollageUI();
          renderCollagePreview();
        });
        dom.collageThumbList.appendChild(el);
      });
    }

    syncCollageCellEditorUI();

    // 現在の枚数に応じた3テンプレートを表示
    if (dom.collageTplGrid && COLLAGE_TEMPLATES) {
      const key = getActiveCollageCountKey();
      const list = COLLAGE_TEMPLATES[key] || [];
      if (!list.some((t) => t.id === appState.collageTemplateId)) {
        appState.collageTemplateId = list[0]?.id || '';
      }
      dom.collageTplGrid.innerHTML = '';
      for (const tpl of list) {
        const btn = document.createElement('button');
        btn.className = `collage-tpl-btn ${tpl.id === appState.collageTemplateId ? 'active' : ''}`;
        btn.innerHTML = `${buildTemplateSvg(tpl)}<span>${tpl.name}</span>`;
        btn.addEventListener('click', () => {
          appState.collageTemplateId = tpl.id;
          renderCollageUI();
          renderCollagePreview();
        });
        dom.collageTplGrid.appendChild(btn);
      }
    }
  }

  function syncCollageCellEditorUI() {
    if (!dom.collageCellEditor) return;
    const item = appState.collageImages[appState.selectedCollageIdx];
    if (!item) {
      dom.collageCellEditor.classList.add('hidden');
      return;
    }
    dom.collageCellEditor.classList.remove('hidden');
    if (dom.collageCellTitle) {
      dom.collageCellTitle.textContent = `選択中の画像（#${appState.selectedCollageIdx + 1}）を個別調整`;
    }
    const tr = item.transform;
    if (dom.collageCellScale) dom.collageCellScale.value = tr.scale;
    if (dom.collageCellScaleVal) dom.collageCellScaleVal.textContent = `${tr.scale}%`;
    if (dom.collageCellRotate) dom.collageCellRotate.value = tr.rotate;
    if (dom.collageCellRotateVal) dom.collageCellRotateVal.textContent = `${tr.rotate}°`;
    if (dom.collageCellOx) dom.collageCellOx.value = tr.offsetX;
    if (dom.collageCellOxVal) dom.collageCellOxVal.textContent = String(tr.offsetX);
    if (dom.collageCellOy) dom.collageCellOy.value = tr.offsetY;
    if (dom.collageCellOyVal) dom.collageCellOyVal.textContent = String(tr.offsetY);
  }

  function renderCollagePreview() {
    if (appState.collageImages.length === 0) return;
    const tpl = getActiveCollageTemplate();
    if (!tpl) return;

    appState.isCollagePreviewActive = true;
    dom.emptyState.classList.add('hidden');
    dom.canvasWrapper.classList.remove('hidden');

    renderCollageToCanvas(dom.previewCanvas, appState.collageImages, tpl, {
      aspectId: appState.collageAspect,
      maxSide: 1080,
      gap: appState.collageGap,
      radius: appState.collageRadius,
      bgColor: appState.collageBgColor,
      fitMode: appState.collageFit,
    });

    const w = dom.previewCanvas.width;
    const h = dom.previewCanvas.height;
    dom.overlayCanvas.width = w;
    dom.overlayCanvas.height = h;
    const oCtx = dom.overlayCanvas.getContext('2d');
    oCtx.clearRect(0, 0, w, h);

    // 選択中の枠をピンク枠線でハイライト表示
    const selCell = tpl.cells[appState.selectedCollageIdx];
    if (selCell) {
      const gapPx = Math.round(appState.collageGap * (1080 / 1000));
      const innerW = w - gapPx;
      const innerH = h - gapPx;
      const rx = Math.round(selCell.x * innerW + gapPx);
      const ry = Math.round(selCell.y * innerH + gapPx);
      const rw = Math.max(4, Math.round(selCell.w * innerW - gapPx));
      const rh = Math.max(4, Math.round(selCell.h * innerH - gapPx));

      oCtx.save();
      oCtx.strokeStyle = '#f472b6';
      oCtx.lineWidth = 4;
      oCtx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
      oCtx.restore();
    }

    dom.imageDims.textContent = `コラージュ（${appState.collageImages.length}枚 / #${appState.selectedCollageIdx + 1}選択中 / ${appState.collageAspect}）`;

    // 画面に収まるようにフィット
    const vpRect = dom.canvasViewport.getBoundingClientRect();
    const availW = Math.max(100, vpRect.width - 32);
    const availH = Math.max(100, vpRect.height - 32);
    const fit = Math.min(availW / w, availH / h, 1);
    setZoom(fit);
  }

  function buildFlashPresetsUI() {
    if (!dom.flashPresetGrid || !FLASH_PRESETS) return;
    dom.flashPresetGrid.innerHTML = '';
    for (const fp of FLASH_PRESETS) {
      const btn = document.createElement('button');
      btn.className = `preset-card ${appState.activeFlashPreset === fp.id ? 'active' : ''}`;
      btn.dataset.flashPresetId = fp.id;
      btn.innerHTML = `
        <span class="preset-title">${fp.name}</span>
        <span class="preset-desc">${fp.desc}</span>
      `;
      btn.addEventListener('click', () => {
        Object.assign(appState.params.flash, fp.flash);
        appState.activeFlashPreset = fp.id;
        syncFlashUI();
        scheduleRender();
      });
      dom.flashPresetGrid.appendChild(btn);
    }
  }

  function updateFlashPresetHighlights() {
    dom.flashPresetGrid?.querySelectorAll('.preset-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.flashPresetId === appState.activeFlashPreset);
    });
  }

  function syncFlashUI() {
    const f = appState.params.flash;
    if (dom.flashIntensity) {
      dom.flashIntensity.value = f.intensity;
      dom.flashIntensityVal.textContent = String(f.intensity);
    }
    if (dom.flashBgDarken) {
      dom.flashBgDarken.value = f.bgDarken;
      dom.flashBgDarkenVal.textContent = String(f.bgDarken);
    }
    if (dom.flashFaceSpec) {
      dom.flashFaceSpec.value = f.faceSpec;
      dom.flashFaceSpecVal.textContent = String(f.faceSpec);
    }
    if (dom.flashWallShadow) {
      dom.flashWallShadow.value = f.wallShadow;
      dom.flashWallShadowVal.textContent = String(f.wallShadow);
    }
    if (dom.flashGrain) {
      dom.flashGrain.value = f.grain;
      dom.flashGrainVal.textContent = String(f.grain);
    }
    if (dom.flashVignette) {
      dom.flashVignette.value = f.vignette;
      dom.flashVignetteVal.textContent = String(f.vignette);
    }
    dom.flashShadowDirChips?.querySelectorAll('[data-shadow-dir]').forEach((b) => {
      b.classList.toggle('active', b.dataset.shadowDir === f.shadowDir);
    });
    dom.flashTempChips?.querySelectorAll('[data-flash-temp]').forEach((b) => {
      b.classList.toggle('active', b.dataset.flashTemp === f.colorTemp);
    });
    updateFlashPresetHighlights();
  }

  function getRecipeIncludeSections() {
    return {
      beauty: dom.rcpIncBeauty ? dom.rcpIncBeauty.checked : true,
      makeup: dom.rcpIncMakeup ? dom.rcpIncMakeup.checked : true,
      reshape: dom.rcpIncReshape ? dom.rcpIncReshape.checked : true,
      tone: dom.rcpIncTone ? dom.rcpIncTone.checked : true,
      flash: dom.rcpIncTone ? dom.rcpIncTone.checked : true,
      nail: dom.rcpIncNail ? dom.rcpIncNail.checked : false,
    };
  }

  function refreshCurrentRecipeCode() {
    if (!encodeRecipeCode || !dom.recipeCodeOutput) return '';
    const code = encodeRecipeCode(appState.params, { sections: getRecipeIncludeSections() });
    dom.recipeCodeOutput.value = code;
    if (dom.recipeCodeLen) dom.recipeCodeLen.textContent = `${code.length}文字`;
    return code;
  }

  function showRecipeToast(msg) {
    if (dom.recipeToast) dom.recipeToast.textContent = msg;
  }

  function applyRecipeFromCode(code, label = '') {
    try {
      const { params, appliedCount } = decodeRecipeCode(code);
      // 背景固定・モザイク・背景ボカシの現在状態は保持
      params.reshape.lockBackground = appState.params.reshape.lockBackground;
      params.mosaic = { ...appState.params.mosaic };
      params.bgBlur = { ...appState.params.bgBlur };

      appState.params = params;
      appState.activeMakeupPreset = '';
      appState.activeFilterPreset = '';
      appState.makeupPresetBase = null;
      appState.filterPresetBase = null;
      syncAllSlidersFromState();
      syncNailSlidersUI();
      syncFlashUI();
      refreshCurrentRecipeCode();
      scheduleRender();
      showRecipeToast(
        label
          ? `「${label}」を適用しました（${appliedCount}項目）。`
          : `レシピパスワードを適用しました（${appliedCount}項目を復元）。`
      );
    } catch (err) {
      showRecipeToast(`読み込みエラー: ${err.message}`);
    }
  }

  function renderSavedRecipesUI() {
    if (!dom.savedRecipeList || !loadSavedRecipes) return;
    const list = loadSavedRecipes();
    dom.savedRecipeList.innerHTML = '';
    if (list.length === 0) {
      dom.savedRecipeList.innerHTML = '<p class="hint-text">保存されたレシピはまだありません。</p>';
      return;
    }

    for (const item of list) {
      const card = document.createElement('div');
      card.className = 'site-card';
      card.innerHTML = `
        <div class="site-info">
          <div class="site-name">${escapeHtml(item.name)}</div>
          <div class="recipe-code-mini" title="${escapeHtml(item.code)}">${escapeHtml(item.code)}</div>
        </div>
        <div class="recipe-card-actions">
          <button class="btn btn-primary site-open-btn" data-act="apply">適用</button>
          <button class="btn btn-secondary site-open-btn" data-act="copy" title="パスワードをコピー">コピー</button>
          <button class="btn btn-ghost site-open-btn" data-act="del" title="削除">×</button>
        </div>
      `;
      card.querySelector('[data-act="apply"]').addEventListener('click', () => {
        applyRecipeFromCode(item.code, item.name);
      });
      card.querySelector('[data-act="copy"]').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(item.code);
          showRecipeToast(`「${item.name}」のパスワード（${item.code.length}文字）をコピーしました。`);
        } catch {
          if (dom.recipeCodeOutput) {
            dom.recipeCodeOutput.value = item.code;
            dom.recipeCodeOutput.select();
          }
          showRecipeToast('パスワードを選択しました。Ctrl+C でコピーしてください。');
        }
      });
      card.querySelector('[data-act="del"]').addEventListener('click', () => {
        deleteRecipeFromStorage(item.id);
        renderSavedRecipesUI();
      });
      dom.savedRecipeList.appendChild(card);
    }
  }

  function buildAiSitesUI() {
    if (!dom.aiSiteList || !EXTERNAL_AI_SITES) return;
    dom.aiSiteList.innerHTML = '';
    for (const site of EXTERNAL_AI_SITES) {
      const card = document.createElement('div');
      card.className = 'site-card';
      card.innerHTML = `
        <div class="site-info">
          <div class="site-name">${site.name}</div>
          <div class="site-desc">${site.desc}</div>
        </div>
        <button class="btn btn-secondary site-open-btn">コピーして開く</button>
      `;
      const btn = card.querySelector('.site-open-btn');
      btn.addEventListener('click', async () => {
        if (appState.sourceImage) {
          await copyProcessedImageToClipboard(site.name);
        }
        window.open(site.url, '_blank', 'noopener,noreferrer');
      });
      dom.aiSiteList.appendChild(card);
    }
  }

  function showAiToast(msg) {
    if (dom.aiActionToast) dom.aiActionToast.textContent = msg;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderScanReport(targetEl, report, isOutput = false) {
    if (!targetEl || !report) return;
    let badgeClass = 'clean';
    let badgeText = isOutput
      ? '✅ クリーン（AIメタデータ・EXIF なし）'
      : '✅ AIメタデータ未検出';

    if (report.hasHighRisk) {
      badgeClass = 'danger';
      badgeText = '⚠️ AI生成・編集メタデータを検出';
    } else if (report.hasAny || report.hasExif || (report.details && report.details.length > 0)) {
      badgeClass = 'warn';
      badgeText = report.hasAny ? 'ℹ️ 編集アプリ情報あり' : 'ℹ️ 通常メタデータあり（AIタグなし）';
    }

    const detailCount = report.details ? report.details.length : 0;
    let html = `<span class="scan-badge ${badgeClass}">${badgeText}</span>`;
    html += `<div class="scan-meta-summary">${escapeHtml(report.format || '')} / ${escapeHtml(report.sizeLabel)} / EXIF・XMP: ${report.hasExif ? 'あり' : 'なし'} / 検出項目: ${detailCount}件</div>`;

    if (report.findings && report.findings.length > 0) {
      html += '<div class="scan-section-label">検出されたAI・編集関連シグネチャ</div>';
      html += '<ul class="scan-list">';
      for (const f of report.findings) {
        const snippetText =
          f.snippets && f.snippets.length > 0
            ? `<div class="scan-snippet">検出文字列: <code>${escapeHtml(f.snippets[0])}</code></div>`
            : '';
        html += `<li><strong>${escapeHtml(f.label)}</strong> (${escapeHtml(f.matched.slice(0, 3).join(', '))})${snippetText}</li>`;
      }
      html += '</ul>';
    }

    if (detailCount > 0) {
      html += `<details class="scan-details" open><summary>具体的なメタデータ詳細（${detailCount}件）</summary><div class="scan-kv-list">`;
      for (const item of report.details) {
        html += `<div class="scan-kv-row"><span class="scan-kv-key">${escapeHtml(item.key)}</span><span class="scan-kv-val">${escapeHtml(item.value)}</span></div>`;
      }
      html += '</div></details>';
    } else {
      html += `<div class="hint-text" style="margin-top:4px;">${
        isOutput
          ? '検出メタデータ: 0件（EXIF / XMP / C2PA / PNGテキストすべて空のクリーン画像です）。'
          : '具体的な EXIF / XMP / PNG テキストメタデータは検出されませんでした。'
      }</div>`;
    }

    targetEl.innerHTML = html;
  }

  async function copyProcessedImageToClipboard(siteName = '') {
    if (!appState.sourceImage) return false;
    try {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        showAiToast('この環境ではクリップボード直接コピーが制限されています。「判定用JPG保存」をご利用ください。');
        return false;
      }
      const blob = await buildOutputBlob('image/png', 1.0);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showAiToast(
        siteName
          ? `画像をコピーして ${siteName} を開きました（サイト上で Ctrl+V で貼り付けできます）。`
          : '加工後画像をクリップボードにコピーしました（各サイト上で Ctrl+V で貼り付けできます）。'
      );
      return true;
    } catch (err) {
      console.warn('Clipboard copy failed:', err);
      showAiToast('クリップボードへのコピーに失敗しました。「判定用JPG保存」からファイルをドロップしてください。');
      return false;
    }
  }

  function disableOtherCanvasModes(except) {
    if (except !== 'blemish') {
      appState.blemishMode = false;
      if (dom.toggleBlemishMode) dom.toggleBlemishMode.checked = false;
    }
    if (except !== 'nail') {
      appState.nailMode = false;
      if (dom.toggleNailMode) dom.toggleNailMode.checked = false;
    }
    if (except !== 'mosaic') {
      appState.mosaicMode = false;
      if (dom.toggleMosaicMode) dom.toggleMosaicMode.checked = false;
    }
    if (except !== 'bgblur') {
      appState.bgBlurBrushMode = false;
      if (dom.toggleBgBlurBrush) dom.toggleBgBlurBrush.checked = false;
    }
    if (except !== 'crop') {
      appState.cropMode = false;
      if (dom.toggleCropMode) dom.toggleCropMode.checked = false;
    }
  }

  function updateViewportCursor() {
    const active = appState.blemishMode || appState.nailMode || appState.mosaicMode || appState.bgBlurBrushMode;
    dom.canvasViewport.classList.toggle('blemish-cursor', active);
  }

  // ---------- モザイク・油絵レイヤー操作 ----------

  function initMosaicMask(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    appState.mosaicMaskCanvas = c;
    appState.mosaicHistory = [];
    appState.hasMosaicPaint = false;
    updateMosaicButtons();
  }

  function pushMosaicHistory() {
    if (!appState.mosaicMaskCanvas) return;
    const ctx = appState.mosaicMaskCanvas.getContext('2d');
    const snap = ctx.getImageData(0, 0, appState.mosaicMaskCanvas.width, appState.mosaicMaskCanvas.height);
    appState.mosaicHistory.push(snap);
    if (appState.mosaicHistory.length > 15) appState.mosaicHistory.shift();
  }

  function paintMosaicStroke(fromPt, toPt) {
    if (!appState.mosaicMaskCanvas) return;
    const ctx = appState.mosaicMaskCanvas.getContext('2d');
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = appState.mosaicBrushSize * 2;
    if (appState.mosaicTool === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      appState.hasMosaicPaint = true;
    }
    ctx.beginPath();
    ctx.moveTo(fromPt.x, fromPt.y);
    ctx.lineTo(toPt.x, toPt.y);
    ctx.stroke();
    ctx.restore();
    scheduleRender();
  }

  function undoMosaicStroke() {
    if (!appState.mosaicMaskCanvas || appState.mosaicHistory.length === 0) return;
    const prev = appState.mosaicHistory.pop();
    appState.mosaicMaskCanvas.getContext('2d').putImageData(prev, 0, 0);
    appState.hasMosaicPaint = appState.mosaicHistory.length > 0;
    updateMosaicButtons();
    scheduleRender();
  }

  function clearMosaicMask() {
    if (!appState.mosaicMaskCanvas) return;
    appState.mosaicMaskCanvas
      .getContext('2d')
      .clearRect(0, 0, appState.mosaicMaskCanvas.width, appState.mosaicMaskCanvas.height);
    appState.mosaicHistory = [];
    appState.hasMosaicPaint = false;
    updateMosaicButtons();
  }

  function updateMosaicButtons() {
    if (dom.btnMosaicUndo) dom.btnMosaicUndo.disabled = appState.mosaicHistory.length === 0;
    if (dom.btnMosaicClear) dom.btnMosaicClear.disabled = !appState.hasMosaicPaint && appState.mosaicHistory.length === 0;
  }

  // ---------- 背景ボカシマスク操作（自動抽出＋手動調整） ----------

  function initBgMask(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    appState.bgMaskCanvas = c;
    appState.bgMaskHistory = [];
    updateBgBlurButtons();
  }

  function populateBgMaskFromPersonMask() {
    if (!appState.bgMaskCanvas) return;
    const w = appState.bgMaskCanvas.width;
    const h = appState.bgMaskCanvas.height;
    const ctx = appState.bgMaskCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    if (appState.personMask) {
      const pm = appState.personMask;
      const tmp = document.createElement('canvas');
      tmp.width = pm.width;
      tmp.height = pm.height;
      const tCtx = tmp.getContext('2d');
      const imgData = tCtx.createImageData(pm.width, pm.height);
      const d = imgData.data;

      for (let i = 0; i < pm.data.length; i++) {
        // pm.data[i] は人物確率(0..1) → 背景確率 = 1 - personProb
        const bgProb = 1 - pm.data[i];
        const alpha = bgProb > 0.45 ? Math.min(255, Math.round(((bgProb - 0.35) / 0.45) * 255)) : 0;
        const idx = i * 4;
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
        d[idx + 3] = alpha;
      }
      tCtx.putImageData(imgData, 0, 0);
      ctx.drawImage(tmp, 0, 0, w, h);
    }
    appState.bgMaskHistory = [];
    updateBgBlurButtons();
  }

  function pushBgMaskHistory() {
    if (!appState.bgMaskCanvas) return;
    const ctx = appState.bgMaskCanvas.getContext('2d');
    const snap = ctx.getImageData(0, 0, appState.bgMaskCanvas.width, appState.bgMaskCanvas.height);
    appState.bgMaskHistory.push(snap);
    if (appState.bgMaskHistory.length > 15) appState.bgMaskHistory.shift();
  }

  function paintBgMaskStroke(fromPt, toPt) {
    if (!appState.bgMaskCanvas) return;
    const ctx = appState.bgMaskCanvas.getContext('2d');
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = appState.bgBlurBrushSize * 2;
    if (appState.bgBlurTool === 'remove_bg') {
      // 人物に戻す（背景マスクから消す）
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      // 背景に追加（ぼかす領域を塗る）
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255,255,255,1)';
    }
    ctx.beginPath();
    ctx.moveTo(fromPt.x, fromPt.y);
    ctx.lineTo(toPt.x, toPt.y);
    ctx.stroke();
    ctx.restore();
    scheduleRender();
  }

  function undoBgMaskStroke() {
    if (!appState.bgMaskCanvas || appState.bgMaskHistory.length === 0) return;
    const prev = appState.bgMaskHistory.pop();
    appState.bgMaskCanvas.getContext('2d').putImageData(prev, 0, 0);
    updateBgBlurButtons();
    scheduleRender();
    drawOverlay();
  }

  function updateBgBlurButtons() {
    if (dom.btnBgBlurUndo) dom.btnBgBlurUndo.disabled = appState.bgMaskHistory.length === 0;
    if (dom.btnBgBlurReset) dom.btnBgBlurReset.disabled = !appState.personMask;
  }

  function syncMosaicAndBgBlurUI() {
    if (dom.toggleMosaicLayer) dom.toggleMosaicLayer.checked = appState.params.mosaic.enabled;
    if (dom.mosaicSize) {
      dom.mosaicSize.value = appState.params.mosaic.size;
      dom.mosaicSizeVal.textContent = String(appState.params.mosaic.size);
    }
    dom.mosaicStyleChips?.querySelectorAll('[data-mosaic-style]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mosaicStyle === appState.params.mosaic.style);
    });
    if (dom.toggleBgBlurEnable) dom.toggleBgBlurEnable.checked = appState.params.bgBlur.enabled;
    if (dom.bgBlurStrength) {
      dom.bgBlurStrength.value = appState.params.bgBlur.strength;
      dom.bgBlurStrengthVal.textContent = String(appState.params.bgBlur.strength);
    }
    if (dom.toggleBgBlurShowMask) dom.toggleBgBlurShowMask.checked = appState.params.bgBlur.showMask;
  }

  function updateBlemishUI() {
    const n = appState.blemishSpots.length;
    dom.blemishCount.textContent = `修復ポイント: ${n} 箇所`;
    dom.btnBlemishUndo.disabled = n === 0;
    dom.btnBlemishClear.disabled = n === 0;
  }

  // ---------- ネイルマスク操作 ----------

  function initNailMask(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    appState.nailMaskCanvas = c;

    const ec = document.createElement('canvas');
    ec.width = w;
    ec.height = h;
    appState.nailEraseCanvas = ec;

    appState.nailHistory = [];
    appState.hasNailPaint = false;
    appState.hasNailErase = false;
    updateNailButtons();
  }

  function pushNailHistory() {
    if (!appState.nailMaskCanvas || !appState.nailEraseCanvas) return;
    const w = appState.nailMaskCanvas.width;
    const h = appState.nailMaskCanvas.height;
    appState.nailHistory.push({
      paint: appState.nailMaskCanvas.getContext('2d').getImageData(0, 0, w, h),
      erase: appState.nailEraseCanvas.getContext('2d').getImageData(0, 0, w, h),
    });
    if (appState.nailHistory.length > 15) appState.nailHistory.shift();
  }

  function paintNailStroke(fromPt, toPt) {
    if (!appState.nailMaskCanvas || !appState.nailEraseCanvas) return;
    const pCtx = appState.nailMaskCanvas.getContext('2d');
    const eCtx = appState.nailEraseCanvas.getContext('2d');

    const strokeOn = (ctx, comp, style) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = appState.nailBrushSize * 2;
      ctx.globalCompositeOperation = comp;
      ctx.strokeStyle = style;
      ctx.beginPath();
      ctx.moveTo(fromPt.x, fromPt.y);
      ctx.lineTo(toPt.x, toPt.y);
      ctx.stroke();
      ctx.restore();
    };

    if (appState.nailTool === 'erase') {
      // 手動塗りから消しつつ、自動検出爪も削れるように消しゴムマスクに塗る
      strokeOn(pCtx, 'destination-out', 'rgba(0,0,0,1)');
      strokeOn(eCtx, 'source-over', 'rgba(255,255,255,1)');
      appState.hasNailErase = true;
    } else {
      strokeOn(eCtx, 'destination-out', 'rgba(0,0,0,1)');
      strokeOn(pCtx, 'source-over', 'rgba(255,255,255,1)');
      appState.hasNailPaint = true;
    }
    scheduleRender();
  }

  function undoNailStroke() {
    if (!appState.nailMaskCanvas || !appState.nailEraseCanvas || appState.nailHistory.length === 0) return;
    const prev = appState.nailHistory.pop();
    appState.nailMaskCanvas.getContext('2d').putImageData(prev.paint, 0, 0);
    appState.nailEraseCanvas.getContext('2d').putImageData(prev.erase, 0, 0);
    appState.hasNailPaint = appState.nailHistory.length > 0;
    appState.hasNailErase = appState.nailHistory.length > 0;
    updateNailButtons();
    scheduleRender();
  }

  function clearNailMask() {
    if (appState.nailMaskCanvas) {
      appState.nailMaskCanvas
        .getContext('2d')
        .clearRect(0, 0, appState.nailMaskCanvas.width, appState.nailMaskCanvas.height);
    }
    if (appState.nailEraseCanvas) {
      appState.nailEraseCanvas
        .getContext('2d')
        .clearRect(0, 0, appState.nailEraseCanvas.width, appState.nailEraseCanvas.height);
    }
    appState.nailHistory = [];
    appState.hasNailPaint = false;
    appState.hasNailErase = false;
    updateNailButtons();
  }

  function updateNailButtons() {
    if (dom.btnNailUndo) dom.btnNailUndo.disabled = appState.nailHistory.length === 0;
    if (dom.btnNailClear) {
      dom.btnNailClear.disabled = !appState.hasNailPaint && !appState.hasNailErase && appState.nailHistory.length === 0;
    }
  }

  function syncNailSlidersUI() {
    const n = appState.params.nail;
    if (dom.toggleNailAuto) dom.toggleNailAuto.checked = Boolean(n.autoEnabled);
    if (dom.nailCustomColor) dom.nailCustomColor.value = n.color;
    if (dom.nailIntensity) {
      dom.nailIntensity.value = n.intensity;
      dom.nailIntensityVal.textContent = String(n.intensity);
    }
    if (dom.nailSheer) {
      dom.nailSheer.value = n.sheer;
      dom.nailSheerVal.textContent = String(n.sheer);
    }
    if (dom.nailGloss) {
      dom.nailGloss.value = n.gloss;
      dom.nailGlossVal.textContent = String(n.gloss);
    }
    if (dom.nailScale) {
      dom.nailScale.value = n.nailScale;
      dom.nailScaleVal.textContent = `${n.nailScale}%`;
    }
    if (dom.nailOffset) {
      dom.nailOffset.value = n.nailOffset;
      dom.nailOffsetVal.textContent = String(n.nailOffset);
    }
    dom.nailShapeChips?.querySelectorAll('[data-nail-shape]').forEach((b) => {
      b.classList.toggle('active', b.dataset.nailShape === n.nailShape);
    });
    if (dom.toggleNailSkinGuard) dom.toggleNailSkinGuard.checked = Boolean(n.smartSkinGuard);
    buildNailPaletteUI();
  }

  // ---------- 画像読み込み＆切り抜き・回転・サイズ変更ヘルパー ----------

  function getSourceDimensions(src) {
    if (!src) return { w: 0, h: 0 };
    return {
      w: src.naturalWidth || src.width || 0,
      h: src.naturalHeight || src.height || 0,
    };
  }

  function parseCropRatio(ratioStr) {
    if (!ratioStr || ratioStr === 'free') return null;
    const [rw, rh] = ratioStr.split(':').map(Number);
    if (!rw || !rh) return null;
    return rw / rh;
  }

  function resetCropRectForRatio(ratioStr) {
    if (!appState.workCanvas) return;
    const w = appState.workCanvas.width;
    const h = appState.workCanvas.height;
    const targetAspect = parseCropRatio(ratioStr);
    if (!targetAspect) {
      appState.cropRect = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
      return;
    }
    const imgAspect = w / h;
    let nw, nh;
    if (imgAspect > targetAspect) {
      nh = 0.86;
      nw = (nh * h * targetAspect) / w;
    } else {
      nw = 0.86;
      nh = (nw * w) / (targetAspect * h);
    }
    nw = Math.min(1, nw);
    nh = Math.min(1, nh);
    appState.cropRect = {
      x: (1 - nw) * 0.5,
      y: (1 - nh) * 0.5,
      w: nw,
      h: nh,
    };
  }

  function getEffectiveOutputBaseDimensions() {
    const dims = getSourceDimensions(appState.sourceImage);
    if (!dims.w || !dims.h) return { w: 0, h: 0 };
    if (appState.cropMode) {
      return {
        w: Math.max(32, Math.round(dims.w * appState.cropRect.w)),
        h: Math.max(32, Math.round(dims.h * appState.cropRect.h)),
      };
    }
    return dims;
  }

  function updateCropDimsHint() {
    if (!dom.cropDimsHint || !appState.sourceImage) return;
    if (appState.cropMode) {
      const d = getEffectiveOutputBaseDimensions();
      dom.cropDimsHint.textContent = `切り抜き後サイズ目安: ${d.w} × ${d.h} px（枠ドラッグで移動・四隅で伸縮）`;
    } else {
      dom.cropDimsHint.textContent = '枠の内側をドラッグで移動、四隅をドラッグでサイズ変更できます。';
    }
  }

  function resetExportDimensionsToBase() {
    const d = getEffectiveOutputBaseDimensions();
    appState.exportWidth = d.w;
    appState.exportHeight = d.h;
    syncResizeInputsUI();
  }

  function syncResizeInputsUI() {
    if (dom.resizeWidth) dom.resizeWidth.value = appState.exportWidth || '';
    if (dom.resizeHeight) dom.resizeHeight.value = appState.exportHeight || '';
    if (dom.exportWidth) dom.exportWidth.value = appState.exportWidth || '';
    if (dom.exportHeight) dom.exportHeight.value = appState.exportHeight || '';
  }

  function openExportModal() {
    if (!appState.sourceImage) return;
    if (!appState.exportWidth || !appState.exportHeight) {
      resetExportDimensionsToBase();
    } else {
      syncResizeInputsUI();
    }
    if (dom.exportScale) dom.exportScale.value = 'custom';
    dom.exportModal.classList.remove('hidden');
  }

  function resetTransformControlsUI() {
    appState.rotateAngle = 0;
    appState.imageScale = 100;
    appState.cropMode = false;
    appState.cropDragState = null;
    if (dom.rotateAngle) dom.rotateAngle.value = 0;
    if (dom.rotateAngleVal) dom.rotateAngleVal.textContent = '0°';
    if (dom.imageScale) dom.imageScale.value = 100;
    if (dom.imageScaleVal) dom.imageScaleVal.textContent = '100%';
    if (dom.toggleCropMode) dom.toggleCropMode.checked = false;
    if (dom.btnTransformApply) dom.btnTransformApply.disabled = true;
    if (dom.btnTransformRevert) dom.btnTransformRevert.disabled = !appState.hasAppliedTransform;
    updateCropDimsHint();
  }

  /**
   * 回転・拡大縮小・トリミングを適用した新しいキャンバスを生成
   */
  function renderTransformedCanvas(srcCanvasOrImg, angleDeg, scalePct, useCrop, cropRect) {
    const { w: sw, h: sh } = getSourceDimensions(srcCanvasOrImg);
    // まず元と同じサイズ上で回転＆拡大縮小を描画
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = sw;
    rotCanvas.height = sh;
    const rCtx = rotCanvas.getContext('2d');
    rCtx.save();
    rCtx.translate(sw * 0.5, sh * 0.5);
    rCtx.rotate((angleDeg * Math.PI) / 180);
    const sc = scalePct / 100;
    rCtx.scale(sc, sc);
    rCtx.drawImage(srcCanvasOrImg, -sw * 0.5, -sh * 0.5, sw, sh);
    rCtx.restore();

    if (!useCrop) return rotCanvas;

    const cx = Math.max(0, Math.round(cropRect.x * sw));
    const cy = Math.max(0, Math.round(cropRect.y * sh));
    const cw = Math.max(32, Math.min(sw - cx, Math.round(cropRect.w * sw)));
    const ch = Math.max(32, Math.min(sh - cy, Math.round(cropRect.h * sh)));

    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d').drawImage(rotCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
    return out;
  }

  function applyTransformToSource() {
    if (!appState.sourceImage) return;
    const transformed = renderTransformedCanvas(
      appState.sourceImage,
      appState.rotateAngle,
      appState.imageScale,
      appState.cropMode,
      appState.cropRect
    );
    appState.hasAppliedTransform = true;
    setActiveSourceImage(transformed, false);
  }

  async function setActiveSourceImage(imgOrCanvas, isOriginal) {
    if (isOriginal) {
      appState.originalLoadedImage = imgOrCanvas;
      appState.hasAppliedTransform = false;
    }
    appState.sourceImage = imgOrCanvas;
    appState.landmarks = null;
    appState.personMask = null;
    appState.handLandmarks = [];
    appState.blemishSpots = [];
    updateBlemishUI();
    resetTransformControlsUI();

    const { w: origW, h: origH } = getSourceDimensions(imgOrCanvas);
    const scale = Math.min(1, PREVIEW_MAX_SIDE / Math.max(origW, origH));
    const pw = Math.max(1, Math.round(origW * scale));
    const ph = Math.max(1, Math.round(origH * scale));

    const work = document.createElement('canvas');
    work.width = pw;
    work.height = ph;
    work.getContext('2d').drawImage(imgOrCanvas, 0, 0, pw, ph);
    appState.workCanvas = work;

    const proc = document.createElement('canvas');
    proc.width = pw;
    proc.height = ph;
    appState.processedCanvas = proc;

    initNailMask(pw, ph);
    initMosaicMask(pw, ph);
    initBgMask(pw, ph);

    dom.previewCanvas.width = pw;
    dom.previewCanvas.height = ph;
    dom.overlayCanvas.width = pw;
    dom.overlayCanvas.height = ph;

    dom.emptyState.classList.add('hidden');
    dom.canvasWrapper.classList.remove('hidden');
    dom.imageDims.textContent = `${origW} × ${origH}px`;

    dom.btnCompareHold.disabled = false;
    dom.btnSplitToggle.disabled = false;
    dom.btnResetAll.disabled = false;
    dom.btnExportOpen.disabled = false;
    if (dom.btnAiScanOutput) dom.btnAiScanOutput.disabled = false;
    if (dom.btnAiCopyImg) dom.btnAiCopyImg.disabled = false;
    if (dom.btnAiSaveJpg) dom.btnAiSaveJpg.disabled = false;

    resetExportDimensionsToBase();
    fitCanvasToViewport();
    requestAnimationFrame(() => fitCanvasToViewport());
    scheduleRender();

    // 顔ランドマーク＋人物セグメンテーション＋手（爪）検出を並列解析
    setFaceStatus('loading', '顔・手・背景を解析中...');
    if (dom.nailDetectStatus) {
      dom.nailDetectStatus.className = 'status-pill status-loading';
      dom.nailDetectStatus.textContent = '手と爪を自動検出中...';
    }
    try {
      const [lm, pMask, hands] = await Promise.all([
        detectFaceLandmarks(work).catch(() => null),
        segmentPersonMask(work).catch(() => null),
        detectHandLandmarks(work).catch(() => []),
      ]);
      appState.landmarks = lm;
      appState.personMask = pMask;
      appState.handLandmarks = hands || [];
      populateBgMaskFromPersonMask();

      if (dom.nailDetectStatus) {
        if (appState.handLandmarks.length > 0) {
          dom.nailDetectStatus.className = 'status-pill status-ok';
          dom.nailDetectStatus.textContent = `✅ 手を検出（${appState.handLandmarks.length}手・${appState.handLandmarks.length * 5}本の爪）— 色を選ぶだけで適用`;
        } else {
          dom.nailDetectStatus.className = 'status-pill status-warn';
          dom.nailDetectStatus.textContent = '手が検出されませんでした（下の微調整ブラシで塗れます）';
        }
      }

      const handLabel = appState.handLandmarks.length > 0 ? `＋手${appState.handLandmarks.length}` : '';
      const segLabel = pMask?.isMulticlass ? '肌・服・背景分離OK' : '背景分離OK';
      if (lm && pMask) {
        setFaceStatus('ok', `顔認識OK（${lm.length}点）＋${segLabel}${handLabel}`);
      } else if (lm) {
        setFaceStatus('ok', `顔認識OK（${lm.length}点）${handLabel}`);
      } else if (appState.handLandmarks.length > 0) {
        setFaceStatus('ok', `手・爪を検出（${appState.handLandmarks.length}手）`);
      } else {
        setFaceStatus('warn', '顔・手が検出できませんでした（美肌・色補正・手動機能は使用可能）');
      }
    } catch (err) {
      console.error(err);
      setFaceStatus('warn', '認識エラー（美肌・色補正・手動機能は使用可能）');
    }

    scheduleRender();
    drawOverlay();
  }

  function loadImageFile(file) {
    // 元画像の AI メタデータをローカルスキャン
    if (file && typeof file.arrayBuffer === 'function' && scanBufferForAiMetadata) {
      file
        .arrayBuffer()
        .then((buf) => {
          const report = scanBufferForAiMetadata(buf);
          renderScanReport(dom.aiScanOrigResult, report, false);
          if (dom.aiScanOutResult) {
            dom.aiScanOutResult.textContent = '「加工後画像を今すぐスキャン検証」を押すと書き出し画像を検証します。';
          }
        })
        .catch(() => {});
    }

    const reader = new FileReader();
    reader.onerror = () => {
      alert('ファイルの読み込みに失敗しました。別の画像ファイルでお試しください。');
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        alert(
          `この画像形式はブラウザで直接読み込めませんでした（ファイル名: ${file.name}）。\nJPG / PNG / WebP 形式の画像を選択してください。（iPhone の HEIC 形式は JPG/PNG に変換してから読み込んでください）`
        );
      };
      img.onload = () => {
        setActiveSourceImage(img, true);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function fitCanvasToViewport() {
    if (!appState.workCanvas) return;
    const vpRect = dom.canvasViewport.getBoundingClientRect();
    const availW = Math.max(100, vpRect.width - 32);
    const availH = Math.max(100, vpRect.height - 32);
    const fit = Math.min(availW / appState.workCanvas.width, availH / appState.workCanvas.height, 1);
    setZoom(fit);
  }

  function setZoom(z) {
    appState.zoom = Math.max(0.15, Math.min(3.0, z));
    dom.zoomLabel.textContent = `${Math.round(appState.zoom * 100)}%`;
    applyZoomTransform();
    updateSplitHandlePosition();
  }

  function applyZoomTransform() {
    const tr = `scale(${appState.zoom})`;
    dom.previewCanvas.style.transform = tr;
    dom.overlayCanvas.style.transform = tr;
  }

  function updateSplitHandlePosition() {
    if (!appState.isSplitMode) return;
    const canvasRect = dom.previewCanvas.getBoundingClientRect();
    const vpRect = dom.canvasViewport.getBoundingClientRect();
    const leftPx = canvasRect.left - vpRect.left + canvasRect.width * appState.splitRatio;
    dom.splitHandle.style.left = `${leftPx}px`;
  }

  // ---------- レンダリングパイプライン ----------

  function scheduleRender() {
    if (!appState.workCanvas || appState.renderQueued) return;
    appState.renderQueued = true;
    requestAnimationFrame(() => {
      appState.renderQueued = false;
      runPipeline(
        appState.workCanvas,
        appState.processedCanvas,
        appState.landmarks,
        appState.personMask,
        appState.handLandmarks,
        appState.params,
        appState.blemishSpots,
        appState.hasNailPaint ? appState.nailMaskCanvas : null,
        appState.hasNailErase ? appState.nailEraseCanvas : null,
        appState.bgMaskCanvas,
        appState.hasMosaicPaint ? appState.mosaicMaskCanvas : null
      );
      drawCompositePreview();
      drawOverlay();
    });
  }

  function runPipeline(
    srcCanvas,
    dstCanvas,
    landmarks,
    personMask,
    handLandmarks,
    params,
    blemishSpots,
    nailMaskCanvas,
    nailEraseCanvas,
    bgMaskCanvas,
    mosaicMaskCanvas
  ) {
    const w = dstCanvas.width;
    const h = dstCanvas.height;
    const ctx = dstCanvas.getContext('2d', { willReadFrequently: true });

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(srcCanvas, 0, 0, w, h);

    // 1. シミ・ニキビ消し
    if (blemishSpots.length > 0) {
      applyBlemishHealing(ctx, w, h, blemishSpots);
    }

    // 2. 輪郭・パーツ補正（背景固定対応）
    if (landmarks) {
      applyReshapeWarp(ctx, w, h, landmarks, params.reshape, personMask);
    }

    // 3. 美肌（高精度肌色抽出＋顔のみ/全身の肌/顔以外の肌選択）
    applySkinBeauty(ctx, w, h, params.beauty, landmarks, personMask);

    // 4. フルメイク＆パーツ美肌（クマ消し・歯のホワイトニング・チーク・涙袋等）
    if (landmarks) {
      applyMakeupEffects(ctx, w, h, landmarks, params.beauty, params.makeup);
    }

    // 5. ネイルカラーチェンジ（自動爪検出＋手動微調整）
    if (nailMaskCanvas || (params.nail?.autoEnabled && handLandmarks && handLandmarks.length > 0)) {
      applyNailColor(ctx, w, h, nailMaskCanvas, params.nail, handLandmarks, personMask, nailEraseCanvas);
    }

    // 6. 背景ボカシ（人物抽出＆手動調整マスク）
    if (bgMaskCanvas && params.bgBlur?.enabled) {
      applyBackgroundBlur(ctx, w, h, bgMaskCanvas, params.bgBlur);
    }

    // 7. ボカシ・モザイク・油絵レイヤー
    if (mosaicMaskCanvas && params.mosaic?.enabled) {
      applyPrivacyLayer(ctx, w, h, mosaicMaskCanvas, params.mosaic);
    }

    // 7.5. ⚡ フラッシュライト加工（非AI光学シミュレーション）
    if (params.flash && params.flash.intensity > 0) {
      applyFlashLight(ctx, w, h, params.flash, landmarks, personMask);
    }

    // 8. 色補正・フィルター・ビネット・シャープネス
    applyToneAdjustments(ctx, w, h, params.tone);
  }

  function drawCompositePreview() {
    if (!appState.workCanvas || !appState.processedCanvas) return;
    const w = dom.previewCanvas.width;
    const h = dom.previewCanvas.height;
    const ctx = dom.previewCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const hasLiveTransform = appState.rotateAngle !== 0 || appState.imageScale !== 100;

    ctx.save();
    if (hasLiveTransform) {
      ctx.fillStyle = '#0d0e12';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate((appState.rotateAngle * Math.PI) / 180);
      const sc = appState.imageScale / 100;
      ctx.scale(sc, sc);
      ctx.translate(-w * 0.5, -h * 0.5);
    }

    if (appState.isComparingHold) {
      ctx.drawImage(appState.workCanvas, 0, 0);
    } else if (appState.isSplitMode) {
      const splitX = Math.round(w * appState.splitRatio);
      ctx.drawImage(appState.workCanvas, 0, 0, splitX, h, 0, 0, splitX, h);
      ctx.drawImage(appState.processedCanvas, splitX, 0, w - splitX, h, splitX, 0, w - splitX, h);
    } else {
      ctx.drawImage(appState.processedCanvas, 0, 0);
    }
    ctx.restore();
  }

  function drawOverlay(cursorPos = null) {
    if (!appState.workCanvas) return;
    const w = dom.overlayCanvas.width;
    const h = dom.overlayCanvas.height;
    const ctx = dom.overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    if (appState.showLandmarks && appState.landmarks) {
      drawLandmarkGuide(ctx, w, h, appState.landmarks);
    }

    // トリミング枠オーバーレイ描画
    if (appState.cropMode) {
      const r = appState.cropRect;
      const rx = r.x * w;
      const ry = r.y * h;
      const rw = r.w * w;
      const rh = r.h * h;

      ctx.save();
      // 外側を暗転
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(rx, ry, rw, rh);
      ctx.fill('evenodd');

      // 3分割ガイドライン
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(rx + (rw * i) / 3, ry);
        ctx.lineTo(rx + (rw * i) / 3, ry + rh);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(rx, ry + (rh * i) / 3);
        ctx.lineTo(rx + rw, ry + (rh * i) / 3);
        ctx.stroke();
      }

      // 外枠
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);

      // 四隅リサイズハンドル
      const hs = Math.max(8, Math.min(w, h) * 0.018);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 2;
      const corners = [
        [rx, ry],
        [rx + rw, ry],
        [rx, ry + rh],
        [rx + rw, ry + rh],
      ];
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, hs * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 背景ボカシ抽出範囲の色付き可視化オーバーレイ
    if (appState.params.bgBlur?.showMask && appState.bgMaskCanvas) {
      const tint = document.createElement('canvas');
      tint.width = w;
      tint.height = h;
      const tCtx = tint.getContext('2d');
      tCtx.drawImage(appState.bgMaskCanvas, 0, 0, w, h);
      tCtx.globalCompositeOperation = 'source-in';
      tCtx.fillStyle = 'rgba(236, 72, 153, 0.42)';
      tCtx.fillRect(0, 0, w, h);
      ctx.drawImage(tint, 0, 0);
    }

    if ((appState.blemishMode || appState.nailMode || appState.mosaicMode || appState.bgBlurBrushMode) && cursorPos) {
      let radius = appState.blemishSize;
      let strokeColor = 'rgba(244, 114, 182, 0.9)';
      if (appState.nailMode) {
        radius = appState.nailBrushSize;
        strokeColor = appState.nailTool === 'erase' ? 'rgba(255, 255, 255, 0.9)' : appState.params.nail.color;
      } else if (appState.mosaicMode) {
        radius = appState.mosaicBrushSize;
        strokeColor = appState.mosaicTool === 'erase' ? 'rgba(255, 255, 255, 0.9)' : 'rgba(56, 189, 248, 0.95)';
      } else if (appState.bgBlurBrushMode) {
        radius = appState.bgBlurBrushSize;
        strokeColor = appState.bgBlurTool === 'remove_bg' ? 'rgba(52, 211, 153, 0.95)' : 'rgba(244, 114, 182, 0.95)';
      }
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cursorPos.x, cursorPos.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- 高画質クリーン書き出し（ピクセルサイズ指定・保存形式選択対応） ----------

  function buildFinalExportCanvas() {
    const { w: baseW, h: baseH } = getSourceDimensions(appState.sourceImage);
    const srcFull = document.createElement('canvas');
    srcFull.width = baseW;
    srcFull.height = baseH;
    srcFull.getContext('2d').drawImage(appState.sourceImage, 0, 0, baseW, baseH);

    const processedFull = document.createElement('canvas');
    processedFull.width = baseW;
    processedFull.height = baseH;

    runPipeline(
      srcFull,
      processedFull,
      appState.landmarks,
      appState.personMask,
      appState.handLandmarks,
      appState.params,
      appState.blemishSpots,
      appState.hasNailPaint ? appState.nailMaskCanvas : null,
      appState.hasNailErase ? appState.nailEraseCanvas : null,
      appState.bgMaskCanvas,
      appState.hasMosaicPaint ? appState.mosaicMaskCanvas : null
    );

    let finalCanvas = processedFull;
    if (appState.rotateAngle !== 0 || appState.imageScale !== 100 || appState.cropMode) {
      finalCanvas = renderTransformedCanvas(
        processedFull,
        appState.rotateAngle,
        appState.imageScale,
        appState.cropMode,
        appState.cropRect
      );
    }

    const outW = Math.max(32, Math.min(8192, Math.round(Number(dom.exportWidth?.value) || finalCanvas.width)));
    const outH = Math.max(32, Math.min(8192, Math.round(Number(dom.exportHeight?.value) || finalCanvas.height)));

    if (outW !== finalCanvas.width || outH !== finalCanvas.height) {
      const resizedCanvas = document.createElement('canvas');
      resizedCanvas.width = outW;
      resizedCanvas.height = outH;
      const rCtx = resizedCanvas.getContext('2d');
      rCtx.imageSmoothingEnabled = true;
      rCtx.imageSmoothingQuality = 'high';
      rCtx.drawImage(finalCanvas, 0, 0, outW, outH);
      return resizedCanvas;
    }
    return finalCanvas;
  }

  function buildOutputBlob(format, quality) {
    return new Promise((resolve, reject) => {
      const canvas = buildFinalExportCanvas();
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Blob creation failed'));
        },
        format,
        quality
      );
    });
  }

  function downloadBlob(blob, ext) {
    const outW = appState.exportWidth || dom.previewCanvas.width;
    const outH = appState.exportHeight || dom.previewCanvas.height;
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `purebeauty_${outW}x${outH}_${ts}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function exportCleanImage() {
    if (!appState.sourceImage) return;
    const format = dom.exportFormat.value;
    const quality = Number(dom.exportQuality.value) / 100;
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    const blob = await buildOutputBlob(format, quality);
    downloadBlob(blob, ext);
    dom.exportModal.classList.add('hidden');
  }

  init();
})(window.PureBeauty);
