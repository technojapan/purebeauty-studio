// アプリケーションの状態・デフォルトパラメータ・プリセット・パレット定義
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
  const COLOR_PALETTES = {
    lip: [
      { id: 'rabbit', name: 'うさぎ舌ピンク', color: '#eb94a8' },
      { id: 'coral', name: 'コーラルピンク', color: '#e86f7c' },
      { id: 'mutemauve', name: 'ミュートモーヴ', color: '#b57482' },
      { id: 'milktea', name: 'ミルクティーベージュ', color: '#c98c7c' },
      { id: 'jewelrose', name: '水膜ジュエルローズ', color: '#c74864' },
      { id: 'peach', name: 'ピーチヌード', color: '#e5887b' },
      { id: 'red', name: 'クラシックレッド', color: '#c42b3b' },
      { id: 'berry', name: 'ベリープラム', color: '#9c365c' },
      { id: 'orange', name: 'テラコッタ', color: '#cc5b43' },
      { id: 'pink', name: 'ベビーピンク', color: '#ec7fa9' },
    ],
    blush: [
      { id: 'strawberry', name: 'いちごミルク', color: '#f5a9bc' },
      { id: 'peach', name: '多幸感ピーチ', color: '#f28c8c' },
      { id: 'coral', name: 'じゅわっとコーラル', color: '#f28c7d' },
      { id: 'mutemauve', name: 'ミュートモーヴ', color: '#c98fa0' },
      { id: 'pink', name: 'ミルキーピンク', color: '#f48fb1' },
      { id: 'apricot', name: 'アプリコット', color: '#f39c6b' },
      { id: 'lavender', name: 'ラベンダーピンク', color: '#d68fd6' },
      { id: 'rose', name: 'ローズ', color: '#d86c82' },
    ],
    eyeshadow: [
      { id: 'milktea', name: 'ミルクティーベージュ', color: '#a68272' },
      { id: 'brown', name: 'ナチュラルブラウン', color: '#8b5e4b' },
      { id: 'pinkbrown', name: 'ピンクブラウン', color: '#a86572' },
      { id: 'mauve', name: 'グレイッシュモーヴ', color: '#8a6b78' },
      { id: 'coral', name: 'コーラルゴールド', color: '#c77a63' },
      { id: 'rose', name: 'ローズモーブ', color: '#9a5b73' },
      { id: 'taupe', name: 'トープグレージュ', color: '#6d615e' },
    ],
    eyeliner: [
      { id: 'black', name: 'ジェットブラック', color: '#1a1718' },
      { id: 'darkbrown', name: 'ダークブラウン', color: '#3b261d' },
      { id: 'choco', name: 'ソフトブラウン', color: '#56392c' },
      { id: 'greige', name: 'グレージュブラウン', color: '#4d4340' },
      { id: 'burgundy', name: 'バーガンディ', color: '#4d1f2a' },
    ],
    eyebrow: [
      { id: 'darkbrown', name: 'ダークブラウン', color: '#3d2c24' },
      { id: 'natbrown', name: 'ナチュラルブラウン', color: '#5c4335' },
      { id: 'ash', name: 'アッシュグレー', color: '#474340' },
      { id: 'black', name: 'ソフトブラック', color: '#242120' },
      { id: 'lightbrown', name: 'ミルクティーブラウン', color: '#7a5c47' },
    ],
    contacts: [
      { id: 'choco', name: 'チョコブラウン', color: '#6b4228' },
      { id: 'hazel', name: '水光ヘーゼル', color: '#9c7844' },
      { id: 'ashgray', name: 'アッシュグレー', color: '#6f7c87' },
      { id: 'olive', name: 'オリーブ', color: '#5f7350' },
      { id: 'blue', name: 'クリアブルー', color: '#4c78a8' },
      { id: 'pinkbrown', name: 'ピンクブラウン', color: '#8f5663' },
    ],
    nail: [
      { id: 'churun_pink', name: 'ちゅるんピンク', color: '#f29cb8' },
      { id: 'rabbit_milk', name: 'うさぎミルキー', color: '#f7c6d4' },
      { id: 'sheer_beige', name: 'シアーベージュ', color: '#d9b5a0' },
      { id: 'french_white', name: 'ミルキーホワイト', color: '#f5f2f0' },
      { id: 'bordeaux', name: '深みボルドー', color: '#7a1c32' },
      { id: 'cherry_red', name: 'チェリーレッド', color: '#c92a42' },
      { id: 'magnet_silver', name: 'マグネットシルバー', color: '#b8c0cc' },
      { id: 'dusty_blue', name: 'くすみブルー', color: '#7e9ec2' },
      { id: 'mint', name: 'パステルミント', color: '#8fd1be' },
      { id: 'lavender', name: 'ライラック', color: '#b79ad9' },
      { id: 'terracotta', name: 'テラコッタ', color: '#c45b41' },
      { id: 'sheer_black', name: 'シアーブラック', color: '#2b2930' },
    ],
  };

  const BLUSH_STYLES = [
    { id: 'natural', label: 'ナチュラル（頬中央）' },
    { id: 'igari', label: '目の下（多幸感）' },
    { id: 'nose_bridge', label: '横長＆鼻またぎ（うさぎ風）' },
    { id: 'blur_wide', label: 'ブラー広め（韓国アイドル）' },
    { id: 'diagonal', label: '斜め（大人クール）' },
  ];

  const SKIN_SCOPES = [
    { id: 'all', label: '全身の肌（顔＋首・腕など）' },
    { id: 'face', label: '顔のみ' },
    { id: 'body', label: '顔以外の肌のみ（首・腕など）' },
  ];

  function createDefaultParams() {
    return {
      // 美肌
      beauty: {
        scope: 'all',       // 'all' | 'face' | 'body'
        smooth: 0,          // 0..100 美肌スムージング
        whiten: 0,          // 0..100 美白・トーンアップ
        skinWarmth: 0,      // -50..50 肌色トーン（寒色・透明感 / 暖色・ヘルシー）
        rosy: 0,            // 0..100 肌の血色感
        underEye: 0,        // 0..100 クマ消し
        nasolabial: 0,      // 0..100 ほうれい線消し
        matte: 0,           // 0..100 テカリ抑え
        teethWhiten: 0,     // 0..100 歯のホワイトニング
      },
      // メイク
      makeup: {
        lipIntensity: 0,       // 0..100
        lipGloss: 25,          // 0..100
        lipColor: '#eb94a8',

        blushIntensity: 0,     // 0..100
        blushColor: '#f5a9bc',
        blushStyle: 'natural',

        eyeshadowIntensity: 0, // 0..100
        eyeshadowColor: '#8b5e4b',
        aegyoSal: 0,           // 0..100 涙袋ぷっくり

        eyelinerIntensity: 0,  // 0..100
        eyelinerColor: '#2a1d18',
        eyelinerWing: 40,      // 0..100 目尻の伸び

        eyebrowIntensity: 0,   // 0..100
        eyebrowColor: '#3d2c24',

        contactsIntensity: 0,  // 0..100
        contactsColor: '#6b4228',
        eyeSparkle: 0,         // 0..100 瞳の輝き（キャッチライト）

        contourIntensity: 0,   // 0..100 シェーディング（フェイスライン・ノーズ）
        highlightIntensity: 0, // 0..100 ハイライト（鼻筋・頬）
      },
      // 輪郭・パーツ補正（※ワンタッププリセットでは一切変更しない）
      reshape: {
        lockBackground: true, // 背景固定（歪み防止）
        slimFace: 0,          // 0..100 小顔
        cheekbone: 0,         // 0..100 頬骨すっきり
        jawHide: 0,           // 0..100 エラ隠し
        vChin: 0,             // 0..100 顎シャープ
        chinLength: 0,        // -50..50 あごの長さ（-短く / +長く）
        hairline: 0,          // -50..50 生え際・おでこ（-狭く / +広く）
        philtrum: 0,          // 0..100 人中短縮（鼻の下）
        eyeSize: 0,           // 0..100 デカ目
        eyeDistance: 0,       // -50..50 目の距離（-寄り / +離れ）
        eyeHeight: 0,         // -50..50 目の高さ（-下げて中顔面短縮 / +上げ）
        eyeTilt: 0,           // -50..50 目の傾き（-タレ目 / +ツリ目）
        noseSlim: 0,          // 0..100 鼻を細く（小鼻縮小）
        noseLength: 0,        // -50..50 鼻の長さ（-短く / +長く）
        lipSize: 0,           // -50..50 唇サイズ
        smileLift: 0,         // 0..100 口角アップ
      },
      // 色補正
      tone: {
        brightness: 0,      // -50..50
        contrast: 0,        // -50..50
        saturation: 0,      // -50..50
        warmth: 0,          // -50..50
        tint: 0,            // -50..50
        fade: 0,            // 0..60
        sharpen: 0,         // 0..100
        vignette: 0,        // 0..100 周辺減光
      },
      // ⚡ フラッシュライト加工（非AI・人物/背景分離＋顔ランドマーク連動）
      flash: {
        intensity: 0,       // 0..100 フラッシュ強さ（人物強光＋背景暗転）
        bgDarken: 55,       // 0..100 背景の落ち込み（距離減衰）
        faceSpec: 50,       // 0..100 顔の中心ツヤ反射（おでこ・鼻筋・頬）
        wallShadow: 45,     // 0..100 壁への落ち影（ドロップシャドウ）
        shadowDir: 'br',    // 'br'(右下) | 'bl'(左下) | 'center'(真後ろ)
        colorTemp: 'cool',  // 'cool'(デジカメ青白) | 'neutral'(白) | 'warm'(写ルンです風)
        grain: 18,          // 0..100 粒状感
        vignette: 28,       // 0..100 周辺減光
      },
      // ネイル
      nail: {
        autoEnabled: false, // 自動爪検出ネイル ON/OFF（カラー選択で自動ON）
        color: '#f29cb8',
        intensity: 80,      // 0..100 発色
        sheer: 32,          // 0..100 透け感（ちゅるん感）
        gloss: 60,          // 0..100 ツヤ・トップコート
        nailScale: 100,     // 60..160 (%) 爪サイズ補正
        nailOffset: 0,      // -40..40 爪位置微調整（根元←→指先）
        nailShape: 'oval',  // 'oval' | 'round' | 'square'
        smartSkinGuard: false,
      },
      // ボカシ・モザイク・油絵レイヤー
      mosaic: {
        enabled: true,      // レイヤーON/OFF
        style: 'mosaic',    // 'mosaic' | 'blur' | 'oil'
        size: 16,           // 4..48 モザイクサイズ / ぼかし強さ / 油絵筆サイズ
      },
      // 背景ボカシ
      bgBlur: {
        enabled: false,     // 背景ボカシON/OFF
        strength: 45,       // 0..100 ボケ具合
        showMask: false,    // 背景範囲の色付きオーバーレイ表示
      },
    };
  }

  // ワンタップメイクプリセット（顔・素肌・メイクのみ適用。服・背景の色補正 tone や輪郭 reshape は変更しない）
  const MAKEUP_PRESETS = [
    {
      id: 'none',
      name: 'メイクなし',
      desc: '美肌・メイクのみリセット（輪郭・全体色味は保持）',
      patch: {},
    },
    {
      id: 'jp_rabbit',
      name: '🇯🇵 日本アイドル・うさぎ舌',
      desc: '粘膜ピンク×横長鼻またぎチーク×ぷっくり涙袋',
      patch: {
        beauty: { smooth: 50, whiten: 26, skinWarmth: -8, underEye: 42, matte: 18, teethWhiten: 22, rosy: 20 },
        makeup: {
          lipIntensity: 48, lipGloss: 62, lipColor: '#eb94a8',
          blushIntensity: 34, blushColor: '#f5a9bc', blushStyle: 'nose_bridge',
          eyeshadowIntensity: 26, eyeshadowColor: '#a86572', aegyoSal: 52,
          eyelinerIntensity: 28, eyelinerColor: '#56392c', eyelinerWing: 32,
          eyebrowIntensity: 20, eyebrowColor: '#5c4335',
          contactsIntensity: 22, contactsColor: '#8f5663', eyeSparkle: 55,
          contourIntensity: 14, highlightIntensity: 28,
        },
      },
    },
    {
      id: 'jp_churun',
      name: '🇯🇵 日本アイドル・多幸感ちゅるん',
      desc: '目の下じゅわっとチーク×桃ツヤリップ×透明感',
      patch: {
        beauty: { smooth: 46, whiten: 22, skinWarmth: 4, underEye: 38, matte: 12, teethWhiten: 20, rosy: 22 },
        makeup: {
          lipIntensity: 42, lipGloss: 70, lipColor: '#e86f7c',
          blushIntensity: 32, blushColor: '#f28c7d', blushStyle: 'igari',
          eyeshadowIntensity: 24, eyeshadowColor: '#c77a63', aegyoSal: 45,
          eyelinerIntensity: 24, eyelinerColor: '#3b261d', eyelinerWing: 25,
          eyebrowIntensity: 20, eyebrowColor: '#7a5c47',
          contactsIntensity: 18, contactsColor: '#6b4228', eyeSparkle: 50,
          contourIntensity: 12, highlightIntensity: 30,
        },
      },
    },
    {
      id: 'jp_live',
      name: '🇯🇵 日本アイドル・王道ライブ映え',
      desc: '写真映え涙袋＆束感ライン×華やかローズ',
      patch: {
        beauty: { smooth: 52, whiten: 28, skinWarmth: -6, underEye: 44, matte: 22, teethWhiten: 26, rosy: 18 },
        makeup: {
          lipIntensity: 54, lipGloss: 58, lipColor: '#c74864',
          blushIntensity: 30, blushColor: '#f48fb1', blushStyle: 'natural',
          eyeshadowIntensity: 34, eyeshadowColor: '#9a5b73', aegyoSal: 60,
          eyelinerIntensity: 42, eyelinerColor: '#1a1718', eyelinerWing: 48,
          eyebrowIntensity: 26, eyebrowColor: '#3d2c24',
          contactsIntensity: 28, contactsColor: '#6b4228', eyeSparkle: 62,
          contourIntensity: 22, highlightIntensity: 36,
        },
      },
    },
    {
      id: 'kr_glass',
      name: '🇰🇷 韓国アイドル・水光ガラス肌',
      desc: '内側発光の白玉ツヤ肌×水膜ティント×ブラーチーク',
      patch: {
        beauty: { smooth: 60, whiten: 34, skinWarmth: -10, underEye: 44, matte: 6, teethWhiten: 26, rosy: 16 },
        makeup: {
          lipIntensity: 46, lipGloss: 78, lipColor: '#c74864',
          blushIntensity: 28, blushColor: '#f5a9bc', blushStyle: 'blur_wide',
          eyeshadowIntensity: 24, eyeshadowColor: '#a68272', aegyoSal: 38,
          eyelinerIntensity: 30, eyelinerColor: '#3b261d', eyelinerWing: 44,
          eyebrowIntensity: 24, eyebrowColor: '#474340',
          contactsIntensity: 26, contactsColor: '#9c7844', eyeSparkle: 48,
          contourIntensity: 20, highlightIntensity: 44,
        },
      },
    },
    {
      id: 'kr_mute',
      name: '🇰🇷 韓国アイドル・ミジグン（ミュート）',
      desc: '流行のくすみモーヴ＆ミルクティーのワントーン',
      patch: {
        beauty: { smooth: 54, whiten: 20, skinWarmth: -4, underEye: 36, matte: 28, teethWhiten: 20, rosy: 10 },
        makeup: {
          lipIntensity: 44, lipGloss: 30, lipColor: '#b57482',
          blushIntensity: 26, blushColor: '#c98fa0', blushStyle: 'blur_wide',
          eyeshadowIntensity: 34, eyeshadowColor: '#8a6b78', aegyoSal: 32,
          eyelinerIntensity: 30, eyelinerColor: '#4d4340', eyelinerWing: 42,
          eyebrowIntensity: 28, eyebrowColor: '#474340',
          contactsIntensity: 24, contactsColor: '#6f7c87', eyeSparkle: 36,
          contourIntensity: 26, highlightIntensity: 26,
        },
      },
    },
    {
      id: 'kr_stage',
      name: '🇰🇷 韓国アイドル・ステージ映え',
      desc: '切れ長ウィング×アッシュカラコン×立体コントゥア',
      patch: {
        beauty: { smooth: 52, whiten: 22, skinWarmth: -8, underEye: 40, matte: 26, teethWhiten: 24, rosy: 10 },
        makeup: {
          lipIntensity: 58, lipGloss: 45, lipColor: '#c42b3b',
          blushIntensity: 22, blushColor: '#d86c82', blushStyle: 'diagonal',
          eyeshadowIntensity: 42, eyeshadowColor: '#6d615e', aegyoSal: 42,
          eyelinerIntensity: 52, eyelinerColor: '#1a1718', eyelinerWing: 70,
          eyebrowIntensity: 36, eyebrowColor: '#242120',
          contactsIntensity: 34, contactsColor: '#6f7c87', eyeSparkle: 44,
          contourIntensity: 38, highlightIntensity: 38,
        },
      },
    },
    {
      id: 'natural',
      name: 'すっぴん風ナチュラル',
      desc: '盛りすぎない素肌感と自然な血色',
      patch: {
        beauty: { smooth: 38, whiten: 16, skinWarmth: 0, underEye: 30, matte: 16, teethWhiten: 18, rosy: 14 },
        makeup: {
          lipIntensity: 24, lipGloss: 35, lipColor: '#e5887b',
          blushIntensity: 18, blushColor: '#f28c8c', blushStyle: 'natural',
          eyeshadowIntensity: 14, eyeshadowColor: '#a68272', aegyoSal: 18,
          eyelinerIntensity: 16, eyelinerColor: '#56392c', eyelinerWing: 18,
          eyebrowIntensity: 16, eyebrowColor: '#5c4335',
          contactsIntensity: 0, eyeSparkle: 28,
          contourIntensity: 10, highlightIntensity: 18,
        },
      },
    },
  ];

  const FLASH_PRESETS = [
    {
      id: 'none',
      name: 'オフ',
      desc: 'フラッシュ加工なし',
      flash: { intensity: 0, bgDarken: 55, faceSpec: 50, wallShadow: 45, shadowDir: 'br', colorTemp: 'cool', grain: 18, vignette: 28 },
    },
    {
      id: 'y2k_digicam',
      name: '📸 Y2K デジカメ',
      desc: '青白い直当て光×濃い壁影×平成コンデジ感',
      flash: { intensity: 72, bgDarken: 68, faceSpec: 65, wallShadow: 62, shadowDir: 'br', colorTemp: 'cool', grain: 26, vignette: 38 },
    },
    {
      id: 'kr_strobe',
      name: '⚡ 韓国アイドル・ストロボ',
      desc: '白玉発光×強めツヤハイライト×くっきり立体感',
      flash: { intensity: 62, bgDarken: 58, faceSpec: 72, wallShadow: 40, shadowDir: 'bl', colorTemp: 'neutral', grain: 10, vignette: 24 },
    },
    {
      id: 'utsurundesu',
      name: '🎞️ 写ルンです風',
      desc: '少し暖かいフラッシュ×強め粒状感×レトロ減光',
      flash: { intensity: 58, bgDarken: 52, faceSpec: 42, wallShadow: 50, shadowDir: 'br', colorTemp: 'warm', grain: 48, vignette: 46 },
    },
  ];

  // カラーフィルタープリセット（全26種）
  const FILTER_PRESETS = [
    { id: 'none', name: 'なし', tone: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, fade: 0, vignette: 0 } },
    // クラシック・定番フィルター
    { id: 'clarendon', name: 'Clarendon', tone: { brightness: 6, contrast: 18, saturation: 14, warmth: -8, tint: 2, fade: 0, vignette: 8 } },
    { id: 'gingham', name: 'Gingham', tone: { brightness: 8, contrast: -10, saturation: -14, warmth: 8, tint: 6, fade: 22, vignette: 10 } },
    { id: 'moon', name: 'Moon', tone: { brightness: 6, contrast: 12, saturation: -50, warmth: 0, tint: 0, fade: 14, vignette: 12 } },
    { id: 'lark', name: 'Lark', tone: { brightness: 12, contrast: 6, saturation: 8, warmth: -6, tint: -8, fade: 4, vignette: 0 } },
    { id: 'reyes', name: 'Reyes', tone: { brightness: 10, contrast: -12, saturation: -16, warmth: 14, tint: 4, fade: 24, vignette: 8 } },
    { id: 'juno', name: 'Juno', tone: { brightness: 4, contrast: 14, saturation: 18, warmth: 10, tint: -4, fade: 0, vignette: 10 } },
    { id: 'slumber', name: 'Slumber', tone: { brightness: -4, contrast: -6, saturation: -20, warmth: 12, tint: 6, fade: 18, vignette: 16 } },
    { id: 'crema', name: 'Crema', tone: { brightness: 4, contrast: -6, saturation: -12, warmth: 10, tint: 4, fade: 12, vignette: 10 } },
    { id: 'ludwig', name: 'Ludwig', tone: { brightness: 4, contrast: 12, saturation: -8, warmth: 8, tint: 4, fade: 4, vignette: 10 } },
    { id: 'aden', name: 'Aden', tone: { brightness: 10, contrast: -10, saturation: -10, warmth: -4, tint: 12, fade: 16, vignette: 6 } },
    { id: 'perpetua', name: 'Perpetua', tone: { brightness: 8, contrast: -4, saturation: 4, warmth: -8, tint: -10, fade: 12, vignette: 8 } },
    { id: 'amaro', name: 'Amaro', tone: { brightness: 10, contrast: 4, saturation: 6, warmth: -6, tint: 4, fade: 14, vignette: 20 } },
    { id: 'mayfair', name: 'Mayfair', tone: { brightness: 6, contrast: 8, saturation: 6, warmth: 10, tint: 10, fade: 6, vignette: 22 } },
    { id: 'rise', name: 'Rise', tone: { brightness: 10, contrast: -4, saturation: 4, warmth: 16, tint: 6, fade: 12, vignette: 16 } },
    { id: 'hudson', name: 'Hudson', tone: { brightness: 4, contrast: 14, saturation: -4, warmth: -18, tint: 4, fade: 6, vignette: 24 } },
    { id: 'valencia', name: 'Valencia', tone: { brightness: 6, contrast: 6, saturation: 8, warmth: 16, tint: 4, fade: 12, vignette: 10 } },
    { id: 'xpro2', name: 'X-Pro II', tone: { brightness: -2, contrast: 24, saturation: 18, warmth: 12, tint: -8, fade: 4, vignette: 36 } },
    { id: 'sierra', name: 'Sierra', tone: { brightness: 4, contrast: -6, saturation: -8, warmth: 8, tint: 4, fade: 16, vignette: 22 } },
    { id: 'willow', name: 'Willow', tone: { brightness: 8, contrast: 4, saturation: -46, warmth: 4, tint: 10, fade: 16, vignette: 18 } },
    { id: 'lofi', name: 'Lo-Fi', tone: { brightness: -2, contrast: 26, saturation: 22, warmth: 4, tint: 0, fade: 0, vignette: 26 } },
    { id: 'inkwell', name: 'Inkwell', tone: { brightness: 2, contrast: 22, saturation: -50, warmth: 0, tint: 0, fade: 2, vignette: 12 } },
    { id: 'nashville', name: 'Nashville', tone: { brightness: 10, contrast: -8, saturation: 8, warmth: 14, tint: 16, fade: 22, vignette: 14 } },
    // トレンド系
    { id: 'clear', name: '透明感', tone: { brightness: 8, contrast: 4, saturation: 4, warmth: -10, tint: 6, fade: 4, vignette: 0 } },
    { id: 'peach', name: '桃ピンク', tone: { brightness: 6, contrast: -2, saturation: 10, warmth: 8, tint: 14, fade: 10, vignette: 0 } },
    { id: 'cream', name: 'ミルク', tone: { brightness: 12, contrast: -8, saturation: -6, warmth: 6, tint: 4, fade: 16, vignette: 0 } },
    { id: 'mute', name: 'ミュート', tone: { brightness: 4, contrast: 0, saturation: -14, warmth: -4, tint: 4, fade: 12, vignette: 0 } },
  ];

  const SLIDER_SPECS = {
    beauty: [
      { key: 'smooth', label: '美肌スムージング（肌のみ）', min: 0, max: 100 },
      { key: 'whiten', label: '肌の美白・トーンアップ', min: 0, max: 100 },
      { key: 'skinWarmth', label: '肌色トーン（透明感 ← → 暖かみ）', min: -50, max: 50 },
      { key: 'rosy', label: '肌の血色感', min: 0, max: 100 },
      { key: 'underEye', label: 'クマ消し（目元明るく）', min: 0, max: 100 },
      { key: 'nasolabial', label: 'ほうれい線消し', min: 0, max: 100 },
      { key: 'matte', label: 'テカリ抑え（マット感）', min: 0, max: 100 },
      { key: 'teethWhiten', label: '歯のホワイトニング', min: 0, max: 100 },
    ],
    reshape: [
      { key: 'slimFace', label: '小顔（フェイスライン）', min: 0, max: 100 },
      { key: 'cheekbone', label: '頬骨すっきり', min: 0, max: 100 },
      { key: 'jawHide', label: 'エラ隠し', min: 0, max: 100 },
      { key: 'vChin', label: '顎シャープ（Vライン）', min: 0, max: 100 },
      { key: 'chinLength', label: 'あごの長さ（短く ← → 長く）', min: -50, max: 50 },
      { key: 'hairline', label: '生え際・おでこ（狭く ← → 広く）', min: -50, max: 50 },
      { key: 'philtrum', label: '人中短縮（鼻の下）', min: 0, max: 100 },
      { key: 'eyeSize', label: 'デカ目（目の大きさ）', min: 0, max: 100 },
      { key: 'eyeDistance', label: '目の距離（寄り ← → 離れ）', min: -50, max: 50 },
      { key: 'eyeHeight', label: '目の高さ（下げて中顔面短縮 ← → 上げ）', min: -50, max: 50 },
      { key: 'eyeTilt', label: '目の傾き（タレ目 ← → ツリ目）', min: -50, max: 50 },
      { key: 'noseSlim', label: '鼻を細く（小鼻縮小）', min: 0, max: 100 },
      { key: 'noseLength', label: '鼻の長さ（短く ← → 長く）', min: -50, max: 50 },
      { key: 'lipSize', label: '唇サイズ（小さく ← → ぷっくり）', min: -50, max: 50 },
      { key: 'smileLift', label: '口角アップ', min: 0, max: 100 },
    ],
    tone: [
      { key: 'brightness', label: '明るさ', min: -50, max: 50 },
      { key: 'contrast', label: 'コントラスト', min: -50, max: 50 },
      { key: 'saturation', label: '彩度', min: -50, max: 50 },
      { key: 'warmth', label: '色温度（暖色 / 寒色）', min: -50, max: 50 },
      { key: 'tint', label: 'ティント（緑 / ピンク）', min: -50, max: 50 },
      { key: 'fade', label: 'フェード（ふんわり感）', min: 0, max: 60 },
      { key: 'vignette', label: '周辺減光（ビネット）', min: 0, max: 100 },
      { key: 'sharpen', label: 'シャープネス', min: 0, max: 100 },
    ],
  };

  PB.COLOR_PALETTES = COLOR_PALETTES;
  PB.BLUSH_STYLES = BLUSH_STYLES;
  PB.SKIN_SCOPES = SKIN_SCOPES;
  PB.FLASH_PRESETS = FLASH_PRESETS;
  PB.createDefaultParams = createDefaultParams;
  PB.MAKEUP_PRESETS = MAKEUP_PRESETS;
  PB.FILTER_PRESETS = FILTER_PRESETS;
  PB.SLIDER_SPECS = SLIDER_SPECS;
})(window.PureBeauty);
