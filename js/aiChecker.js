// ローカル AI メタデータ＆詳細EXIF/XMP/PNG/C2PAスキャナー（完全ブラウザ内処理・API不要）
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
  const EXTERNAL_AI_SITES = [
    {
      id: 'hive',
      name: 'Hive Moderation',
      desc: 'AI生成・ディープフェイク検出の定番サイト',
      url: 'https://hivemoderation.com/ai-generated-content-detection',
    },
    {
      id: 'truthscan',
      name: 'TruthScan',
      desc: 'AI画像・加工痕跡の判定ツール',
      url: 'https://truthscan.com/ai-image-detector',
    },
    {
      id: 'sightengine',
      name: 'Sightengine',
      desc: '高精度なAI画像判定（日本語対応）',
      url: 'https://sightengine.com/ai%E7%94%BB%E5%83%8F%E5%88%A4%E5%AE%9A',
    },
    {
      id: 'userlocal',
      name: 'UserLocal AI画像判定',
      desc: '国内向けの無料AI画像判定ツール',
      url: 'https://ai-tool.userlocal.jp/ai_image_classifier',
    },
    {
      id: 'synthid',
      name: 'SynthID',
      desc: 'Google DeepMind 電子透かし関連サイト',
      url: 'https://synthid.com/',
    },
  ];

  const AI_SIGNATURES = [
    {
      id: 'c2pa',
      label: 'C2PA / Content Credentials 署名',
      level: 'high',
      patterns: ['c2pa', 'jumbc2', 'c2ma', 'c2pa.actions', 'contentcredentials'],
    },
    {
      id: 'iptc_ai',
      label: 'IPTC AI生成・編集タグ（SNS判定対象）',
      level: 'high',
      patterns: [
        'trainedalgorithmicmedia',
        'compositewithtrainedalgorithmicmedia',
        'algorithmicmedia',
        'digitalsourcetype',
      ],
    },
    {
      id: 'google_ai',
      label: 'Google AI / SynthID / 編集マジック関連表記',
      level: 'high',
      patterns: [
        'made with google ai',
        'edited with google ai',
        'magic editor',
        'synthid',
        'imagen',
        'google generative',
      ],
    },
    {
      id: 'gen_ai_tools',
      label: '主要生成AIツール名',
      level: 'high',
      patterns: [
        'midjourney',
        'stable diffusion',
        'dall-e',
        'adobe firefly',
        'comfyui',
        'automatic1111',
        'novelai',
        'bing image creator',
      ],
    },
    {
      id: 'edit_apps',
      label: '加工・編集アプリ名メタデータ',
      level: 'medium',
      patterns: ['meitu', 'beautyplus', 'snow', 'ulike', 'soda', 'photoshop', 'lightroom', 'snapseed'],
    },
  ];

  const EXIF_TAG_NAMES = {
    0x010e: 'EXIF: ImageDescription',
    0x010f: 'EXIF: Make (メーカー)',
    0x0110: 'EXIF: Model (機種名)',
    0x0131: 'EXIF: Software (ソフト)',
    0x0132: 'EXIF: DateTime (更新日時)',
    0x013b: 'EXIF: Artist (作成者)',
    0x8298: 'EXIF: Copyright (著作権)',
    0x9003: 'EXIF: DateTimeOriginal (撮影日時)',
    0x9004: 'EXIF: DateTimeDigitized',
    0xa434: 'EXIF: LensModel (レンズ)',
  };

  function truncateStr(str, maxLen = 140) {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen) + '…';
  }

  function decodeAscii(bytes, start, length) {
    let out = '';
    const end = Math.min(bytes.length, start + length);
    for (let i = start; i < end; i++) {
      const c = bytes[i];
      if (c === 0) break;
      if (c >= 32 && c <= 126) out += String.fromCharCode(c);
    }
    return out.trim();
  }

  function decodeUtf8Slice(bytes, start, length) {
    try {
      const slice = bytes.subarray(start, Math.min(bytes.length, start + length));
      return new TextDecoder('utf-8', { fatal: false }).decode(slice);
    } catch {
      return decodeAscii(bytes, start, length);
    }
  }

  function detectFormat(bytes) {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'JPEG';
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return 'PNG';
    }
    if (
      bytes.length >= 12 &&
      decodeAscii(bytes, 0, 4) === 'RIFF' &&
      decodeAscii(bytes, 8, 4) === 'WEBP'
    ) {
      return 'WebP';
    }
    return 'Unknown';
  }

  /**
   * TIFF/EXIF IFD0 および ExifIFD / GPSIFD の主要タグを読み取る
   */
  function parseExifTiff(bytes, tiffStart, details) {
    if (tiffStart + 8 > bytes.length) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const endianMark = decodeAscii(bytes, tiffStart, 2);
    const littleEndian = endianMark === 'II';
    if (!littleEndian && endianMark !== 'MM') return;

    const getU16 = (off) => (off + 2 <= bytes.length ? view.getUint16(off, littleEndian) : 0);
    const getU32 = (off) => (off + 4 <= bytes.length ? view.getUint32(off, littleEndian) : 0);

    const readIfd = (ifdOffset) => {
      const base = tiffStart + ifdOffset;
      if (base + 2 > bytes.length) return { exifPtr: 0, gpsPtr: 0 };
      const count = getU16(base);
      let exifPtr = 0;
      let gpsPtr = 0;

      for (let i = 0; i < count; i++) {
        const entry = base + 2 + i * 12;
        if (entry + 12 > bytes.length) break;
        const tag = getU16(entry);
        const type = getU16(entry + 2);
        const numValues = getU32(entry + 4);
        const valOrOff = getU32(entry + 8);

        if (tag === 0x8769) {
          exifPtr = valOrOff;
          continue;
        }
        if (tag === 0x8825) {
          gpsPtr = valOrOff;
          continue;
        }

        // ASCII 文字列 (type === 2)
        if (type === 2 && EXIF_TAG_NAMES[tag] && numValues > 0 && numValues < 4096) {
          const strStart = numValues <= 4 ? entry + 8 : tiffStart + valOrOff;
          if (strStart >= 0 && strStart < bytes.length) {
            const val = decodeAscii(bytes, strStart, numValues);
            if (val) {
              details.push({ key: EXIF_TAG_NAMES[tag], value: truncateStr(val) });
            }
          }
        }
      }
      return { exifPtr, gpsPtr };
    };

    const firstIfd = getU32(tiffStart + 4);
    const { exifPtr, gpsPtr } = readIfd(firstIfd);
    if (exifPtr > 0) readIfd(exifPtr);
    if (gpsPtr > 0) {
      details.push({ key: 'EXIF: GPS情報', value: '位置情報タグが含まれています' });
    }
  }

  /**
   * XMP XML 文字列から具体的なタグ・属性値を抽出
   */
  function parseXmpString(xmpText, details) {
    if (!xmpText) return;
    const patterns = [
      { key: 'XMP: DigitalSourceType', re: /DigitalSourceType\s*=\s*"([^"]+)"|<[^>]*DigitalSourceType[^>]*>([^<]+)</i },
      { key: 'XMP: CreatorTool', re: /CreatorTool\s*=\s*"([^"]+)"|<[^>]*CreatorTool[^>]*>([^<]+)</i },
      { key: 'XMP: Software', re: /tiff:Software\s*=\s*"([^"]+)"|<[^>]*Software[^>]*>([^<]+)</i },
      { key: 'XMP: SoftwareAgent', re: /softwareAgent\s*=\s*"([^"]+)"|<[^>]*softwareAgent[^>]*>([^<]+)</i },
      { key: 'XMP: Credit', re: /photoshop:Credit\s*=\s*"([^"]+)"|<[^>]*Credit[^>]*>([^<]+)</i },
      { key: 'XMP: Description', re: /<dc:description[\s\S]*?<rdf:li[^>]*>([^<]+)</i },
      { key: 'XMP: Creator', re: /<dc:creator[\s\S]*?<rdf:li[^>]*>([^<]+)</i },
    ];

    for (const p of patterns) {
      const m = xmpText.match(p.re);
      const val = m && (m[1] || m[2]);
      if (val && val.trim()) {
        details.push({ key: p.key, value: truncateStr(val) });
      }
    }
  }

  /**
   * JPEG セグメント (APP1 EXIF / APP1 XMP / APP11 JUMBF/C2PA / COM) を解析
   */
  function parseJpegSegments(bytes, details) {
    let offset = 2;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
        offset += 2;
        continue;
      }
      const segLen = view.getUint16(offset + 2, false);
      if (segLen < 2 || offset + 2 + segLen > bytes.length) break;

      const dataStart = offset + 4;
      const dataLen = segLen - 2;

      if (marker === 0xe1) {
        // APP1: EXIF または XMP
        const header6 = decodeAscii(bytes, dataStart, 6);
        if (header6 === 'Exif') {
          parseExifTiff(bytes, dataStart + 6, details);
        } else {
          const xmpSig = decodeAscii(bytes, dataStart, 29);
          if (xmpSig.startsWith('http://ns.adobe.com/xap/1.0/')) {
            const xmpText = decodeUtf8Slice(bytes, dataStart + 29, dataLen - 29);
            parseXmpString(xmpText, details);
          }
        }
      } else if (marker === 0xeb) {
        // APP11: JUMBF (C2PA コンテナ)
        const text = decodeAscii(bytes, dataStart, Math.min(dataLen, 256));
        if (text.toLowerCase().includes('c2pa') || text.toLowerCase().includes('jumb')) {
          details.push({ key: 'JPEG APP11 (JUMBF)', value: truncateStr(text || 'C2PA バイナリコンテナ検出') });
        }
      } else if (marker === 0xfe) {
        // COM (コメント)
        const comment = decodeUtf8Slice(bytes, dataStart, dataLen).trim();
        if (comment) {
          details.push({ key: 'JPEG Comment', value: truncateStr(comment) });
        }
      }

      offset += 2 + segLen;
    }
  }

  /**
   * PNG チャンク (tEXt / iTXt / eXIf) を解析
   */
  function parsePngChunks(bytes, details) {
    let offset = 8;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    while (offset + 12 <= bytes.length) {
      const length = view.getUint32(offset, false);
      const type = decodeAscii(bytes, offset + 4, 4);
      const dataStart = offset + 8;
      if (dataStart + length > bytes.length) break;

      if (type === 'tEXt' && length > 0 && length < 200000) {
        let nullIdx = -1;
        for (let i = dataStart; i < dataStart + length; i++) {
          if (bytes[i] === 0) {
            nullIdx = i;
            break;
          }
        }
        if (nullIdx > dataStart) {
          const key = decodeAscii(bytes, dataStart, nullIdx - dataStart);
          const val = decodeUtf8Slice(bytes, nullIdx + 1, dataStart + length - (nullIdx + 1));
          if (key === 'XML:com.adobe.xmp') {
            parseXmpString(val, details);
          } else if (key && val) {
            details.push({ key: `PNG tEXt: ${key}`, value: truncateStr(val) });
          }
        }
      } else if (type === 'iTXt' && length > 0 && length < 500000) {
        let nullIdx = -1;
        for (let i = dataStart; i < dataStart + length; i++) {
          if (bytes[i] === 0) {
            nullIdx = i;
            break;
          }
        }
        if (nullIdx > dataStart) {
          const key = decodeAscii(bytes, dataStart, nullIdx - dataStart);
          const rawTail = decodeUtf8Slice(bytes, nullIdx + 1, dataStart + length - (nullIdx + 1));
          if (key.includes('xmp') || rawTail.includes('<x:xmpmeta')) {
            parseXmpString(rawTail, details);
          } else if (key) {
            details.push({ key: `PNG iTXt: ${key}`, value: truncateStr(rawTail.replace(/[\x00-\x1f]+/g, ' ')) });
          }
        }
      } else if (type === 'eXIf' && length > 8) {
        parseExifTiff(bytes, dataStart, details);
      } else if (type === 'IEND') {
        break;
      }

      offset += 12 + length;
    }
  }

  /**
   * バイナリ（ArrayBuffer）から具体的なメタデータと AI 痕跡を総合診断
   */
  function scanBufferForAiMetadata(arrayBuffer, byteLengthLabel = '') {
    const bytes = new Uint8Array(arrayBuffer);
    const format = detectFormat(bytes);
    const details = [];

    // 1. フォーマット別の構造化メタデータ解析
    try {
      if (format === 'JPEG') {
        parseJpegSegments(bytes, details);
      } else if (format === 'PNG') {
        parsePngChunks(bytes, details);
      }
    } catch (err) {
      console.warn('Structured metadata parse warning:', err);
    }

    // 2. バイナリ全体（先頭最大2MB）から AI シグネチャ＆周辺スニペットをスキャン
    const maxScan = Math.min(bytes.length, 2 * 1024 * 1024);
    let ascii = '';
    const chunkSize = 32768;
    for (let offset = 0; offset < maxScan; offset += chunkSize) {
      const end = Math.min(maxScan, offset + chunkSize);
      const slice = bytes.subarray(offset, end);
      let part = '';
      for (let i = 0; i < slice.length; i++) {
        const c = slice[i];
        part += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
      }
      ascii += part;
    }

    const lower = ascii.toLowerCase();
    const findings = [];

    for (const sig of AI_SIGNATURES) {
      const matched = [];
      const snippets = [];
      for (const p of sig.patterns) {
        const idx = lower.indexOf(p);
        if (idx !== -1) {
          matched.push(p);
          const snStart = Math.max(0, idx - 24);
          const snEnd = Math.min(ascii.length, idx + p.length + 48);
          const rawSn = ascii.slice(snStart, snEnd).replace(/\s+/g, ' ').trim();
          if (rawSn) snippets.push(truncateStr(rawSn, 80));
        }
      }
      if (matched.length > 0) {
        findings.push({
          id: sig.id,
          label: sig.label,
          level: sig.level,
          matched,
          snippets,
        });
      }
    }

    // WebP 等で XMP が構造化パースされなかった場合の補完
    const xmpStart = ascii.indexOf('<x:xmpmeta');
    if (xmpStart !== -1 && !details.some((d) => d.key.startsWith('XMP:'))) {
      const xmpEnd = ascii.indexOf('</x:xmpmeta>', xmpStart);
      const xmpSlice = ascii.slice(xmpStart, xmpEnd !== -1 ? xmpEnd + 12 : xmpStart + 16000);
      parseXmpString(xmpSlice, details);
    }

    // 重複する details エントリを除去
    const uniqueDetails = [];
    const seen = new Set();
    for (const d of details) {
      const sig = `${d.key}=${d.value}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        uniqueDetails.push(d);
      }
    }

    const hasExif =
      uniqueDetails.some((d) => d.key.startsWith('EXIF:') || d.key.startsWith('XMP:')) ||
      lower.includes('exif') ||
      lower.includes('http://ns.adobe.com/xap/');
    const hasHighRisk = findings.some((f) => f.level === 'high');
    const hasAny = findings.length > 0;

    return {
      format,
      sizeBytes: bytes.length,
      sizeLabel: byteLengthLabel || formatBytes(bytes.length),
      hasExif,
      hasHighRisk,
      hasAny,
      findings,
      details: uniqueDetails,
    };
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  PB.EXTERNAL_AI_SITES = EXTERNAL_AI_SITES;
  PB.scanBufferForAiMetadata = scanBufferForAiMetadata;
  PB.formatBytes = formatBytes;
})(window.PureBeauty);
