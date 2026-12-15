// Real-Time 2D + 3D Interactive Simulation for CS2027 Student Online Lab Manual

(function () {
  let scene, camera, renderer, group;
  let mode = 'algo'; // 'algo' | 'pipeline'
  let algoType = 'sort'; // 'sort' | 'bsearch'
  let arr = [42, 15, 88, 7, 23, 61, 12];
  let trace = [];
  let traceIdx = 0;
  let timer = null;
  let offlineSim = false;
  let packets = [];

  function init3D() {
    const box = document.getElementById('manual-3d-stage');
    if (!box || typeof THREE === 'undefined') return false;
    if (renderer) return true;

    const w = box.clientWidth || 440;
    const h = box.clientHeight || 280;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d1a);

    camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 6.2, 11.2);
    camera.lookAt(0, 1.1, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    box.innerHTML = '';
    box.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dir = new THREE.DirectionalLight(0x93c5fd, 1.15);
    dir.position.set(5, 10, 7);
    scene.add(dir);
    scene.add(new THREE.GridHelper(16, 16, 0x3b82f6, 0x1e293b));

    group = new THREE.Group();
    scene.add(group);

    let t = 0;
    function loop() {
      requestAnimationFrame(loop);
      t += 0.01;
      camera.position.x = Math.sin(t * 0.45) * 1.1;
      camera.lookAt(0, 1.1, 0);

      // Animate pipeline packets if any
      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i];
        p.progress += 0.022;
        if (p.progress >= 1) {
          group.remove(p.mesh);
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
          packets.splice(i, 1);
        } else {
          p.mesh.position.lerpVectors(p.from, p.to, p.progress);
          p.mesh.position.y += Math.sin(p.progress * Math.PI) * 1.4;
        }
      }

      renderer.render(scene, camera);
    }
    loop();

    new ResizeObserver(() => {
      if (!renderer || !camera) return;
      const nw = box.clientWidth;
      const nh = box.clientHeight;
      if (nw > 20 && nh > 20) {
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    }).observe(box);

    return true;
  }

  function clearGroup() {
    if (!group) return;
    packets = [];
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    }
  }

  // --- Trace Builders ---
  function buildSortTrace(inputArr) {
    const a = inputArr.slice();
    const n = a.length;
    const frames = [{ list: a.slice(), i: -1, j: -1, minIdx: -1, node: 'start', msg: 'เริ่มต้น Selection Sort O(N²)' }];
    for (let i = 0; i < n - 1; i++) {
      let minIdx = i;
      frames.push({ list: a.slice(), i, j: -1, minIdx, node: 'outer', msg: `รอบ i=${i + 1}: ตั้ง minIdx = ${i + 1} (${a[minIdx]})` });
      for (let j = i + 1; j < n; j++) {
        frames.push({ list: a.slice(), i, j, minIdx, node: 'compare', msg: `เทียบ a[${j + 1}]=${a[j]} < a[${minIdx + 1}]=${a[minIdx]}` });
        if (a[j] < a[minIdx]) {
          minIdx = j;
          frames.push({ list: a.slice(), i, j, minIdx, node: 'update', msg: `พบค่าน้อยกว่า! อัปเดต minIdx = ${minIdx + 1} (${a[minIdx]})` });
        }
      }
      if (minIdx !== i) {
        const tmp = a[i];
        a[i] = a[minIdx];
        a[minIdx] = tmp;
        frames.push({ list: a.slice(), i, j: minIdx, minIdx, swap: true, node: 'swap', msg: `สลับตำแหน่ง ${i + 1} ↔ ${minIdx + 1}` });
      }
    }
    frames.push({ list: a.slice(), i: -1, j: -1, minIdx: -1, done: true, node: 'end', msg: `เรียงลำดับเสร็จสมบูรณ์: [${a.join(', ')}]` });
    return frames;
  }

  function buildBSearchTrace(inputArr) {
    const sorted = inputArr.slice().sort((x, y) => x - y);
    const target = sorted[Math.floor(sorted.length * 0.65)];
    const frames = [{ list: sorted, low: 0, high: sorted.length - 1, mid: -1, target, node: 'start', msg: `Binary Search หาค่า ${target} ใน [${sorted.join(', ')}]` }];
    let low = 0;
    let high = sorted.length - 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      frames.push({ list: sorted, low, high, mid, target, node: 'compare', msg: `low=${low + 1}, high=${high + 1} → mid=${mid + 1} (ค่า ${sorted[mid]})` });
      if (sorted[mid] === target) {
        frames.push({ list: sorted, low, high, mid, target, done: true, node: 'end', msg: `พบเป้าหมาย ${target} ที่ตำแหน่ง ${mid + 1}!` });
        break;
      } else if (sorted[mid] < target) {
        low = mid + 1;
        frames.push({ list: sorted, low, high, mid, target, node: 'update', msg: `${sorted[mid]} < ${target} → เลื่อน low = ${low + 1}` });
      } else {
        high = mid - 1;
        frames.push({ list: sorted, low, high, mid, target, node: 'swap', msg: `${sorted[mid]} > ${target} → เลื่อน high = ${high + 1}` });
      }
    }
    return frames;
  }

  // --- Render 2D SVG Flowchart + 2D Canvas Bars + 3D Stage ---
  function renderAlgoFrame(frame) {
    if (!frame) return;
    document.getElementById('sim-status-text').textContent = frame.msg;

    // 1. Highlight 2D Flowchart Nodes
    document.querySelectorAll('.fc-node').forEach((el) => {
      el.classList.toggle('active', el.dataset.node === frame.node);
    });

    // 2. Render 2D Canvas Array View
    const cv = document.getElementById('manual-2d-canvas');
    if (cv) {
      const ctx = cv.getContext('2d');
      const W = cv.width;
      const H = cv.height;
      ctx.clearRect(0, 0, W, H);
      const list = frame.list || [];
      const maxAbs = Math.max(10, ...list.map((v) => Math.abs(v)));
      const bw = Math.min(44, (W - 30) / Math.max(1, list.length) - 6);
      const startX = (W - list.length * (bw + 6)) / 2;

      list.forEach((val, idx) => {
        const bh = Math.max(16, (Math.abs(val) / maxAbs) * (H - 42));
        const x = startX + idx * (bw + 6);
        const y = H - 22 - bh;
        let fill = '#3b82f6';
        if (frame.done) fill = '#10b981';
        else if (algoType === 'sort') {
          if (frame.swap && (idx === frame.i || idx === frame.j)) fill = '#f59e0b';
          else if (idx === frame.minIdx) fill = '#ec4899';
          else if (idx === frame.j || idx === frame.i) fill = '#38bdf8';
        } else {
          if (idx === frame.mid) fill = '#f59e0b';
          else if (idx >= frame.low && idx <= frame.high) fill = '#38bdf8';
          else fill = '#334155';
        }
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, 5);
        ctx.fill();

        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(val), x + bw / 2, H - 6);
      });
    }

    // 3. Render 3D Three.js Stage
    if (!init3D()) return;
    clearGroup();
    const list = frame.list || [];
    const maxAbs = Math.max(10, ...list.map((v) => Math.abs(v)));
    const span = Math.min(9.5, list.length * 1.15);
    const stepX = span / Math.max(1, list.length);
    const barW = Math.max(0.32, stepX * 0.7);

    list.forEach((val, idx) => {
      const h = Math.max(0.35, (Math.abs(val) / maxAbs) * 3.8);
      let color = 0x3b82f6;
      let lift = 0;
      if (frame.done) color = 0x10b981;
      else if (algoType === 'sort') {
        if (frame.swap && (idx === frame.i || idx === frame.j)) { color = 0xf59e0b; lift = 0.35; }
        else if (idx === frame.minIdx) { color = 0xec4899; lift = 0.25; }
        else if (idx === frame.j || idx === frame.i) { color = 0x38bdf8; lift = 0.2; }
      } else {
        if (idx === frame.mid) { color = 0xf59e0b; lift = 0.35; }
        else if (idx >= frame.low && idx <= frame.high) color = 0x38bdf8;
        else color = 0x334155;
      }

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(barW, h, barW),
        new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.25 })
      );
      mesh.position.set(-span / 2 + stepX * (idx + 0.5), h / 2 + lift, 0);
      group.add(mesh);
    });
  }

  // --- Mode 2: 3D Dual-Sync Cloud Pipeline ---
  function renderPipelineScene() {
    if (!init3D()) return;
    clearGroup();

    const nodes = [
      { x: -3.8, color: 0x38bdf8, label: 'Student' },
      { x: -1.2, color: 0x8b5cf6, label: 'Queue' },
      { x: 1.4, color: 0x10b981, label: 'GSheets' },
      { x: 3.9, color: 0xf59e0b, label: 'Drive JSON' }
    ];
    nodes.forEach((n) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.3, 1.3),
        new THREE.MeshStandardMaterial({ color: n.color, roughness: 0.3, metalness: 0.3 })
      );
      box.position.set(n.x, 0.9, 0);
      group.add(box);
    });
    document.getElementById('sim-status-text').textContent = offlineSim
      ? 'โหมดออฟไลน์: ข้อมูลถูกพักไว้ใน localStorage Queue'
      : 'โหมดออนไลน์: พร้อมส่งข้อมูลเข้า Google Sheets + Drive JSON';
  }

  function spawnPacket(fromX, toX, color) {
    if (!group) return;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 16),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7 })
    );
    const from = new THREE.Vector3(fromX, 1.2, 0);
    const to = new THREE.Vector3(toX, 1.2, 0);
    mesh.position.copy(from);
    group.add(mesh);
    packets.push({ mesh, from, to, progress: 0 });
  }

  function rebuildTrace() {
    if (timer) { clearInterval(timer); timer = null; }
    trace = algoType === 'sort' ? buildSortTrace(arr) : buildBSearchTrace(arr);
    traceIdx = 0;
    renderAlgoFrame(trace[0]);
  }

  document.addEventListener('DOMContentLoaded', () => {
    rebuildTrace();

    document.getElementById('sim-mode-algo')?.addEventListener('click', () => {
      mode = 'algo';
      document.getElementById('sim-algo-controls').style.display = 'flex';
      document.getElementById('sim-pipe-controls').style.display = 'none';
      document.getElementById('sim-2d-panel').style.display = 'block';
      rebuildTrace();
    });

    document.getElementById('sim-mode-pipe')?.addEventListener('click', () => {
      mode = 'pipeline';
      if (timer) { clearInterval(timer); timer = null; }
      document.getElementById('sim-algo-controls').style.display = 'none';
      document.getElementById('sim-pipe-controls').style.display = 'flex';
      document.getElementById('sim-2d-panel').style.display = 'none';
      renderPipelineScene();
    });

    document.getElementById('sim-algo-select')?.addEventListener('change', (e) => {
      algoType = e.target.value;
      rebuildTrace();
    });

    document.getElementById('sim-randomize')?.addEventListener('click', () => {
      arr = Array.from({ length: 7 }, () => Math.floor(Math.random() * 85) + 5);
      rebuildTrace();
    });

    document.getElementById('sim-play')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; return; }
      if (traceIdx >= trace.length - 1) traceIdx = 0;
      timer = setInterval(() => {
        traceIdx++;
        if (traceIdx >= trace.length) {
          clearInterval(timer);
          timer = null;
          return;
        }
        renderAlgoFrame(trace[traceIdx]);
      }, 480);
    });

    document.getElementById('sim-step')?.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; }
      if (traceIdx < trace.length - 1) traceIdx++;
      renderAlgoFrame(trace[traceIdx]);
    });

    document.getElementById('sim-send-packet')?.addEventListener('click', () => {
      spawnPacket(-3.8, -1.2, 0x38bdf8);
      if (!offlineSim) {
        setTimeout(() => spawnPacket(-1.2, 1.4, 0x10b981), 350);
        setTimeout(() => spawnPacket(1.4, 3.9, 0xf59e0b), 700);
        document.getElementById('sim-status-text').textContent = '✅ ส่งข้อมูล: Student → Queue → Google Sheets → Drive JSON สำเร็จ!';
      } else {
        document.getElementById('sim-status-text').textContent = '⏸ ออฟไลน์: บันทึกลง localStorage Queue แล้ว (รอเน็ตกลับมา)';
      }
    });

    document.getElementById('sim-toggle-offline')?.addEventListener('click', (e) => {
      offlineSim = !offlineSim;
      e.target.textContent = offlineSim ? '🌐 กลับมาออนไลน์ (Auto-Flush)' : '🔌 จำลองเน็ตหลุด (Offline)';
      if (!offlineSim) {
        spawnPacket(-1.2, 1.4, 0x10b981);
        setTimeout(() => spawnPacket(1.4, 3.9, 0xf59e0b), 350);
        document.getElementById('sim-status-text').textContent = '🔄 ออนไลน์แล้ว: Auto-Flush คิวขึ้น Google Sheets + Drive JSON อัตโนมัติ!';
      } else {
        document.getElementById('sim-status-text').textContent = '🔌 สถานะออฟไลน์: ข้อมูลใหม่จะถูกเก็บในคิวชั่วคราว';
      }
    });
  });
})();
