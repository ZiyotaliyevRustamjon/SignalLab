const $ = id => document.getElementById(id);
const navButtons = document.querySelectorAll('.nav-item');
const views = { image: $('imageView'), audio: $('audioView'), analyzer: $('analyzerView') };
const titles = { image: 'Image Processing', audio: 'Audio Processing', analyzer: 'Signal Analyzer' };

function showView(name) {
    Object.entries(views).forEach(([k, v]) => v.classList.toggle('active', k === name));
    navButtons.forEach(b => b.classList.toggle('active', b.dataset.view === name));
    $('pageTitle').textContent = titles[name];
    if (name === 'analyzer' && audioBuffer) drawAnalyzer();
}
navButtons.forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
$('goAudio').onclick = () => showView('audio');

let sourceImage = null,
    currentPreset = 'original',
    rotation = 0,
    flipX = 1,
    flipY = 1;
const canvas = $('imageCanvas'),
    ctx = canvas.getContext('2d');
const imageControls = ['brightness', 'contrast', 'saturation', 'blur'];
const presets = { original: '', grayscale: 'grayscale(1)', sepia: 'sepia(1)', vintage: 'sepia(.45) contrast(1.12) saturate(.8)', cool: 'hue-rotate(12deg) saturate(1.2)', warm: 'sepia(.18) saturate(1.35)' };

function imageFilter() {
    const b = $('brightness').value,
        c = $('contrast').value,
        s = $('saturation').value,
        bl = $('blur').value;
    return `${presets[currentPreset]} brightness(${b}%) contrast(${c}%) saturate(${s}%) blur(${bl}px)`.trim();
}

function renderImage() {
    if (!sourceImage) return;
    const w = sourceImage.naturalWidth,
        h = sourceImage.naturalHeight;
    const swap = Math.abs(rotation) % 180 === 90;
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.scale(flipX, flipY);
    ctx.filter = imageFilter();
    ctx.drawImage(sourceImage, -w / 2, -h / 2, w, h);
    ctx.restore();
    $('imageDimensions').textContent = `O‘lcham: ${canvas.width} × ${canvas.height} px`;
}

function updateImageLabels() { imageControls.forEach(id => $(id + 'Val').textContent = $(id).value + (id === 'blur' ? 'px' : '%')); }
$('imageInput').addEventListener('change', e => loadImage(e.target.files[0]));

function loadImage(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file),
        img = new Image();
    img.onload = () => {
        sourceImage = img;
        rotation = 0;
        flipX = flipY = 1;
        currentPreset = 'original';
        canvas.style.display = 'block';
        $('imageEmpty').style.display = 'none';
        $('imageStatus').textContent = 'IMAGE LOADED';
        $('downloadImage').disabled = false;
        document.querySelectorAll('.preset').forEach(p => p.classList.toggle('active', p.dataset.filter === 'original'));
        imageControls.forEach(id => $(id).value = id === 'blur' ? 0 : 100);
        updateImageLabels();
        renderImage();
        URL.revokeObjectURL(url)
    };
    img.src = url;
}
imageControls.forEach(id => $(id).addEventListener('input', () => {
    updateImageLabels();
    renderImage()
}));
document.querySelectorAll('.preset').forEach(btn => btn.addEventListener('click', () => {
    currentPreset = btn.dataset.filter;
    document.querySelectorAll('.preset').forEach(p => p.classList.toggle('active', p === btn));
    renderImage()
}));
$('resetImage').onclick = () => {
    if (!sourceImage) return;
    currentPreset = 'original';
    rotation = 0;
    flipX = flipY = 1;
    imageControls.forEach(id => $(id).value = id === 'blur' ? 0 : 100);
    updateImageLabels();
    document.querySelectorAll('.preset').forEach(p => p.classList.toggle('active', p.dataset.filter === 'original'));
    renderImage()
};
$('rotateLeft').onclick = () => {
    rotation -= 90;
    renderImage()
};
$('rotateRight').onclick = () => {
    rotation += 90;
    renderImage()
};
$('flipH').onclick = () => {
    flipX *= -1;
    renderImage()
};
$('flipV').onclick = () => {
    flipY *= -1;
    renderImage()
};
$('downloadImage').onclick = () => {
    if (!sourceImage) return;
    const a = document.createElement('a');
    a.download = 'signallab-edited.png';
    a.href = canvas.toDataURL('image/png');
    a.click()
};
const drop = $('dropZone');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => {
    e.preventDefault();
    drop.classList.add('dragging')
}));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => {
    e.preventDefault();
    drop.classList.remove('dragging')
}));
drop.addEventListener('drop', e => loadImage(e.dataTransfer.files[0]));

