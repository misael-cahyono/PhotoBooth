const video = document.getElementById('video');
const resultCanvas = document.getElementById('resultCanvas');
const ctx = resultCanvas.getContext('2d');

const cameraStatus = document.getElementById('cameraStatus');
const retryCameraBtn = document.getElementById('retryCameraBtn');
const countdownOverlay = document.getElementById('countdownOverlay');
const flashOverlay = document.getElementById('flashOverlay');
const stripProgress = document.getElementById('stripProgress');
const emptyState = document.getElementById('emptyState');

const modeSingleBtn = document.getElementById('modeSingleBtn');
const modeStripBtn = document.getElementById('modeStripBtn');
const switchCameraBtn = document.getElementById('switchCameraBtn');
const captureBtn = document.getElementById('captureBtn');
const timerToggleBtn = document.getElementById('timerToggleBtn');
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');

let stream = null;
let facingMode = 'user'; // 'user' (depan) atau 'environment' (belakang)
let currentFilter = 'none';
let currentFrameColor = '#ffffff';
let currentFrameText = '#1f2937';
let mode = 'single'; // 'single' atau 'strip'
let useTimer = true;
let capturedShots = [];
let isCapturing = false;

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

// 3. Mode 1 Foto vs Strip 3 Foto
modeSingleBtn.addEventListener('click', () => {
  if (isCapturing) return;
  mode = 'single';
  modeSingleBtn.classList.add('active');
  modeStripBtn.classList.remove('active');
});

modeStripBtn.addEventListener('click', () => {
  if (isCapturing) return;
  mode = 'strip';
  modeStripBtn.classList.add('active');
  modeSingleBtn.classList.remove('active');
});

// 4. Toggle Timer 3 Detik
timerToggleBtn.addEventListener('click', () => {
  useTimer = !useTimer;
  timerToggleBtn.classList.toggle('active', useTimer);
  timerToggleBtn.textContent = useTimer ? '⏱️ 3 Detik' : '⏱️ Tanpa Timer';
});

// 5. Filter Warna
document.querySelectorAll('#filterChips .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#filterChips .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    currentFilter = chip.dataset.filter;
    video.style.filter = currentFilter;
  });
});

// 6. Pilihan Warna Bingkai
document.querySelectorAll('#frameSwatches .swatch').forEach((swatch) => {
  swatch.addEventListener('click', () => {
    document.querySelectorAll('#frameSwatches .swatch').forEach((s) => s.classList.remove('active'));
    swatch.classList.add('active');
    currentFrameColor = swatch.dataset.frame;
    currentFrameText = swatch.dataset.text;
    if (capturedShots.length > 0) {
      renderResult();
    }
  });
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

// 7. Tombol Ambil Foto
captureBtn.addEventListener('click', async () => {
  if (isCapturing || !stream) return;
  isCapturing = true;
  captureBtn.disabled = true;
  capturedShots = [];

  const totalShots = mode === 'strip' ? 3 : 1;

  for (let i = 0; i < totalShots; i++) {
    if (totalShots > 1) {
      stripProgress.textContent = `Foto ${i + 1} dari ${totalShots}`;
      stripProgress.classList.remove('hidden');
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

  stripProgress.classList.add('hidden');
  renderResult();
  isCapturing = false;
  captureBtn.disabled = false;
});

// 8. Menggambar Hasil Akhir ke Canvas dengan Bingkai
function renderResult() {
  if (capturedShots.length === 0) return;

  const shotW = 640;
  const firstShot = capturedShots[0];
  const aspect = firstShot.height / firstShot.width;
  const shotH = Math.round(shotW * aspect);
  const pad = 28;
  const gap = 20;
  const footerH = 68;

  const totalW = shotW + pad * 2;
  const totalH = pad + capturedShots.length * shotH + (capturedShots.length - 1) * gap + footerH;

  resultCanvas.width = totalW;
  resultCanvas.height = totalH;

  // Latar belakang bingkai
  ctx.fillStyle = currentFrameColor;
  ctx.fillRect(0, 0, totalW, totalH);

  // Gambar setiap foto
  capturedShots.forEach((shot, idx) => {
    const y = pad + idx * (shotH + gap);
    ctx.drawImage(shot, pad, y, shotW, shotH);
  });

  // Teks label di bawah bingkai
  const now = new Date();
  const dateStr = now.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  ctx.fillStyle = currentFrameText;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SnapCeria • ${dateStr}`, totalW / 2, totalH - 26);

  resultCanvas.classList.add('has-photo');
  emptyState.classList.add('hidden');
  downloadBtn.disabled = false;
  resetBtn.disabled = false;
}

// 9. Simpan / Unduh Foto
downloadBtn.addEventListener('click', () => {
  if (capturedShots.length === 0) return;
  const link = document.createElement('a');
  link.download = `SnapCeria-${Date.now()}.png`;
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
startCamera();
