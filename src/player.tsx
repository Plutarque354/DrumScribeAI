import { useState, useEffect, useRef, useMemo, memo } from "react";
import {
  base,
  clamp,
  family,
  type Bar,
  type Media,
  type Project,
  stamp,
} from "./model";
import {
  SkipBack,
  StepBack,
  StepForward,
  Play,
  Pause,
  Repeat,
  Volume2,
  Maximize,
  SlidersHorizontal,
} from "lucide-react";
import { decode } from "./library";
import { arrange } from "./rhythm";
const samples = [
  [1.09, 0.2],
  [0.52, 0.21],
  [17.39, 0.132],
  [0.24, 0.18],
  [18.25, 0.75],
  [0.245, 0.058],
];
const labels = ["Original", "Drums", "Backing", "Score", "Click"];
let take: Promise<AudioBuffer> | undefined;
function library() {
  return (take ??= fetch(base() + "studio-take.mp3")
    .then((r) => r.blob())
    .then(decode));
}
export function useClock(
  p: Project,
  m: Media,
  bs: Bar[],
  error: (e: string) => void,
) {
  const main = useRef<HTMLAudioElement>(null),
    vid = useRef<HTMLVideoElement>(null),
    dr = useRef<HTMLAudioElement>(null),
    bk = useRef<HTMLAudioElement>(null),
    yt = useRef<any>(null);
  const ctx = useRef<AudioContext | null>(null),
    bank = useRef<AudioBuffer | undefined>(undefined),
    playing = useRef<AudioBufferSourceNode[]>([]);
  const [t, time] = useState(p.position || 0),
    [on, go] = useState(false),
    [rate, speed] = useState(p.practice?.rate ?? 1),
    [mix, vol] = useState(p.practice?.mix ?? [0.85, 0, 0, 0, 0]),
    [loop, loopSet] = useState(p.practice?.loop ?? false),
    [a, setA] = useState(p.practice?.a ?? 0),
    [b, setB] = useState(p.practice?.b ?? p.duration);
  const [yReady, yTick] = useState(0);
  const paths = useMemo(
    () =>
      [m.converted || m.file, m.drums, m.backing, p.video ? m.file : null].map(
        (x) => (x ? URL.createObjectURL(x) : undefined),
      ),
    [m, p.video],
  );
  const display = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const a = main.current!;
    a.currentTime = p.position || 0;
    return () => {
      a.pause();
      ctx.current?.close();
      paths.forEach((u) => u && URL.revokeObjectURL(u));
    };
  }, [paths]);
  const stopSamples = () => {
    for (const n of playing.current) n.stop();
    playing.current = [];
  };
  const playSample = (id: number, v: number, delay: number) => {
    if (!bank.current || !ctx.current) return;
    const c = ctx.current,
      src = c.createBufferSource(),
      gain = c.createGain();
    const [at, len] = samples[id],
      start = c.currentTime + delay;
    src.buffer = bank.current;
    src.connect(gain);
    gain.connect(c.destination);
    gain.gain.setValueAtTime(v, start);
    gain.gain.setValueAtTime(v, start + len * 0.8);
    gain.gain.linearRampToValueAtTime(0, start + len);
    src.start(start, at, len);
    playing.current.push(src);
    src.onended = () =>
      (playing.current = playing.current.filter((x) => x !== src));
  };
  const prepare = () => {
    ctx.current ??= new AudioContext();
    ctx.current.resume();
    return library()
      .then((x) => (bank.current = x))
      .catch(() => error("The practice samples did not load."));
  };
  const audition = (k: number) =>
    prepare().then(() => playSample(family(k), 0.86, 0));
  const seek = (x: number) => {
    const t = clamp(x, 0, p.duration);
    if (main.current) main.current.currentTime = t;
    if (yt.current?.seekTo) yt.current.seekTo(Math.max(0, t + p.offset), true);
    time(t);
    stopSamples();
    reset.current = t - 0.025;
  };
  const reset = useRef(t - 0.025);
  const toggle = () => {
    if (on) {
      main.current?.pause();
      go(false);
      return;
    }
    if (t >= p.duration - 0.02 || (loop && (t >= b || t < a)))
      seek(loop ? a : 0);
    prepare();
    main.current?.play().catch(() => {
      error(
        "Playback failed. Check the audio codec and try converting with the engine.",
      );
      go(false);
    });
  };
  const beats = useMemo(
    () =>
      bs.flatMap((bar) =>
        Array.from(
          { length: bar.n },
          (_, i) => bar.start + (((60 / bar.bpm) * 4) / bar.d) * i,
        ),
      ),
    [bs],
  );
  const events = useMemo(
    () =>
      arrange(bs, p.hits)
        .flatMap((voices, i) =>
          voices.flat().flatMap((c) => {
            const b = bs[i],
              t = Math.max(0, b.start + c.cell * b.unit);
            const spacing = Math.min(0.035, b.unit / (c.grace.length + 1));
            const first = Math.max(0, t - spacing * c.grace.length);
            return [
              ...c.grace.map((h, j) => ({ ...h, qt: first + spacing * j })),
              ...c.notes.map((h) => ({
                ...h,
                qt: first + spacing * c.grace.length,
              })),
            ];
          }),
        )
        .sort((x, y) => x.qt - y.qt),
    [bs, p.hits],
  );
  useEffect(() => {
    if (!p.youtube) return;
    const win = window as any;
    let disposed = false;
    function setup() {
      if (disposed || !document.getElementById("yt-embed")) return;
      yt.current = new win.YT.Player("yt-embed", {
        videoId: p.youtube,
        host: "https://www.youtube-nocookie.com",
        playerVars: { playsinline: 1, controls: 1, origin: location.origin },
        events: {
          onReady: (e: any) => {
            e.target.mute();
            yTick((n) => n + 1);
          },
          onError: () =>
            error(
              "YouTube has restricted this video. Your uploaded audio remains playable.",
            ),
        },
      });
    }
    if (win.YT?.Player) setup();
    else {
      win.onYouTubeIframeAPIReady = setup;
      if (!document.querySelector('script[src*="iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        document.head.append(s);
      }
    }
    return () => {
      disposed = true;
      yt.current?.destroy?.();
      yt.current = null;
    };
  }, [p.youtube]);
  useEffect(() => {
    const el = main.current!;
    if (!el) return;
    const others = [dr.current, bk.current, vid.current];
    for (const [i, v] of [el, ...others].entries()) {
      if (!v) continue;
      v.playbackRate = rate;
      v.preservesPitch = true;
      if (i < 3) v.volume = mix[i];
      if (i > 0) {
        v.currentTime = el.currentTime;
        if (on) v.play().catch(() => {});
        else v.pause();
      }
    }
    if (yt.current?.mute) {
      const y = yt.current;
      y.mute();
      y.seekTo(Math.max(0, el.currentTime + p.offset), true);
      y.setPlaybackRate(rate);
      if (on) y.playVideo();
      else y.pauseVideo();
    }
    reset.current = el.currentTime - 0.02;
    let rid = 0,
      lastY = 0;
    function update() {
      const now = el.currentTime;
      if (loop && now >= b) {
        seek(a);
        el.play().catch(() => {});
        rid = requestAnimationFrame(update);
        return;
      }
      time(now);
      for (const v of others)
        if (
          v &&
          Math.abs(v.currentTime - now) > (v === vid.current ? 0.095 : 0.045)
        )
          v.currentTime = now;
      if (yt.current?.getCurrentTime && performance.now() - lastY > 850) {
        const y = yt.current;
        lastY = performance.now();
        if (Math.abs(y.getCurrentTime() - now - p.offset) > 0.32)
          y.seekTo(Math.max(0, now + p.offset), true);
      }
      const until = Math.min(now + rate * 0.085, loop ? b : Infinity);
      if (bank.current && (mix[3] || mix[4])) {
        if (mix[3])
          for (const h of events)
            if (h.qt >= reset.current && h.qt < until && h.qt >= now - 0.038)
              playSample(
                family(h.k),
                (mix[3] * h.v) / 115,
                Math.max(0, (h.qt - now) / rate),
              );
        if (mix[4])
          for (const x of beats)
            if (x >= reset.current && x < until && x >= now - 0.038)
              playSample(5, mix[4] * 2, Math.max(0, (x - now) / rate));
        reset.current = until;
      }
      rid = requestAnimationFrame(update);
    }
    if (on) update();
    return () => {
      cancelAnimationFrame(rid);
      stopSamples();
    };
  }, [rate, on, mix, a, b, loop, events, beats, p.offset, yReady]);
  useEffect(() => {
    if (on) return;
    for (const v of [dr.current, bk.current, vid.current])
      if (v && Math.abs(v.currentTime - t) > 0.015) v.currentTime = t;
  }, [t, on]);
  const [vidFail, fail] = useState(false);
  const video = (
    <div className="screen" ref={display}>
      <audio
        ref={main}
        src={paths[0]}
        onPlay={() => go(true)}
        onPause={() => go(false)}
        onEnded={() => {
          if (loop) {
            seek(a);
            main.current?.play();
          } else {
            time(p.duration);
            go(false);
          }
        }}
      />
      {paths[1] && <audio ref={dr} src={paths[1]} />}
      {paths[2] && <audio ref={bk} src={paths[2]} />}
      {p.youtube ? (
        <div className="embed">
          <div id="yt-embed" />
        </div>
      ) : p.video && !vidFail ? (
        <video
          ref={vid}
          src={paths[3]}
          onError={() => fail(true)}
          muted
          playsInline
          onClick={toggle}
        />
      ) : (
        <button
          className="cover"
          onClick={toggle}
          title={on ? "Pause" : "Play"}
        >
          <img src={p.cover || base() + "session.webp"} />
          <span className="fileType">
            {vidFail
              ? "Audio only · video codec unavailable"
              : p.source.split(".").pop()?.toUpperCase() + "   /   AUDIO"}
          </span>
          {!on && (
            <span className="bigPlay">
              <Play size={24} fill="currentColor" />
            </span>
          )}
        </button>
      )}
      {!p.youtube && (
        <button
          className="fullscreen"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : display.current?.requestFullscreen()
          }
          title="Fullscreen"
        >
          <Maximize />
        </button>
      )}
    </div>
  );
  return {
    t,
    on,
    toggle,
    seek,
    a,
    b,
    setA,
    setB,
    loop,
    loopSet,
    rate,
    speed,
    mix,
    vol,
    video,
    audition,
    stop: () => main.current?.pause(),
  };
}
export type Clock = ReturnType<typeof useClock>;
const Wave = memo(({ wave }: { wave: number[] }) => (
  <svg viewBox="0 0 1400 60" preserveAspectRatio="none">
    <path
      d={wave
        .map(
          (v, i) =>
            "M" +
            2 * i +
            " " +
            (30 - 29 * Math.sqrt(v)) +
            "v" +
            Math.max(1.5, 58 * Math.sqrt(v)),
        )
        .join("")}
      stroke="currentColor"
      strokeWidth="1.45"
    />
  </svg>
));
export function Transport({ c, p, bar }: { c: Clock; p: Project; bar: Bar }) {
  const [show, set] = useState(false),
    pct = (c.t / p.duration) * 100;
  const setV = (i: number, v: number) =>
    c.vol(c.mix.map((x, j) => (i === j ? v : x)));
  return (
    <div className="transport">
      <div className="waveform">
        <Wave wave={p.wave} />
        <div style={{ clipPath: "inset(0 " + (100 - pct) + "% 0 0)" }}>
          <Wave wave={p.wave} />
        </div>
        {c.loop && (
          <b
            style={{
              left: (c.a / p.duration) * 100 + "%",
              width: ((c.b - c.a) / p.duration) * 100 + "%",
            }}
          />
        )}
        <i style={{ left: pct + "%" }} />
        <input
          type="range"
          min="0"
          max={p.duration}
          value={c.t}
          step=".001"
          aria-label="Scrub recording"
          onChange={(e) => c.seek(+e.target.value)}
        />
      </div>
      <div className="row playrow">
        <button title="Back to start" onClick={() => c.seek(0)}>
          <SkipBack />
        </button>
        <button title="Previous frame" onClick={() => c.seek(c.t - 1 / 30)}>
          <StepBack />
        </button>
        <button
          className="play primary"
          title={c.on ? "Pause (Space)" : "Play (Space)"}
          onClick={c.toggle}
        >
          {c.on ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button title="Next frame" onClick={() => c.seek(c.t + 1 / 30)}>
          <StepForward />
        </button>
        <span className="clock">
          {stamp(c.t)}
          <small> / {stamp(p.duration)}</small>
        </span>
        <span className="marker">
          Bar {bar.bar} · Beat{" "}
          {Math.min(
            bar.n,
            1 + Math.floor(((((c.t - bar.start) * bar.bpm) / 60) * bar.d) / 4),
          )}
        </span>
        <span className="spacer" />
        <div className="seg">
          <button
            title={"Set loop start · " + stamp(c.a)}
            onClick={() => {
              c.setA(Math.min(c.t, p.duration - 0.12));
              if (c.b <= c.t + 0.1) c.setB(p.duration);
            }}
          >
            A
          </button>
          <button
            title="Toggle A/B loop"
            className={c.loop ? "active" : ""}
            onClick={() => c.loopSet(!c.loop)}
          >
            <Repeat />
          </button>
          <button
            title={"Set loop end · " + stamp(c.b)}
            onClick={() => {
              if (c.t > c.a + 0.1) {
                c.setB(c.t);
                c.loopSet(true);
              }
            }}
          >
            B
          </button>
        </div>
        <select
          value={c.rate}
          aria-label="Playback speed"
          onChange={(e) => c.speed(+e.target.value)}
        >
          {[0.25, 0.5, 0.75, 1, 1.25, 1.5].map((n) => (
            <option value={n} key={n}>
              {n}×
            </option>
          ))}
        </select>
        <Volume2 />
        <input
          type="range"
          aria-label="Original volume"
          className="vol"
          value={c.mix[0]}
          min="0"
          max="1"
          step=".01"
          onChange={(e) => setV(0, +e.target.value)}
        />
        <button
          className={"outline " + (show ? "active" : "")}
          onClick={() => set(!show)}
        >
          <SlidersHorizontal />
          Mixer
        </button>
      </div>
      {show && (
        <div className="mixer">
          {labels.map((l, i) => (
            <label key={l}>
              {l}
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                disabled={!p.stems && (i === 1 || i === 2)}
                value={c.mix[i]}
                onChange={(e) => setV(i, +e.target.value)}
              />
              <button
                disabled={!p.stems && (i === 1 || i === 2)}
                onClick={() => c.vol(c.mix.map((_, j) => (j === i ? 0.86 : 0)))}
              >
                Solo
              </button>
            </label>
          ))}
          {!p.stems && <small>Enable separation on import to mix stems.</small>}
        </div>
      )}
    </div>
  );
}