let audioContext = null,
    audioBuffer = null,
    sourceNode = null,
    gainNode = null,
    bassNode = null,
    trebleNode = null,
    lowNode = null,
    highNode = null,
    isPlaying = false,
    startAt = 0,
    offset = 0,
    raf = null;
const audioParams = ['volume', 'speed', 'bass', 'treble', 'lowpass', 'highpass'];

function fmt(t) { if (!Number.isFinite(t)) return '00:00'; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }

function initAudio() { if (!audioContext) audioContext = new(window.AudioContext || window.webkitAudioContext)(); }

function setupGraph() {
    initAudio();
    gainNode = audioContext.createGain();
    bassNode = audioContext.createBiquadFilter();
    bassNode.type = 'lowshelf';
    bassNode.frequency.value = 200;
    trebleNode = audioContext.createBiquadFilter();
    trebleNode.type = 'highshelf';
    trebleNode.frequency.value = 3000;
    lowNode = audioContext.createBiquadFilter();
    lowNode.type = 'lowpass';
    highNode = audioContext.createBiquadFilter();
    highNode.type = 'highpass';
    bassNode.connect(trebleNode).connect(lowNode).connect(highNode).connect(gainNode).connect(audioContext.destination);
    applyAudioSettings();
}

function applyAudioSettings() {
    if (!audioContext || !gainNode) return;
    gainNode.gain.value = +$('volume').value / 100;
    bassNode.gain.value = +$('bass').value;
    trebleNode.gain.value = +$('treble').value;
    lowNode.frequency.value = +$('lowpass').value;
    highNode.frequency.value = +$('highpass').value;
    if (sourceNode) sourceNode.playbackRate.value = +$('speed').value / 100;
}

function updateAudioLabels() {
    $('volumeVal').textContent = $('volume').value + '%';
    $('speedVal').textContent = (+$('speed').value / 100).toFixed(2) + 'x';
    $('bassVal').textContent = $('bass').value + ' dB';
    $('trebleVal').textContent = $('treble').value + ' dB';
    $('lowpassVal').textContent = $('lowpass').value + ' Hz';
    $('highpassVal').textContent = $('highpass').value + ' Hz';
}
audioParams.forEach(id => $(id).addEventListener('input', () => {
    updateAudioLabels();
    applyAudioSettings()
}));
$('audioInput').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
        initAudio();
        const bytes = await file.arrayBuffer();
        audioBuffer = await audioContext.decodeAudioData(bytes);
        stopAudio();
        $('audioName').textContent = file.name;
        $('audioStatus').textContent = 'AUDIO LOADED';
        $('audioMeta').textContent = `${audioBuffer.numberOfChannels} kanal · ${audioBuffer.sampleRate.toLocaleString()} Hz`;
        $('duration').textContent = fmt(audioBuffer.duration);
        $('playAudio').disabled = false;
        $('stopAudio').disabled = false;
        $('seekAudio').disabled = false;
        $('exportAudio').disabled = false;
        $('waveEmpty').style.display = 'none';
        drawWave();
        drawAnalyzer();
        $('analyzerStatus').textContent = 'SIGNAL READY';
        $('statChannels').textContent = audioBuffer.numberOfChannels;
        $('statRate').textContent = (audioBuffer.sampleRate / 1000).toFixed(1) + ' kHz';
        $('statDuration').textContent = fmt(audioBuffer.duration);
        let peak = 0;
        for (let c = 0; c < audioBuffer.numberOfChannels; c++) { const d = audioBuffer.getChannelData(c); for (let i = 0; i < d.length; i += 10) peak = Math.max(peak, Math.abs(d[i])); }
        $('statPeak').textContent = peak.toFixed(3);
    } catch (err) {
        alert('Audio faylni ochib bo‘lmadi. Boshqa formatdagi faylni sinab ko‘ring.');
        console.error(err)
    }
});

