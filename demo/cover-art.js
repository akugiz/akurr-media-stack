/* Original, offline alternate covers for the sample dashboard only. */
export function demoCoverArt(title) {
  const name = String(title || "Cinema").trim().replace(/[\u0000-\u001f]/g, " ").slice(0, 72);
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const xml = value => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join("");
  const palettes = {
    dune:          "952e27 ffaa46 401622 fff0b2 DUNE|PART_TWO",
    interstellar:  "101428 457a90 080f1e ffcfa0 INTERSTELLAR",
    thewildrobot:  "285e66 f8c469 052f33 fff7b5 THE_WILD|ROBOT",
    parasite:      "49867a d3df9e 102329 fbd88b PARASITE",
    themartian:    "36132a db4824 270e1b ffbb70 THE|MARTIAN",
    oppenheimer:   "210e17 932215 160e16 ffaf35 OPPENHEIMER",
    thedarkknight: "09132d 649abd 0b1222 cceeff THE_DARK|KNIGHT",
    madmax:        "007485 ffc452 52141b ffe296 MAD_MAX|FURY_ROAD",
    breakingbad:   "092d39 509348 07262d d2ff56 BREAKING|BAD",
    thelastofus:   "1a352f c7b181 112722 f4e1a3 THE_LAST|OF_US",
    thesimpsons:   "00a9ef 97ecff 1740a9 ffd939 THE|SIMPSONS",
    modernfamily:  "f78564 ffc685 841f55 fff5de MODERN|FAMILY",
    theoffice:     "274069 8dcbc5 142b46 f5f1ce THE|OFFICE",
    severance:     "0e736f 89d4c2 032936 e1ffff SEVERANCE",
    homealone:     "2b326a 8eb4d8 221637 ffe298 HOME|ALONE_3",
  };
  const id = Object.keys(palettes).find(k => key.startsWith(k));
  const [sky, mid, ink, sun, caption] = (palettes[id] || "25234d 9777a2 18182e ffd5b6").split(" ");
  const light = "#" + sun, dark = "#" + ink;
  const path = (d, color = dark, opacity = 1) => `<path fill="${color}" opacity="${opacity}" d="${d}"/>`;
  const dot = (x, y, r, color = light, opacity = 1) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${opacity}"/>`;
  const turn = (a, shape) => `<g transform="rotate(${a} 150 163)">${shape}</g>`;
  const ring = (rx, ry, color, w = 1) =>
    `<ellipse cx="150" cy="163" rx="${rx}" ry="${ry}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
  const dust = repeat(42, i => dot(i * 83 % 300, i * i * 7 % 289, 0.6 + i % 4 / 3, light, .65));
  const city = repeat(18, i => {
    const x = i * 18, y = 97 + i * 47 % 119;
    return path(`M${x} 320V${y}h19V320`) + path(`M${x+4} ${y+7}h3v7h-3zm7 16h3v7h-3z`, light, .65);
  });
  const forest = repeat(16, i => {
    const x = i * 21 - 5, y = 74 + i * 31 % 55 + Math.round(145 - Math.abs(150 - x));
    return path(`M${x} ${y}l-20 63h10l-18 50h14v160h28V${y+113}h14l-18-50h10Z`);
  });
  let art;
  switch (id) {
    case "dune":
      art = dot(153, 143, 102, light, .15) + dot(153, 143, 94, "url(#gold)") + dot(50, 59, 9) +
        path("M0 198L85 157 235 220 300 192V340H0", "#ce5321") +
        path("M0 185Q124 244 300 140V320H0", "#8c281c") +
        path("M300 140Q164 224 145 252L300 230", "#ff8931") +
        path("M0 214Q117 274 300 205V450H0") +
        path("M11 305Q221 269 149 240Q208 260 65 305", "#fa913e") +
        path("M144 241l3-15 3 15m5-2 2-9 2 9");
      break;
    case "interstellar":
      art = dust + turn(-19, ring(193, 31, light, 2) + ring(93, 92, "#beeaff", 3) +
        dot(150, 163, 83, light) + dot(150, 163, 77, "#080d19") +
        path("M-40 163Q150 239 340 163Q150 214-40 163", "#fff5db") +
        path("M-40 163Q150 254 340 163Q150 245-40 163", light));
      break;
    case "thewildrobot":
    case "thelastofus":
      art = dot(145, 167, 91, "url(#gold)") +
        (id === "thewildrobot" ? repeat(6, i => path(`M${88+i*20} ${107+i*i*3}q13-2 16 6q6-11 20-12q-14 6-19 18Z`)) :
          `<g opacity=".6" transform="translate(-29 30) rotate(-7 150 163)">${city}</g>`) +
        path("M0 195L88 242 161 222 300 147V328H0", dark, .42) +
        forest + path("M0 226L174 272 300 199V450H0") +
        path("M87 318L176 286 138 276 163 269 150 276 204 287 148 318", light, .5);
      break;
    case "parasite":
      art = dot(207, 97, 60) + path("M25 219V104H300V322H0V219Z") +
        path("M45 121H275V193H45Z", "url(#gold)") +
        path("M76 104h6v98h-6zm135 0h6v98h-6z") +
        repeat(8, i => path(`M${44+i*22} ${215+i*12}h39v6h-39Z`, light));
      break;
    case "themartian":
      art = dust + dot(235, 239, 188, "url(#gold)") + dot(70, 65, 17) +
        path("M0 259L106 208 242 246 300 212V364H0", "#cc3818") +
        path("M0 234L159 267 300 238V450H0M145 274l10-65 13 65h-5l-8-44-5 44") +
        path("M109 214Q153 230 179 158Q201 222 109 214M144 199l-7-25 12 23");
      break;
    case "oppenheimer":
      art = dust + repeat(61, i => turn(i*137, path(`M148 161l2 -${55+i*73%152} 3 106Z`, i%3 ? light : "#fa5733", .75))) +
        repeat(7, i => turn(26*i, ring(43, 111, light))) +
        dot(150,163,39,"#ff6a17") + dot(150,163,28,"#fff8c0");
      break;
    case "thedarkknight":
      art = dot(139, 103, 53) + path("M0 30L210 276 101 282Z M300 9L65 272H144Z", light,.24) +
        city + path("M98 316V166h9v-17h11l5-78 3 78h12v17h7V316");
      break;
    case "madmax":
      art = dot(150, 157, 89) + path("M0 176h64l6-55h24l10 80h97l9-58h17l3 20h70V370H0", "#d85017") +
        path("M0 222l148-16L0 296Zm300-32-150 16 150 81Z", "#ff9527") +
        path("M0 316L149 205 300 316V450H0") + path("M138 308l12-48 12 48Zm8-62 4-31 4 31Z",light);
      break;
    case "breakingbad":
      art = dust + ring(114,114,light) + path("M126 84h48v10h-5v67l58 99H73l58-99V94h-5Z",light) +
        path("M141 94h18v71l24 40q-18-2-29-8t-37 8l24-40z") +
        dot(150, 228, 11,dark) + dot(176,216,5,dark) + dot(154,67,9) + dot(180,45,5);
      break;
    case "thesimpsons":
      art = dot(150,163,117) + ring(64,64,"#b44b47",74) + ring(64,64,"#ff709a",64) +
        repeat(28,i=>turn(i*137,path(`M145 ${79+i*7%38}l15 4-2 5-15-4Z`,[light,"#0f617c","#fff"][i%3])));
      break;
    case "severance":
      art = repeat(9, i=>path(`M${16*i} ${9+16*i}h${300-32*i}v${308-32*i}H${16*i}Z`,i%2?dark:light,.45)) +
        path("M100 229V95H200V229ZM100 229L22 320H279L200 229") +
        path("M150 95V229H200V95ZM150 229L100 229 22 320H150Z",light);
      break;
    case "modernfamily":
    case "homealone":
      art = dust + dot(150,163,111,"url(#gold)") +
        [-22,22,0].map((a,i)=>turn(a,path(`M90 ${163+i*17}l60-65 60 65v87H90Z`,[dark,"#d24937","#faf3cf"][i]) +
        path("M124 204h22v18h-22zm30 0h22v18h-22zm-30 24h22v18h-22zm30 0h22v18h-22z",dark))).join("");
      break;
    case "theoffice":
      art = repeat(8,i=>path(`M0 ${52+29*i}h300v12H0Z`,light,.15)) +
        path("M29 166L266 79 142 267 114 199Z",light) +
        path("M114 199L266 79 137 221 112 262Z");
      break;
    default:
      art = dust + repeat(8,i=>turn(i*45,ring(50,118,light,2))) + dot(150,163,26);
  }
  const lines = caption ? caption.split("|").map(s=>s.replaceAll("_"," ")) : [name.toUpperCase().slice(0,18)];
  const type = lines.map((s,i)=>{
    const size = Math.min(64, 356/s.length, lines.length===2 ? 45 : 56);
    const y = lines.length===2 ? 347+i*45 : 370;
    return `<text x="150" y="${y}" text-anchor="middle" fill="#fff9df" font-family="Arial, sans-serif" font-weight="800" font-size="${size}" textLength="${Math.min(254, s.length*size*.85)}" lengthAdjust="spacingAndGlyphs">${xml(s)}</text>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#${sky}"/><stop offset=".44" stop-color="#${mid}"/><stop offset=".76" stop-color="${dark}"/></linearGradient>
      <linearGradient id="gold" x2=".2" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="#${mid}"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="${light}" stop-opacity=".55"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="300" height="450" fill="url(#sky)"/>
    ${dot(150,163,196,"url(#glow)")}${art}${type}
    </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.toWellFormed());
}
