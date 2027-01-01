const video = document.getElementById('video');
const resultCanvas = document.getElementById('resultCanvas');
const ctx = resultCanvas.getContext('2d');

const cameraStatus = document.getElementById('cameraStatus');
const retryCameraBtn = document.getElementById('retryCameraBtn');
const countdownOverlay = document.getElementById('countdownOverlay');
const flashOverlay = document.getElementById('flashOverlay');
const shotProgress = document.getElementById('shotProgress');
const emptyState = document.getElementById('emptyState');

const switchCameraBtn = document.getElementById('switchCameraBtn');
const captureBtn = document.getElementById('captureBtn');
const timerToggleBtn = document.getElementById('timerToggleBtn');
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');

// Elemen Pemilihan Template
const templateSelect = document.getElementById('templateSelect');
const customTemplateBox = document.getElementById('customTemplateBox');
const customTemplateInput = document.getElementById('customTemplateInput');
const applyCustomTemplateBtn = document.getElementById('applyCustomTemplateBtn');
const customTemplateStatus = document.getElementById('customTemplateStatus');

let stream = null;
let facingMode = 'user'; // 'user' (depan) atau 'environment' (belakang)
let currentFilter = 'none';
let currentLayout = 'single'; // 'single' | 'strip' | 'grid'
let currentTemplate = 'clean-white';
let useTimer = true;
let capturedShots = [];
let isCapturing = false;

// Cache gambar PNG template yang sudah dimuat
const loadedPngCache = {};
let customTemplateImg = null;
let customTemplateName = '';

// Template bawaan
const BUILTIN_TEMPLATES = {
  'clean-white': {
    id: 'clean-white',
    name: 'Polos Putih (Simpel)',
    group: 'Bawaan — Simpel & Lucu',
    bg: '#ffffff',
    border: '#e2e8f0',
    text: '#1f2937',
    accent: '#cbd5e1',
    label: 'SnapCeria',
    decorations: []
  },
  'pastel-cute': {
    id: 'pastel-cute',
    name: 'Pastel Hati & Bintang (Lucu)',
    group: 'Bawaan — Simpel & Lucu',
    bg: '#ffe4e6',
    border: '#fda4af',
    text: '#9f1239',
    accent: '#fb7185',
    label: 'SnapCeria ♡',
    decorations: ['💖', '⭐', '🌸', '✨', '☁️', '🎀']
  },
  'kawaii-pop': {
    id: 'kawaii-pop',
    name: 'Kawaii Ceria (Lucu)',
    group: 'Bawaan — Simpel & Lucu',
    bg: '#fef3c7',
    border: '#fbbf24',
    text: '#92400e',
    accent: '#f59e0b',
    label: 'KAWAII POP!',
    decorations: ['🍓', '🌈', '✨', '🍭', '⭐', '💫']
  },
  'editorial-minimal': {
    id: 'editorial-minimal',
    name: 'Editorial Minimal (Kece)',
    group: 'Bawaan — Kece',
    bg: '#f8fafc',
    border: '#0f172a',
    text: '#0f172a',
    accent: '#64748b',
    label: 'SNAPCERIA STUDIO',
    decorations: []
  },
  'street-y2k': {
    id: 'street-y2k',
    name: 'Street Y2K (Kece)',
    group: 'Bawaan — Kece',
    bg: '#e0e7ff',
    border: '#4338ca',
    text: '#1e1b4b',
    accent: '#4f46e5',
    label: 'Y2K // SNAPCERIA',
    decorations: ['⚡', '✦', '💿', '★', '✦', '⚡']
  },
  'neon-night': {
    id: 'neon-night',
    name: 'Neon Kece (Kece)',
    group: 'Bawaan — Kece',
    bg: '#0f172a',
    border: '#22d3ee',
    text: '#f8fafc',
    accent: '#ec4899',
    label: 'SNAPCERIA NIGHT',
    decorations: ['✦', '✨', '☾', '★', '✦', '⚡']
  }
};

// Menyimpan template dari templates.json
let jsonTemplates = {};