function drawWave() {
    const c = $('waveCanvas'),
        x = c.getContext('2d'),
        w = c.width,
        h = c.height;
    x.clearRect(0, 0, w, h);
    x.strokeStyle = '#25334c';
    x.lineWidth = 1;
    for (let y = 0; y <= h; y += h / 4) {
        x.beginPath();
        x.moveTo(0, y);
        x.lineTo(w, y);
        x.stroke()
    }
    const data = audioBuffer.getChannelData(0),
        step = Math.ceil(data.length / w),
        mid = h / 2;
    x.strokeStyle = '#8e80ff';
    x.lineWidth = 1.5;
    x.beginPath();
    for (let i = 0; i < w; i++) {
        let min = 1,
            max = -1;
        for (let j = 0; j < step; j++) {
            const v = data[i * step + j] || 0;
            min = Math.min(min, v);
            max = Math.max(max, v)
        }
        x.moveTo(i, mid + min * mid * .88);
        x.lineTo(i, mid + max * mid * .88)
    }
    x.stroke();
}

function stopSourceOnly() {
    if (sourceNode) {
        try { sourceNode.stop() } catch (e) {}
        sourceNode.disconnect();
        sourceNode = null;
    }
}

function stopAudio() {
    if (raf) cancelAnimationFrame(raf);
    stopSourceOnly();
    isPlaying = false;
    offset = 0;
    $('playAudio').textContent = '▶';
    $('currentTime').textContent = '00:00';
    $('seekAudio').value = 0;
}

function startPlayback() {
    if (!audioBuffer) return;
    initAudio();
    if (audioContext.state === 'suspended') audioContext.resume();
    setupGraph();
    sourceNode = audioContext.createBufferSource();
    sourceNode.buffer = audioBuffer;
    sourceNode.playbackRate.value = +$('speed').value / 100;
    sourceNode.connect(bassNode);
    sourceNode.onended = () => {
        if (isPlaying) {
            isPlaying = false;
            offset = 0;
            $('playAudio').textContent = '▶';
            $('seekAudio').value = 0;
            $('currentTime').textContent = '00:00';
            if (raf) cancelAnimationFrame(raf)
        }
    };
    startAt = audioContext.currentTime;
    sourceNode.start(0, offset);
    isPlaying = true;
    $('playAudio').textContent = 'Ⅱ';
    tick();
}

function tick() {
    if (!isPlaying) return;
    const elapsed = (audioContext.currentTime - startAt) * (+$('speed').value / 100),
        pos = Math.min(offset + elapsed, audioBuffer.duration);
    $('currentTime').textContent = fmt(pos);
    $('seekAudio').value = Math.round(pos / audioBuffer.duration * 1000);
    raf = requestAnimationFrame(tick);
}
$('playAudio').onclick = () => {
    if (!audioBuffer) return;
    if (isPlaying) {
        offset += (audioContext.currentTime - startAt) * (+$('speed').value / 100);
        stopSourceOnly();
        isPlaying = false;
        if (raf) cancelAnimationFrame(raf);
        $('playAudio').textContent = '▶'
    } else {
        if (offset >= audioBuffer.duration) offset = 0;
        startPlayback()
    }
};
$('stopAudio').onclick = stopAudio;
$('seekAudio').addEventListener('input', () => {
    if (!audioBuffer) return;
    const was = isPlaying;
    const pos = +$('seekAudio').value / 1000 * audioBuffer.duration;
    if (was) {
        stopSourceOnly();
        isPlaying = false;
        if (raf) cancelAnimationFrame(raf)
    }
    offset = pos;
    $('currentTime').textContent = fmt(pos);
    if (was) startPlayback()
});
$('resetAudio').onclick = () => {
    const vals = { volume: 100, speed: 100, bass: 0, treble: 0, lowpass: 20000, highpass: 20 };
    Object.entries(vals).forEach(([k, v]) => $(k).value = v);
    updateAudioLabels();
    applyAudioSettings()
};

function drawAnalyzer() {
    if (!audioBuffer) return;
    drawTimeChart();
    drawFreqChart();
}

function drawTimeChart() {
    const c = $('timeChart'),
        x = c.getContext('2d'),
        w = c.width,
        h = c.height,
        d = audioBuffer.getChannelData(0);
    x.clearRect(0, 0, w, h);
    drawGrid(x, w, h);
    x.strokeStyle = '#53d9c5';
    x.lineWidth = 1.4;
    x.beginPath();
    const count = Math.min(1400, d.length);
    for (let i = 0; i < count; i++) {
        const idx = Math.floor(i / count * d.length),
            px = i / count * w,
            py = h / 2 - d[idx] * h * .42;
        if (i === 0) x.moveTo(px, py);
        else x.lineTo(px, py)
    }
    x.stroke();
}

