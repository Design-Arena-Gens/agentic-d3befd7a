import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import dynamic from "next/dynamic";

const isClient = typeof window !== "undefined";

export default function Home() {
  const mountRef = useRef(null);
  const [started, setStarted] = useState(false);
  const [recording, setRecording] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState("");
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const canvasRef = useRef(null);
  const audioCtxRef = useRef(null);
  const masterGainRef = useRef(null);
  const musicNodeRef = useRef(null);

  // Basic ambient music via WebAudio (no external assets)
  function setupAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const master = audioCtx.createGain();
    master.gain.value = 0.4;
    master.connect(audioCtx.destination);
    masterGainRef.current = master;

    // Simple pad using detuned oscillators
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    const reverb = audioCtx.createConvolver();

    // Tiny impulse response for reverb-ish feel
    const irBuffer = audioCtx.createBuffer(2, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2) * 0.3;
      }
    }
    reverb.buffer = irBuffer;

    osc1.type = "sawtooth";
    osc2.type = "triangle";
    osc1.frequency.value = 196; // G3
    osc2.frequency.value = 293.66; // D4
    osc2.detune.value = -7;

    const gain1 = audioCtx.createGain();
    const gain2 = audioCtx.createGain();
    gain1.gain.value = 0.08;
    gain2.gain.value = 0.06;

    osc1.connect(gain1).connect(filter).connect(reverb).connect(master);
    osc2.connect(gain2).connect(filter).connect(reverb).connect(master);

    osc1.start();
    osc2.start();

    musicNodeRef.current = { osc1, osc2, filter, reverb, gain1, gain2 };
  }

  // Speech synthesis for bilingual voice-over
  function speakNarration() {
    const text = "???????! ?????? ?? Excel Service Hub ??? ? ???? ?? ???? ?? ?? ?? ???? ?? ????????? Here, we make data work smarter for you! Our team specializes in Data Entry, Data Validation, ?? Bulk Data Import into Google Sheets ? fast, secure, and accurate. From small businesses to large enterprises ? Excel Service Hub ensures your data stays clean, organized, and ready to use. Because here, Your Data is Our Responsibility! If you?re looking for reliable data management ? choose Excel Service Hub and experience professional excellence today.";
    const utter = new SpeechSynthesisUtterance(text);
    // Try to pick a Hindi or English-India voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => /hi|India/i.test(v.lang) || /Hindi/i.test(v.name));
    if (preferred) utter.voice = preferred;
    utter.rate = 0.95;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  }

  useEffect(() => {
    if (!isClient || !mountRef.current) return;

    const container = mountRef.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1116);

    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
    camera.position.set(0, 1.6, 6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(1280, 720);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    canvasRef.current = renderer.domElement;

    // Lighting
    const hemi = new THREE.HemisphereLight(0xbccad6, 0x202020, 1.1);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(3, 5, 2);
    scene.add(dir);

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshStandardMaterial({ color: 0x0f1720, metalness: 0.1, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    scene.add(floor);

    // Desks and monitors
    const desks = new THREE.Group();
    scene.add(desks);

    function createMonitorTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 320;
      const g = c.getContext("2d");
      // Background
      g.fillStyle = "#0b1220";
      g.fillRect(0, 0, c.width, c.height);
      // Title bar
      g.fillStyle = "#0ea5e9";
      g.fillRect(0, 0, c.width, 36);
      g.fillStyle = "#e2e8f0";
      g.font = "bold 22px Inter, system-ui, sans-serif";
      g.fillText("Excel Service Hub ? Dashboard", 16, 26);
      // Grid bars
      const colors = ["#22c55e", "#f59e0b", "#ef4444"]; // green/yellow/red
      for (let i = 0; i < 10; i++) {
        const h = Math.random() * 180 + 40;
        const x = 40 + i * 42;
        const color = colors[i % colors.length];
        g.fillStyle = color;
        g.fillRect(x, c.height - 40 - h, 28, h);
      }
      // KPI labels
      g.fillStyle = "#94a3b8";
      g.font = "16px Inter, system-ui, sans-serif";
      g.fillText("Validated", 360, 80);
      g.fillText("Pending", 360, 120);
      g.fillText("Errors", 360, 160);
      g.fillStyle = "#22c55e"; g.fillText("98.7%", 460, 80);
      g.fillStyle = "#f59e0b"; g.fillText("1.1%", 460, 120);
      g.fillStyle = "#ef4444"; g.fillText("0.2%", 460, 160);
      return new THREE.CanvasTexture(c);
    }

    function createWorkstation(x, z, angle = 0) {
      const group = new THREE.Group();

      // Desk
      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.1, 1.0),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.2, roughness: 0.8 })
      );
      desk.position.set(0, 0.75, 0);
      group.add(desk);

      // Screen
      const tex = createMonitorTexture();
      tex.anisotropy = 8;
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 1.0),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      screen.position.set(0, 1.5, -0.05);
      group.add(screen);

      // Stand
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.7, 22),
        new THREE.MeshStandardMaterial({ color: 0x6b7280 })
      );
      stand.position.set(0, 1.1, 0.1);
      group.add(stand);

      group.position.set(x, 0, z);
      group.rotation.y = angle;
      return group;
    }

    const rows = 2, cols = 4, spacingX = 3.0, spacingZ = 2.4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * spacingX;
        const z = (r - (rows - 1) / 2) * spacingZ;
        desks.add(createWorkstation(x, z, (Math.random() - 0.5) * 0.3));
      }
    }

    // Subtle moving point lights to simulate activity
    const movers = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.PointLight(0x22c55e, 0.6, 6);
      p.position.set(Math.random() * 6 - 3, 1 + Math.random() * 2, Math.random() * 4 - 2);
      scene.add(p);
      movers.push({ light: p, sp: Math.random() * 0.6 + 0.2, off: Math.random() * Math.PI * 2 });
    }

    let t = 0;
    const clock = new THREE.Clock();

    function animate() {
      const dt = clock.getDelta();
      t += dt;

      // Cinematic camera dolly and slight orbit
      const radius = 6.5;
      const speed = 0.25; // rotations per 10s-ish
      const ang = t * speed;
      camera.position.x = Math.cos(ang) * radius;
      camera.position.z = Math.sin(ang) * radius * 0.7;
      camera.position.y = 1.7 + Math.sin(t * 0.3) * 0.2;
      camera.lookAt(0, 1.2, 0);

      movers.forEach((m, i) => {
        m.light.intensity = 0.4 + Math.sin(t * m.sp + m.off) * 0.3;
        m.light.color.setHSL((0.33 + 0.08 * Math.sin(t * 0.2 + i)) % 1, 0.6, 0.5);
      });

      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    }

    animate();

    function onResize() {
      const w = container.clientWidth || 1280;
      const h = Math.round(w * 9 / 16);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    window.addEventListener("resize", onResize);
    onResize();

    return () => {
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      container.innerHTML = "";
    };
  }, []);

  function startExperience() {
    if (!started) {
      setupAudio();
      speakNarration();
      setStarted(true);
      // Fade-in
      if (masterGainRef.current) {
        const g = masterGainRef.current.gain;
        try {
          g.cancelScheduledValues(0);
          g.setValueAtTime(g.value, audioCtxRef.current.currentTime);
          g.linearRampToValueAtTime(0.5, audioCtxRef.current.currentTime + 3);
        } catch {}
      }
    }
  }

  function startRecording() {
    if (!canvasRef.current) return;
    const videoStream = canvasRef.current.captureStream(30);

    // Capture WebAudio music via MediaStreamDestination
    let audioTracks = [];
    if (audioCtxRef.current) {
      const dest = audioCtxRef.current.createMediaStreamDestination();
      masterGainRef.current.disconnect();
      masterGainRef.current.connect(dest);
      masterGainRef.current.connect(audioCtxRef.current.destination);
      audioTracks = dest.stream.getAudioTracks();
    }

    const combined = new MediaStream([...videoStream.getVideoTracks(), ...audioTracks]);
    recordedChunksRef.current = [];
    const rec = new MediaRecorder(combined, { mimeType: "video/webm; codecs=vp9,opus" });
    mediaRecorderRef.current = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setRecording(false);
    };
    rec.start();
    setRecording(true);
  }

  function stopRecording() {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
    }
  }

  return (
    <div className="container">
      <div className="hero">
        <h1>Excel Service Hub ? Cinematic Promo</h1>
        <p>Modern data solutions: Entry ? Validation ? Bulk Import</p>
      </div>
      <div ref={mountRef} className="stage" />
      <div className="controls">
        {!started && (
          <button className="primary" onClick={startExperience}>Start Experience</button>
        )}
        {started && !recording && (
          <button onClick={startRecording}>Record WebM</button>
        )}
        {recording && (
          <button className="danger" onClick={stopRecording}>Stop Recording</button>
        )}
        {downloadUrl && (
          <a className="download" href={downloadUrl} download="excel-service-hub-promo.webm">Download Video</a>
        )}
      </div>
      <footer>
        Your Data is Our Responsibility ? Excel Service Hub
      </footer>
      <style jsx>{`
        .container { min-height: 100vh; background: radial-gradient(1200px 600px at 50% -20%, #0b1220, #06090f); color: #e5e7eb; display: flex; flex-direction: column; align-items: center; padding: 24px; }
        .hero { text-align: center; margin-bottom: 16px; }
        h1 { font-size: 28px; margin: 0 0 6px; letter-spacing: 0.5px; }
        p { margin: 0; color: #94a3b8; }
        .stage { width: 100%; max-width: 1280px; aspect-ratio: 16/9; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.06); }
        .controls { margin-top: 14px; display: flex; gap: 10px; }
        button, .download { background: #111827; color: #e5e7eb; border: 1px solid #1f2937; padding: 10px 14px; border-radius: 8px; cursor: pointer; text-decoration: none; }
        .primary { background: #0ea5e9; border-color: #0ea5e9; color: #081016; font-weight: 600; }
        .danger { background: #ef4444; border-color: #ef4444; color: #081016; font-weight: 600; }
        .download { background: #22c55e; border-color: #22c55e; color: #081016; font-weight: 600; }
        footer { margin-top: 18px; color: #64748b; font-size: 12px; }
        @media (max-width: 920px) { h1 { font-size: 22px; } }
      `}</style>
    </div>
  );
}