// Helper: Muat gambar ke cache
function preloadImage(src) {
  return new Promise((resolve, reject) => {
    if (loadedPngCache[src]) {
      resolve(loadedPngCache[src]);
      return;
    }
    const img = new Image();
    img.onload = () => {
      loadedPngCache[src] = img;
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Gagal memuat gambar: ${src}`));
    img.src = encodeURI(src);
  });
}

// Helper: Sinkronkan tombol layout aktif dengan nilai layout
function setActiveLayout(layout) {
  if (!['single', 'strip', 'grid'].includes(layout)) return;
  currentLayout = layout;
  document.querySelectorAll('.layout-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.layout === layout);
  });
}

// Helper: Bangun ulang isi <select id="templateSelect">
function rebuildTemplateDropdown() {
  templateSelect.innerHTML = '';

  const groups = {};
  Object.values(BUILTIN_TEMPLATES).forEach((tpl) => {
    if (!groups[tpl.group]) groups[tpl.group] = [];
    groups[tpl.group].push(tpl);
  });

  Object.entries(groups).forEach(([groupLabel, items]) => {
    const optgroup = document.createElement('optgroup');
    optgroup.label = groupLabel;
    items.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      opt.textContent = tpl.name;
      optgroup.appendChild(opt);
    });
    templateSelect.appendChild(optgroup);
  });

  const jsonList = Object.values(jsonTemplates);
  if (jsonList.length > 0) {
    const customGroup = document.createElement('optgroup');
    customGroup.label = 'Template Folder templates/';
    jsonList.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = `json:${tpl.id}`;
      opt.textContent = tpl.badge ? `${tpl.name} (${tpl.badge})` : tpl.name;
      customGroup.appendChild(opt);
    });
    templateSelect.appendChild(customGroup);
  }

  const manualGroup = document.createElement('optgroup');
  manualGroup.label = 'Manual / Uji Coba';
  const manualOpt = document.createElement('option');
  manualOpt.value = 'custom-file';
  manualOpt.textContent = 'Template PNG Sendiri (Ketik Nama File)…';
  manualGroup.appendChild(manualOpt);
  templateSelect.appendChild(manualGroup);

  templateSelect.value = currentTemplate;
}

// Memuat daftar template dari templates/templates.json
async function loadTemplatesFromJson() {
  rebuildTemplateDropdown();

  try {
    const res = await fetch('templates/templates.json', { cache: 'no-store' });
    if (!res.ok) return;
    const list = await res.json();
    if (!Array.isArray(list)) return;

    jsonTemplates = {};
    list.forEach((item, idx) => {
      if (!item || !item.file) return;
      const id = item.id || `tpl-${idx}`;
      const filePath = item.file.startsWith('templates/')
        ? item.file
        : `templates/${item.file}`;

      jsonTemplates[id] = {
        id,
        name: item.name || id,
        badge: item.badge || '',
        file: filePath,
        layout: item.layout || null
      };

      // Preload gambar PNG di latar belakang agar siap saat dipilih
      preloadImage(filePath).catch(() => {});
    });

    rebuildTemplateDropdown();
  } catch (err) {
    // Jika templates.json belum ada atau dibuka tanpa server, tetap gunakan template bawaan
  }
}

// 1. Memulai Kamera
async function startCamera() {
  cameraStatus.classList.remove('hidden');
  retryCameraBtn.classList.add('hidden');
  cameraStatus.querySelector('p').textContent = 'Menyiapkan kamera…';

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: facingMode,
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    });

    video.srcObject = stream;
    video.classList.toggle('mirrored', facingMode === 'user');
    cameraStatus.classList.add('hidden');
  } catch (err) {
    cameraStatus.querySelector('p').textContent =
      'Kamera tidak dapat diakses. Pastikan izin kamera di browser sudah diaktifkan.';
    retryCameraBtn.classList.remove('hidden');
  }
}

retryCameraBtn.addEventListener('click', startCamera);

// 2. Ganti Kamera Depan / Belakang
switchCameraBtn.addEventListener('click', () => {
  facingMode = facingMode === 'user' ? 'environment' : 'user';
  startCamera();
});

// 3. Pilihan Tata Letak (1 Foto / Strip 3 Foto / Grid 2x2)
document.querySelectorAll('.layout-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (isCapturing) return;
    setActiveLayout(btn.dataset.layout);
  });
});

// 4. Toggle Timer 3 Detik
timerToggleBtn.addEventListener('click', () => {
  useTimer = !useTimer;
  timerToggleBtn.classList.toggle('active', useTimer);
  timerToggleBtn.textContent = useTimer ? '⏱️ 3 Detik' : '⏱️ Tanpa Timer';
});

// 5. Pilihan Filter Warna (11 Filter)
document.querySelectorAll('#filterChips .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#filterChips .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    currentFilter = chip.dataset.filter;
    video.style.filter = currentFilter;
  });
});

// 6. Menu Pemilihan Template
templateSelect.addEventListener('change', async () => {
  currentTemplate = templateSelect.value;

  if (currentTemplate === 'custom-file') {
    customTemplateBox.classList.remove('hidden');
    return;
  }

  customTemplateBox.classList.add('hidden');

  if (currentTemplate.startsWith('json:')) {
    const tplId = currentTemplate.replace('json:', '');
    const tplData = jsonTemplates[tplId];
    if (tplData) {
      if (tplData.layout && !isCapturing) {
        setActiveLayout(tplData.layout);
      }
      try {
        await preloadImage(tplData.file);
      } catch (err) {
        // Akan ditangani saat render
      }
    }
  }

  if (capturedShots.length > 0) {
    renderResult();
  }
});

// Helper: Muat file gambar PNG manual dari folder templates/
function loadCustomTemplate(filename) {
  const cleanName = filename.trim();
  if (!cleanName) {
    customTemplateStatus.textContent = 'Masukkan nama file PNG terlebih dahulu (contoh: frame-ultah.png).';
    customTemplateStatus.className = 'helper-text error';
    return;
  }

  const filePath = `templates/${cleanName}`;
  customTemplateStatus.textContent = `Memuat ${filePath}…`;
  customTemplateStatus.className = 'helper-text';

  const img = new Image();
  img.onload = () => {
    customTemplateImg = img;
    customTemplateName = cleanName;
    customTemplateStatus.textContent = `Berhasil memuat "${cleanName}"!`;
    customTemplateStatus.className = 'helper-text success';
    if (capturedShots.length > 0) {
      renderResult();
    }
  };
  img.onerror = () => {
    customTemplateImg = null;
    customTemplateName = '';
    customTemplateStatus.textContent =
      `File "${filePath}" tidak ditemukan. Cek ejaan dan huruf besar/kecil di folder templates/.`;
    customTemplateStatus.className = 'helper-text error';
  };
  img.src = encodeURI(filePath);
}

applyCustomTemplateBtn.addEventListener('click', () => {
  loadCustomTemplate(customTemplateInput.value);
});

customTemplateInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    loadCustomTemplate(customTemplateInput.value);
  }
});

// Helper: Hitung Mundur
function runCountdown(seconds) {
  return new Promise((resolve) => {
    let count = seconds;
    countdownOverlay.textContent = count;
    countdownOverlay.classList.remove('hidden');

    const interval = setInterval(() => {
      count--;
      if (count <= 0) {
        clearInterval(interval);
        countdownOverlay.classList.add('hidden');
        resolve();
      } else {
        countdownOverlay.textContent = count;
      }
    }, 850);
  });
}

// Helper: Efek Flash
function triggerFlash() {
  flashOverlay.classList.add('active');
  setTimeout(() => flashOverlay.classList.remove('active'), 180);
}

// Helper: Ambil 1 frame dari video ke canvas sementara
function snapFrame() {
  const tempCanvas = document.createElement('canvas');
  const w = video.videoWidth || 640;
  const h = video.videoHeight || 480;
  tempCanvas.width = w;
  tempCanvas.height = h;
  const tCtx = tempCanvas.getContext('2d');

  tCtx.filter = currentFilter;
  if (facingMode === 'user') {
    tCtx.translate(w, 0);
    tCtx.scale(-1, 1);
  }
  tCtx.drawImage(video, 0, 0, w, h);
  return tempCanvas;
}

// Helper: Jumlah foto sesuai layout
function getShotCount() {
  if (currentLayout === 'strip') return 3;
  if (currentLayout === 'grid') return 4;
  return 1;
}

// 7. Tombol Ambil Foto
captureBtn.addEventListener('click', async () => {
  if (isCapturing || !stream) return;
  isCapturing = true;
  captureBtn.disabled = true;
  capturedShots = [];

  const totalShots = getShotCount();

  for (let i = 0; i < totalShots; i++) {
    if (totalShots > 1) {
      shotProgress.textContent = `Foto ${i + 1} dari ${totalShots}`;
      shotProgress.classList.remove('hidden');
    }

    if (useTimer) {
      await runCountdown(3);
    }

    triggerFlash();
    capturedShots.push(snapFrame());

    if (i < totalShots - 1) {
      await new Promise((r) => setTimeout(r, 600));
    }
  }

  shotProgress.classList.add('hidden');
  renderResult();
  isCapturing = false;
  captureBtn.disabled = false;
});

// Helper: Gambar hiasan sudut & tepi di canvas untuk template bawaan
function drawDecorations(totalW, totalH, tpl) {
  ctx.save();
  ctx.strokeStyle = tpl.border;
  ctx.lineWidth = currentTemplate === 'neon-night' ? 8 : 6;
  ctx.strokeRect(12, 12, totalW - 24, totalH - 24);
  ctx.restore();

  if (currentTemplate === 'neon-night') {
    ctx.save();
    ctx.strokeStyle = tpl.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, totalW - 44, totalH - 44);
    ctx.restore();
  }

  if (currentTemplate === 'editorial-minimal') {
    ctx.save();
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(36, totalH - 72, totalW - 72, 1.5);
    ctx.restore();
  }

  if (tpl.decorations && tpl.decorations.length > 0) {
    ctx.save();
    ctx.font = '32px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const positions = [
      [34, 34],
      [totalW - 34, 34],
      [34, totalH - 34],
      [totalW - 34, totalH - 34],
      [totalW / 2 - 140, totalH - 38],
      [totalW / 2 + 140, totalH - 38]
    ];

    positions.forEach(([x, y], idx) => {
      const icon = tpl.decorations[idx % tpl.decorations.length];
      ctx.fillText(icon, x, y);
    });
    ctx.restore();
  }
}

// 8. Menggambar Hasil Akhir ke Canvas sesuai Layout & Template
function renderResult() {
  if (capturedShots.length === 0) return;

  let overlayImg = null;
  let isPngOverlay = false;

  if (currentTemplate === 'custom-file' && customTemplateImg) {
    overlayImg = customTemplateImg;
    isPngOverlay = true;
  } else if (currentTemplate.startsWith('json:')) {
    const tplId = currentTemplate.replace('json:', '');
    const tplData = jsonTemplates[tplId];
    if (tplData && loadedPngCache[tplData.file]) {
      overlayImg = loadedPngCache[tplData.file];
      isPngOverlay = true;
    }
  }

  const tpl = BUILTIN_TEMPLATES[currentTemplate] || BUILTIN_TEMPLATES['clean-white'];
  const firstShot = capturedShots[0];
  const aspect = firstShot.height / firstShot.width;

  const pad = 34;
  const gap = 20;
  const footerH = isPngOverlay ? 34 : 78;

  let totalW = 0;
  let totalH = 0;

  if (currentLayout === 'grid' && capturedShots.length >= 4) {
    const shotW = 460;
    const shotH = Math.round(shotW * aspect);
    totalW = pad * 2 + shotW * 2 + gap;
    totalH = pad + shotH * 2 + gap + footerH;

    resultCanvas.width = totalW;
    resultCanvas.height = totalH;

    ctx.fillStyle = isPngOverlay ? '#ffffff' : tpl.bg;
    ctx.fillRect(0, 0, totalW, totalH);

    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = pad + col * (shotW + gap);
      const y = pad + row * (shotH + gap);
      ctx.drawImage(capturedShots[i], x, y, shotW, shotH);
    }
  } else {
    const shotW = 640;
    const shotH = Math.round(shotW * aspect);
    totalW = shotW + pad * 2;
    totalH = pad + capturedShots.length * shotH + (capturedShots.length - 1) * gap + footerH;

    resultCanvas.width = totalW;
    resultCanvas.height = totalH;

    ctx.fillStyle = isPngOverlay ? '#ffffff' : tpl.bg;
    ctx.fillRect(0, 0, totalW, totalH);

    capturedShots.forEach((shot, idx) => {
      const y = pad + idx * (shotH + gap);
      ctx.drawImage(shot, pad, y, shotW, shotH);
    });
  }

  // Tempel gambar PNG template di lapisan paling atas jika tersedia
  if (isPngOverlay && overlayImg) {
    ctx.drawImage(overlayImg, 0, 0, totalW, totalH);
  } else {
    drawDecorations(totalW, totalH, tpl);

    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    ctx.fillStyle = tpl.text;
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${tpl.label} • ${dateStr}`, totalW / 2, totalH - 30);
  }

  resultCanvas.classList.add('has-photo');
  emptyState.classList.add('hidden');
  downloadBtn.disabled = false;
  resetBtn.disabled = false;
}

// 9. Simpan / Unduh Foto
downloadBtn.addEventListener('click', () => {
  if (capturedShots.length === 0) return;
  const suffix =
    currentTemplate === 'custom-file' && customTemplateName
      ? customTemplateName.replace(/\.[^.]+$/, '')
      : currentTemplate.replace(/^json:/, '');
  const link = document.createElement('a');
  link.download = `SnapCeria-${suffix}-${Date.now()}.png`;
  link.href = resultCanvas.toDataURL('image/png');
  link.click();
});

// 10. Ulangi / Hapus Hasil
resetBtn.addEventListener('click', () => {
  capturedShots = [];
  ctx.clearRect(0, 0, resultCanvas.width, resultCanvas.height);
  resultCanvas.classList.remove('has-photo');
  emptyState.classList.remove('hidden');
  downloadBtn.disabled = true;
  resetBtn.disabled = true;
});

// Jalankan saat halaman terbuka
loadTemplatesFromJson();
startCamera();