function drawFreqChart() {
    const c = $('freqChart'),
        x = c.getContext('2d'),
        w = c.width,
        h = c.height,
        d = audioBuffer.getChannelData(0);
    x.clearRect(0, 0, w, h);
    drawGrid(x, w, h);
    const n = 2048,
        step = Math.max(1, Math.floor(d.length / n)),
        vals = [];
    for (let k = 0; k < n / 2; k++) {
        let re = 0,
            im = 0;
        for (let j = 0; j < n; j++) {
            const v = d[j * step] || 0,
                ang = 2 * Math.PI * k * j / n;
            re += v * Math.cos(ang);
            im -= v * Math.sin(ang)
        }
        vals.push(Math.sqrt(re * re + im * im) / n)
    }
    const max = Math.max(...vals) || 1,
        bw = w / vals.length;
    x.fillStyle = '#897bff';
    for (let i = 0; i < vals.length; i++) {
        const bar = vals[i] / max * (h * .82);
        x.fillRect(i * bw, h - bar, bw * .8, bar)
    }
}

function drawGrid(x, w, h) {
    x.strokeStyle = '#24324b';
    x.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = i * h / 4;
        x.beginPath();
        x.moveTo(0, y);
        x.lineTo(w, y);
        x.stroke()
    }
    for (let i = 0; i <= 8; i++) {
        const xx = i * w / 8;
        x.beginPath();
        x.moveTo(xx, 0);
        x.lineTo(xx, h);
        x.stroke()
    }
}

function encodeWav(buffer, rateScale = 1) {
    const channels = buffer.numberOfChannels,
        rate = buffer.sampleRate,
        length = buffer.length,
        bytes = 44 + length * channels * 2,
        ab = new ArrayBuffer(bytes),
        v = new DataView(ab);

    function str(o, s) { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
    str(0, 'RIFF');
    v.setUint32(4, bytes - 8, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, channels, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * channels * 2, true);
    v.setUint16(32, channels * 2, true);
    v.setUint16(34, 16, true);
    str(36, 'data');
    v.setUint32(40, bytes - 44, true);
    let p = 44;
    for (let i = 0; i < length; i++)
        for (let c = 0; c < channels; c++) {
            let s = Math.max(-1, Math.min(1, buffer.getChannelData(c)[i]));
            v.setInt16(p, s < 0 ? s * 32768 : s * 32767, true);
            p += 2
        }
    return new Blob([ab], { type: 'audio/wav' });
}
$('exportAudio').onclick = async() => {
    if (!audioBuffer) return;
    const btn = $('exportAudio');
    btn.disabled = true;
    btn.textContent = 'Tayyorlanmoqda…';
    try {
        const channels = audioBuffer.numberOfChannels,
            off = new OfflineAudioContext(channels, audioBuffer.length, audioBuffer.sampleRate),
            src = off.createBufferSource(),
            g = off.createGain(),
            b = off.createBiquadFilter(),
            t = off.createBiquadFilter(),
            lp = off.createBiquadFilter(),
            hp = off.createBiquadFilter();
        src.buffer = audioBuffer;
        b.type = 'lowshelf';
        b.frequency.value = 200;
        b.gain.value = +$('bass').value;
        t.type = 'highshelf';
        t.frequency.value = 3000;
        t.gain.value = +$('treble').value;
        lp.type = 'lowpass';
        lp.frequency.value = +$('lowpass').value;
        hp.type = 'highpass';
        hp.frequency.value = +$('highpass').value;
        g.gain.value = +$('volume').value / 100;
        src.connect(b).connect(t).connect(lp).connect(hp).connect(g).connect(off.destination);
        src.start();
        const rendered = await off.startRendering();
        const blob = encodeWav(rendered);
        const url = URL.createObjectURL(blob),
            a = document.createElement('a');
        a.href = url;
        a.download = 'signallab-processed.wav';
        a.click();
        URL.revokeObjectURL(url)
    } catch (e) { alert('Eksport amalga oshmadi: ' + e.message) } finally {
        btn.disabled = false;
        btn.textContent = '↓ WAV eksport'
    }
};
updateImageLabels();
updateAudioLabels();