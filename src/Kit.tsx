import { useMemo } from "react";
import { family, ins, type Kit as Setup, type Hit } from "./model";
const layouts: Record<number, number[]> = {
  36: [310, 117, 76],
  49: [126, 68, 69],
  51: [483, 96, 83],
  57: [395, 49, 58],
  55: [215, 41, 42],
  52: [571, 161, 50],
  81: [49, 102, 39],
  48: [245, 102, 50],
  47: [362, 103, 55],
  45: [429, 154, 48],
  43: [438, 211, 66],
  41: [555, 220, 56],
  50: [176, 125, 43],
  42: [99, 197, 54],
  38: [211, 210, 63],
  56: [310, 40, 23],
  54: [48, 248, 29],
  76: [104, 260, 20],
  39: [340, 256, 25],
  75: [294, 253, 17],
};
function pad(k: number) {
  return family(k) === 1
    ? 38
    : family(k) === 3
      ? 42
      : [53, 59].includes(k)
        ? 51
        : k;
}
export function Kit({
  kit,
  hits,
  t,
  onPad,
  selected,
}: {
  kit: Setup;
  hits: Hit[];
  t: number;
  onPad: (k: number) => void;
  selected?: number;
}) {
  const active = new Map<number, Hit>();
  for (const h of hits)
    if (h.t <= t + 0.018 && h.t > t - 0.12) active.set(pad(h.k), h);
  const ids = useMemo(
    () =>
      Object.keys(layouts)
        .map(Number)
        .filter((k) => kit.pads.some((n) => pad(n) === k))
        .sort((a, b) =>
          a === 36 ? -1 : b === 36 ? 1 : layouts[a][1] - layouts[b][1],
        ),
    [kit],
  );
  const pulse = (k: number) => (active.get(k)?.v || 0) / 127;
  return (
    <svg
      className="kitSvg"
      viewBox="0 0 620 280"
      aria-label="Interactive drum kit viewed from the drummer's seat"
    >
      <defs>
        <linearGradient id="chrome" x2=".9" y2=".44">
          {[
            "#3a414a",
            "#c4ccd7",
            "#373e47",
            "#747d87",
            "#d7dbe2",
            "#545a60",
            "#282c30",
            "#858b97",
          ].map((c, i) => (
            <stop key={i} offset={i / 7} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id="shell">
          {[
            "#0f151e",
            "#596476",
            "#1c2633",
            "#0e121a",
            "#566172",
            "#10151c",
          ].map((c, i) => (
            <stop key={i} offset={i / 5} stopColor={c} />
          ))}
        </linearGradient>
        <radialGradient id="skin" cx=".38" cy=".32" r=".71">
          <stop stopColor="#727880" />
          <stop offset=".7" stopColor="#4b505a" />
          <stop offset="1" stopColor="#20252e" />
        </radialGradient>
        <radialGradient id="bronze" cx=".36" cy=".3" r=".76">
          <stop stopColor="#f2cf88" />
          <stop offset=".34" stopColor="#b38540" />
          <stop offset=".8" stopColor="#95713f" />
          <stop offset=".96" stopColor="#745028" />
          <stop offset="1" stopColor="#eac485" />
        </radialGradient>
        <radialGradient id="flash">
          <stop stopColor="#e6ff92" />
          <stop offset="1" stopColor="#c1ff39" stopOpacity=".15" />
        </radialGradient>
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".68"
            numOctaves="3"
            stitchTiles="stitch"
            result="noise"
          />
          <feComposite in="noise" in2="SourceGraphic" operator="in" />
        </filter>
        <filter id="shadow" x="-30%" y="-30%" width="170%" height="185%">
          <feDropShadow dx="0" dy="9" stdDeviation="7" floodOpacity=".65" />
        </filter>
      </defs>
      <g transform={kit.left ? "translate(620 0) scale(-1 1)" : ""}>
        {ids.map((k) => {
          const [x, y] = layouts[k];
          return (
            <g key={k} stroke="url(#chrome)" strokeWidth="5">
              <path d={"M310 172 L" + x + " " + y} />
              <path
                d={"M" + (x - 34) + " " + (y + 50) + " l34 -50 l36 53"}
                fill="none"
              />
            </g>
          );
        })}
        {[310, ...(kit.double ? [160] : [])].map((x) => (
          <g key={x} transform={"translate(" + x + " 215)"}>
            <rect
              x="-12"
              y="-25"
              width="24"
              height="69"
              rx="8"
              fill="url(#chrome)"
            />
            <rect
              x="-8"
              y="-21"
              width="16"
              height="60"
              rx="6"
              fill={pulse(36) ? "#ceff5b" : "#151a21"}
            />
            {[0, 8, 16, 24, 32, 40].map((i) => (
              <path
                key={i}
                d={"M-6 " + (i - 11) + "h12"}
                stroke="#58636c"
                strokeWidth="2"
              />
            ))}
          </g>
        ))}
        {ids.map((k) => {
          const [x, y, r] = layouts[k],
            c = family(k) >= 3,
            hit = active.get(k),
            hot = pulse(k),
            focus = pad(selected || -1) === k && selected !== undefined;
          const key = hit?.k || kit.pads.find((i) => pad(i) === k) || k;
          return (
            <g
              key={k}
              role="button"
              aria-label={"Select " + ins(key)[1]}
              onClick={() => onPad(key)}
              transform={"translate(" + x + " " + y + ")"}
              style={{ cursor: "pointer" }}
            >
              <title>{ins(key)[1]}</title>
              {k === 36 ? (
                <g filter="url(#shadow)">
                  <rect
                    x="-62"
                    y="-86"
                    width="124"
                    height="159"
                    rx="29"
                    fill="url(#shell)"
                    stroke="#abb0b8"
                    strokeWidth="4"
                  />
                  {[-73, 53].map((i) => (
                    <rect
                      key={i}
                      x="-63"
                      y={i}
                      width="126"
                      height="9"
                      rx="4"
                      fill="url(#chrome)"
                    />
                  ))}
                  <rect
                    x="-55"
                    y="-78"
                    width="110"
                    height="139"
                    rx="22"
                    fill="url(#flash)"
                    opacity={hot}
                  />
                </g>
              ) : (
                <g
                  transform={"scale(1 " + (c ? 0.76 : 0.83) + ")"}
                  filter="url(#shadow)"
                >
                  <circle
                    cy={c ? (key === 46 ? 12 : 4) : 12}
                    r={r}
                    fill={c ? "#63451d" : "url(#shell)"}
                    stroke={c ? "#af884b" : "#727d8b"}
                    strokeWidth="2"
                  />
                  <circle
                    r={r}
                    fill={c ? "url(#bronze)" : "url(#chrome)"}
                    stroke={c ? "#eacf96" : "#a4b0bb"}
                    strokeWidth=".75"
                  />
                  {c ? (
                    <>
                      {Array.from({ length: 42 }, (_, i) => (
                        <path
                          key={i}
                          d={
                            "M0 0 L" +
                            r +
                            " 0 A" +
                            r +
                            " " +
                            r +
                            " 0 0 1 " +
                            r * 0.989 +
                            " " +
                            r * 0.147 +
                            "Z"
                          }
                          fill={i % 11 < 5 ? "#ffebb2" : "#4d2d0b"}
                          opacity={0.055 + Math.abs(Math.sin(i * 0.6)) * 0.13}
                          transform={"rotate(" + (i * 360) / 42 + ")"}
                        />
                      ))}
                      {Array.from({ length: 28 }, (_, i) => (
                        <circle
                          r={r * (0.24 + i * 0.026)}
                          key={i}
                          stroke="#543005"
                          strokeWidth=".65"
                          opacity=".38"
                          fill="none"
                        />
                      ))}
                      <circle
                        r={r * 0.23}
                        fill="url(#bronze)"
                        stroke="#573918"
                        strokeWidth=".7"
                      />
                      <circle r="8" fill="#242023" />
                      <circle r="4" fill="url(#chrome)" />
                    </>
                  ) : (
                    <>
                      <circle
                        r={r - 5}
                        fill="url(#skin)"
                        stroke="#151921"
                        strokeWidth="3"
                      />
                      <circle
                        r={r - 10}
                        fill="none"
                        stroke="#b4bfca"
                        opacity=".32"
                      />
                      {Array.from({ length: 10 }, (_, i) => (
                        <g key={i} transform={"rotate(" + 36 * i + ")"}>
                          <rect
                            x="-4"
                            y={-r - 3}
                            width="8"
                            height="9"
                            rx="2"
                            fill="url(#chrome)"
                            stroke="#1a2028"
                          />
                          <circle cy={-r + 1} r="1.7" fill="#212635" />
                        </g>
                      ))}
                    </>
                  )}
                  <circle r={r - 6} filter="url(#grain)" opacity=".12" />
                  <circle
                    r={r - 2}
                    fill="url(#flash)"
                    fillOpacity={hot}
                    stroke="#c7ff54"
                    strokeOpacity={focus || hot ? 1 : 0}
                    strokeWidth={hot ? 5 : 2}
                  />
                </g>
              )}
              <g
                transform={
                  "translate(0 " +
                  (k === 36 ? 38 : c && r > 35 ? r * 0.39 : 0) +
                  ") scale(" +
                  (kit.left ? -1 : 1) +
                  " 1)"
                }
              >
                <rect
                  x="-16"
                  y="-10"
                  width="32"
                  height="20"
                  rx="6"
                  fill={hot ? "#cdff59" : "#101317c9"}
                />
                <text
                  y="4"
                  fontSize="11.5"
                  fontWeight="700"
                  textAnchor="middle"
                  fill={hot ? "#121511" : "white"}
                >
                  {ins(key)[2]}
                </text>
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
