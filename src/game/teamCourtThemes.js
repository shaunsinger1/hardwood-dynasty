// 30 Unique Arena Court Themes & Shared High-Resolution Court Canvas Painter
// Used by both the 3D WebGL Renderer (CanvasTexture) and 2D Classic Renderer.

export const TEAM_COURT_THEMES = {
  BOS: {
    woodPattern: 'parquet', woodLight: '#d8ab6a', woodMid: '#cb9954', woodDark: '#b98541',
    keyColor: '#176B44', keyBorder: '#ffffff', apronColor: '#114d31', lineColor: '#ffffff',
    emblem: 'clover', wordmark: 'BOSTON CLOVERS', arenaTag: 'EMERALD GARDEN',
    ledPrimary: '#176B44', ledSecondary: '#E8C56C', crowdColors: ['#176B44', '#E8C56C', '#ffffff', '#1d2922'],
  },
  NYC: {
    woodPattern: 'warm_maple', woodLight: '#dfb374', woodMid: '#d3a261', woodDark: '#c59250',
    keyColor: '#1E4E8C', keyBorder: '#F0712B', apronColor: '#163968', lineColor: '#ffffff',
    emblem: 'skyline', wordmark: 'NEW YORK BOCKERS', arenaTag: 'MIDTOWN FORUM',
    ledPrimary: '#F0712B', ledSecondary: '#1E4E8C', crowdColors: ['#1E4E8C', '#F0712B', '#ffffff', '#192231'],
  },
  BKN: {
    woodPattern: 'herringbone', woodLight: '#9fa2a8', woodMid: '#8b8f96', woodDark: '#787c84',
    keyColor: '#1c1e24', keyBorder: '#e2e6ed', apronColor: '#121418', lineColor: '#f3f5f8',
    emblem: 'bridge', wordmark: 'BROOKLYN SWISH', arenaTag: 'BOROUGH PAVILION',
    ledPrimary: '#D5D9E0', ledSecondary: '#262930', crowdColors: ['#262930', '#D5D9E0', '#111317', '#5a606c'],
  },
  PHI: {
    woodPattern: 'light_maple', woodLight: '#e3bb80', woodMid: '#d7ac6e', woodDark: '#c99c5d',
    keyColor: '#194B96', keyBorder: '#D93848', apronColor: '#123670', lineColor: '#ffffff',
    emblem: 'bell', wordmark: 'PHILADELPHIA BELLS', arenaTag: 'LIBERTY CENTER',
    ledPrimary: '#194B96', ledSecondary: '#D93848', crowdColors: ['#194B96', '#D93848', '#ffffff', '#1c2638'],
  },
  TOR: {
    woodPattern: 'warm_maple', woodLight: '#d8ab6d', woodMid: '#ca9a5a', woodDark: '#bc8a4a',
    keyColor: '#B82538', keyBorder: '#181a20', apronColor: '#1a1c22', lineColor: '#ffffff',
    emblem: 'claw', wordmark: 'TORONTO TALONS', arenaTag: 'BAYFRONT ARENA',
    ledPrimary: '#B82538', ledSecondary: '#D4D7DC', crowdColors: ['#B82538', '#1b1d22', '#D4D7DC', '#ffffff'],
  },
  MIL: {
    woodPattern: 'light_maple', woodLight: '#e1bc83', woodMid: '#d6ae70', woodDark: '#c89e5e',
    keyColor: '#1A4F33', keyBorder: '#E2CFA3', apronColor: '#133a25', lineColor: '#ffffff',
    emblem: 'antlers', wordmark: 'MILWAUKEE STAGS', arenaTag: 'GREAT LAKES DOME',
    ledPrimary: '#1A4F33', ledSecondary: '#E2CFA3', crowdColors: ['#1A4F33', '#E2CFA3', '#ffffff', '#16281e'],
  },
  CLE: {
    woodPattern: 'dark_walnut', woodLight: '#cca064', woodMid: '#bd8f52', woodDark: '#ad7f43',
    keyColor: '#7A1E32', keyBorder: '#E4B14B', apronColor: '#521322', lineColor: '#f8f2e4',
    emblem: 'saber', wordmark: 'CLEVELAND SABERS', arenaTag: 'CUYAHOGA FIELDHOUSE',
    ledPrimary: '#7A1E32', ledSecondary: '#E4B14B', crowdColors: ['#7A1E32', '#E4B14B', '#1d161b', '#ffffff'],
  },
  CHI: {
    woodPattern: 'warm_maple', woodLight: '#ddb172', woodMid: '#d0a05f', woodDark: '#c1904e',
    keyColor: '#C42336', keyBorder: '#15171c', apronColor: '#181a1f', lineColor: '#ffffff',
    emblem: 'bull', wordmark: 'CHICAGO TOROS', arenaTag: 'LAKEFRONT CENTER',
    ledPrimary: '#C42336', ledSecondary: '#ffffff', crowdColors: ['#C42336', '#1B1D22', '#ffffff', '#7a1924'],
  },
  IND: {
    woodPattern: 'golden_oak', woodLight: '#e3bb79', woodMid: '#d7ab65', woodDark: '#c89a53',
    keyColor: '#1A3566', keyBorder: '#F0BC3E', apronColor: '#12264a', lineColor: '#ffffff',
    emblem: 'wing', wordmark: 'INDIANA STRIDERS', arenaTag: 'CROSSROADS FIELDHOUSE',
    ledPrimary: '#F0BC3E', ledSecondary: '#1A3566', crowdColors: ['#1A3566', '#F0BC3E', '#ffffff', '#222b3d'],
  },
  DET: {
    woodPattern: 'warm_maple', woodLight: '#dab072', woodMid: '#cd9f60', woodDark: '#be8e4e',
    keyColor: '#1E468A', keyBorder: '#CE3443', apronColor: '#163366', lineColor: '#ffffff',
    emblem: 'gear', wordmark: 'DETROIT ENGINES', arenaTag: 'MOTOR CITY ARENA',
    ledPrimary: '#CE3443', ledSecondary: '#1E468A', crowdColors: ['#1E468A', '#CE3443', '#ffffff', '#252a36'],
  },
  MIA: {
    woodPattern: 'dark_walnut', woodLight: '#d1a366', woodMid: '#c29254', woodDark: '#b28144',
    keyColor: '#18191e', keyBorder: '#9C1F38', apronColor: '#14151a', lineColor: '#ffffff',
    emblem: 'flame', wordmark: 'MIAMI SIZZLE', arenaTag: 'BISCAYNE ARENA',
    ledPrimary: '#9C1F38', ledSecondary: '#F2A93B', crowdColors: ['#9C1F38', '#18191e', '#F2A93B', '#ffffff'],
  },
  ORL: {
    woodPattern: 'light_maple', woodLight: '#e3be86', woodMid: '#d7af74', woodDark: '#c9a063',
    keyColor: '#1A62AC', keyBorder: '#C4CED9', apronColor: '#121822', lineColor: '#ffffff',
    emblem: 'starburst', wordmark: 'ORLANDO MYSTICS', arenaTag: 'SUNBURST CENTER',
    ledPrimary: '#1A62AC', ledSecondary: '#C4CED9', crowdColors: ['#1A62AC', '#C4CED9', '#121822', '#ffffff'],
  },
  ATL: {
    woodPattern: 'warm_maple', woodLight: '#dbb072', woodMid: '#ce9f5f', woodDark: '#bf8f4f',
    keyColor: '#C9303B', keyBorder: '#E8C547', apronColor: '#1a1c22', lineColor: '#ffffff',
    emblem: 'hawk', wordmark: 'ATLANTA CONDORS', arenaTag: 'PEACHTREE DOME',
    ledPrimary: '#C9303B', ledSecondary: '#E8C547', crowdColors: ['#C9303B', '#E8C547', '#1a1c22', '#ffffff'],
  },
  CHA: {
    woodPattern: 'parquet', woodLight: '#dec18c', woodMid: '#d2b179', woodDark: '#c4a067',
    keyColor: '#1D6B7D', keyBorder: '#ffffff', apronColor: '#134957', lineColor: '#ffffff',
    emblem: 'hex', wordmark: 'CHARLOTTE BUZZ', arenaTag: 'QUEEN CITY COURT',
    ledPrimary: '#1D6B7D', ledSecondary: '#C7D3DB', crowdColors: ['#1D6B7D', '#5c4b8a', '#ffffff', '#192a30'],
  },
  WAS: {
    woodPattern: 'light_maple', woodLight: '#e1b97f', woodMid: '#d4aa6d', woodDark: '#c69a5c',
    keyColor: '#1B345E', keyBorder: '#CC3346', apronColor: '#132444', lineColor: '#ffffff',
    emblem: 'monument', wordmark: 'WASHINGTON WARLOCKS', arenaTag: 'CAPITOL PAVILION',
    ledPrimary: '#CC3346', ledSecondary: '#1B345E', crowdColors: ['#1B345E', '#CC3346', '#ffffff', '#222b3d'],
  },
  DEN: {
    woodPattern: 'golden_oak', woodLight: '#e0b775', woodMid: '#d3a762', woodDark: '#c49650',
    keyColor: '#1B2D52', keyBorder: '#EAB948', apronColor: '#13203b', lineColor: '#ffffff',
    emblem: 'peak', wordmark: 'DENVER CARATS', arenaTag: 'MILE HIGH ARENA',
    ledPrimary: '#EAB948', ledSecondary: '#1B2D52', crowdColors: ['#1B2D52', '#EAB948', '#8b2938', '#ffffff'],
  },
  OKC: {
    woodPattern: 'light_maple', woodLight: '#e4be84', woodMid: '#d8af72', woodDark: '#ca9f61',
    keyColor: '#1D66A8', keyBorder: '#EB6D2D', apronColor: '#134778', lineColor: '#ffffff',
    emblem: 'bolt', wordmark: 'OKC LIGHTNING', arenaTag: 'PRAIRIE CENTER',
    ledPrimary: '#1D66A8', ledSecondary: '#EB6D2D', crowdColors: ['#1D66A8', '#EB6D2D', '#ffffff', '#182b42'],
  },
  MIN: {
    woodPattern: 'herringbone', woodLight: '#d8b784', woodMid: '#cbb78e', woodDark: '#bfa677',
    keyColor: '#1C365E', keyBorder: '#5FA868', apronColor: '#132440', lineColor: '#ffffff',
    emblem: 'wolf', wordmark: 'MINNESOTA HOWL', arenaTag: 'TWIN CITIES ARENA',
    ledPrimary: '#5FA868', ledSecondary: '#1C365E', crowdColors: ['#1C365E', '#5FA868', '#ffffff', '#223144'],
  },
  POR: {
    woodPattern: 'warm_maple', woodLight: '#d9ae6f', woodMid: '#cc9e5d', woodDark: '#bd8e4c',
    keyColor: '#1e2026', keyBorder: '#C82D37', apronColor: '#15171c', lineColor: '#ffffff',
    emblem: 'pinwheel', wordmark: 'PORTLAND PIONEERS', arenaTag: 'ROSEWOOD GARDEN',
    ledPrimary: '#C82D37', ledSecondary: '#ffffff', crowdColors: ['#C82D37', '#1F2229', '#ffffff', '#632026'],
  },
  UTA: {
    woodPattern: 'light_maple', woodLight: '#e0ba80', woodMid: '#d4ab6f', woodDark: '#c59b5d',
    keyColor: '#1F3A60', keyBorder: '#D9AE43', apronColor: '#142742', lineColor: '#ffffff',
    emblem: 'note', wordmark: 'UTAH BRASS', arenaTag: 'WASATCH ARENA',
    ledPrimary: '#D9AE43', ledSecondary: '#1F3A60', crowdColors: ['#1F3A60', '#D9AE43', '#ffffff', '#222d40'],
  },
  LAL: {
    woodPattern: 'golden_oak', woodLight: '#e4be78', woodMid: '#d8ae64', woodDark: '#c99e52',
    keyColor: '#4c2676', keyBorder: '#F2B830', apronColor: '#2d1649', lineColor: '#ffffff',
    emblem: 'crown_gold', wordmark: 'LOS ANGELES PONDS', arenaTag: 'PACIFIC SPOTLIGHT',
    ledPrimary: '#F2B830', ledSecondary: '#552583', crowdColors: ['#F2B830', '#552583', '#1B2434', '#ffffff'],
  },
  LAC: {
    woodPattern: 'light_maple', woodLight: '#e1bc83', woodMid: '#d5ad72', woodDark: '#c79e60',
    keyColor: '#1E3C6E', keyBorder: '#D93B47', apronColor: '#14284a', lineColor: '#ffffff',
    emblem: 'sail', wordmark: 'LA SAILS', arenaTag: 'INTUIT PIER',
    ledPrimary: '#1E3C6E', ledSecondary: '#D93B47', crowdColors: ['#1E3C6E', '#D93B47', '#ffffff', '#192230'],
  },
  GSW: {
    woodPattern: 'golden_oak', woodLight: '#e5bf7c', woodMid: '#d8af69', woodDark: '#ca9e57',
    keyColor: '#1E52A8', keyBorder: '#F2BE36', apronColor: '#143978', lineColor: '#ffffff',
    emblem: 'bay_bridge', wordmark: 'GOLDEN BAY SPLASH', arenaTag: 'GOLDEN SPAN ARENA',
    ledPrimary: '#F2BE36', ledSecondary: '#1E52A8', crowdColors: ['#1E52A8', '#F2BE36', '#ffffff', '#1e2c44'],
  },
  PHX: {
    woodPattern: 'dark_walnut', woodLight: '#d3a56a', woodMid: '#c49458', woodDark: '#b48347',
    keyColor: '#2c1e4a', keyBorder: '#E86A2A', apronColor: '#1f1536', lineColor: '#ffffff',
    emblem: 'sunburst', wordmark: 'PHOENIX FLARES', arenaTag: 'DESERT DOME',
    ledPrimary: '#C85525', ledSecondary: '#EAB44B', crowdColors: ['#C85525', '#3d2563', '#EAB44B', '#ffffff'],
  },
  SAC: {
    woodPattern: 'herringbone', woodLight: '#d7b27b', woodMid: '#caa269', woodDark: '#bc9358',
    keyColor: '#482873', keyBorder: '#D7A348', apronColor: '#1d1c29', lineColor: '#ffffff',
    emblem: 'crown_royal', wordmark: 'SACRAMENTO CROWNS', arenaTag: 'VALLEY CENTER',
    ledPrimary: '#63389b', ledSecondary: '#D7A348', crowdColors: ['#5b318e', '#2F3647', '#D7A348', '#ffffff'],
  },
  DAL: {
    woodPattern: 'light_maple', woodLight: '#e2bd84', woodMid: '#d5ae72', woodDark: '#c79f61',
    keyColor: '#16569B', keyBorder: '#BCC6D1', apronColor: '#0f3c6e', lineColor: '#ffffff',
    emblem: 'mustang', wordmark: 'DALLAS MUSTANGS', arenaTag: 'LONE STAR FORUM',
    ledPrimary: '#16569B', ledSecondary: '#BCC6D1', crowdColors: ['#16569B', '#BCC6D1', '#14243a', '#ffffff'],
  },
  HOU: {
    woodPattern: 'warm_maple', woodLight: '#dcae70', woodMid: '#cf9e5d', woodDark: '#c08e4c',
    keyColor: '#BA2536', keyBorder: '#D8DCE2', apronColor: '#1a1c22', lineColor: '#ffffff',
    emblem: 'rocket', wordmark: 'HOUSTON BOOSTERS', arenaTag: 'SPACEPORT CENTER',
    ledPrimary: '#BA2536', ledSecondary: '#D8DCE2', crowdColors: ['#BA2536', '#1c1e24', '#D8DCE2', '#ffffff'],
  },
  MEM: {
    woodPattern: 'dark_walnut', woodLight: '#cfa56e', woodMid: '#c1945c', woodDark: '#b2844b',
    keyColor: '#243d5c', keyBorder: '#6fa4d8', apronColor: '#182940', lineColor: '#ffffff',
    emblem: 'bear', wordmark: 'MEMPHIS KODIAKS', arenaTag: 'BEALE STREET DOME',
    ledPrimary: '#5d93c9', ledSecondary: '#E6B74E', crowdColors: ['#2F4F73', '#6ca4db', '#E6B74E', '#ffffff'],
  },
  NOP: {
    woodPattern: 'golden_oak', woodLight: '#e0b778', woodMid: '#d3a766', woodDark: '#c49654',
    keyColor: '#1D3354', keyBorder: '#C89B45', apronColor: '#13223a', lineColor: '#ffffff',
    emblem: 'fleur', wordmark: 'NEW ORLEANS GULLS', arenaTag: 'BAYOU PAVILION',
    ledPrimary: '#C89B45', ledSecondary: '#1D3354', crowdColors: ['#1D3354', '#C89B45', '#b52a3c', '#ffffff'],
  },
  SAS: {
    woodPattern: 'herringbone', woodLight: '#d5b27f', woodMid: '#c8a36e', woodDark: '#ba935d',
    keyColor: '#22262d', keyBorder: '#C8CFD9', apronColor: '#15181d', lineColor: '#ffffff',
    emblem: 'spur', wordmark: 'SAN ANTONIO ROWELS', arenaTag: 'ALAMO ARENA',
    ledPrimary: '#C8CFD9', ledSecondary: '#272C33', crowdColors: ['#272C33', '#C8CFD9', '#121417', '#ffffff'],
  },
};

export function getTeamCourtTheme(team) {
  const id = team?.id || team?.abbr || 'BOS';
  const preset = TEAM_COURT_THEMES[id];
  if (preset) return preset;
  const primary = team?.primary || '#1c4f8a';
  const secondary = team?.secondary || '#e5b84b';
  return {
    woodPattern: 'warm_maple',
    woodLight: '#deb272',
    woodMid: '#d1a15e',
    woodDark: '#c2914d',
    keyColor: primary,
    keyBorder: secondary,
    apronColor: '#18202c',
    lineColor: '#ffffff',
    emblem: 'starburst',
    wordmark: `${team?.city || 'HARDWOOD'} ${team?.name || 'DYNASTY'}`.toUpperCase(),
    arenaTag: (team?.arena || 'HARDWOOD ARENA').toUpperCase(),
    ledPrimary: primary,
    ledSecondary: secondary,
    crowdColors: [primary, secondary, '#ffffff', '#1b2029'],
  };
}

function drawEmblemShape(ctx, emblem, cx, cy, r, primary, secondary, abbr) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer medallion ring
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
  ctx.fillStyle = primary;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.strokeStyle = secondary;
  ctx.stroke();

  // Inner dark contrast plate
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 14, 22, 0.34)';
  ctx.fill();

  // Distinct geometric icon motif per franchise
  ctx.fillStyle = secondary;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, r * 0.045);

  if (emblem === 'clover') {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.28, Math.sin(a) * r * 0.28, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = '#25a365';
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, r * 0.15);
    ctx.quadraticCurveTo(r * 0.1, r * 0.55, r * 0.22, r * 0.68);
    ctx.lineWidth = r * 0.12;
    ctx.strokeStyle = '#1b8550';
    ctx.stroke();
  } else if (emblem === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(r * 0.14, -r * 0.62);
    ctx.lineTo(-r * 0.32, r * 0.04);
    ctx.lineTo(r * 0.04, r * 0.04);
    ctx.lineTo(-r * 0.16, r * 0.64);
    ctx.lineTo(r * 0.34, -r * 0.06);
    ctx.lineTo(-r * 0.02, -r * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'crown_gold' || emblem === 'crown_royal') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.34);
    ctx.lineTo(-r * 0.54, -r * 0.24);
    ctx.lineTo(-r * 0.18, r * 0.05);
    ctx.lineTo(0, -r * 0.42);
    ctx.lineTo(r * 0.18, r * 0.05);
    ctx.lineTo(r * 0.54, -r * 0.24);
    ctx.lineTo(r * 0.48, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'peak') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.36);
    ctx.lineTo(-r * 0.16, -r * 0.42);
    ctx.lineTo(r * 0.08, -r * 0.05);
    ctx.lineTo(r * 0.28, -r * 0.32);
    ctx.lineTo(r * 0.64, r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'flame' || emblem === 'sunburst') {
    const spikes = emblem === 'sunburst' ? 12 : 7;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 0.68 : r * 0.36;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'bay_bridge' || emblem === 'bridge') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, r * 0.26);
    ctx.lineTo(r * 0.58, r * 0.26);
    ctx.moveTo(-r * 0.28, r * 0.34);
    ctx.lineTo(-r * 0.28, -r * 0.42);
    ctx.moveTo(r * 0.28, r * 0.34);
    ctx.lineTo(r * 0.28, -r * 0.42);
    ctx.stroke();
    ctx.lineWidth = r * 0.05;
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, r * 0.24);
    ctx.quadraticCurveTo(-r * 0.28, -r * 0.38, 0, r * 0.16);
    ctx.quadraticCurveTo(r * 0.28, -r * 0.38, r * 0.58, r * 0.24);
    ctx.stroke();
  } else if (emblem === 'hex') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = Math.cos(a) * r * 0.58;
      const py = Math.sin(a) * r * 0.58;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'spur' || emblem === 'starburst') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 0.64 : r * 0.28;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'pinwheel') {
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = secondary;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.28 + Math.abs(i) * 0.08), i * 0.35, i * 0.35 + Math.PI * 0.85);
      ctx.stroke();
    }
  } else {
    // Classic basketball seams + diagonal speed bands
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1.5, r * 0.05);
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, 0);
    ctx.lineTo(r * 0.72, 0);
    ctx.moveTo(0, -r * 0.72);
    ctx.lineTo(0, r * 0.72);
    ctx.stroke();
  }

  // Bold team monogram over emblem
  ctx.font = `900 ${Math.round(r * 0.56)}px "Inter", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2.5, r * 0.1);
  ctx.strokeStyle = 'rgba(8, 11, 18, 0.86)';
  ctx.strokeText(abbr || 'HD', 0, r * 0.02);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(abbr || 'HD', 0, r * 0.02);

  ctx.restore();
}

/**
 * Renders the full 94ft x 50ft hardwood floor (plus apron surround) into a 2D canvas context.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} homeTeam
 * @param {number} ox - court left X in pixels
 * @param {number} oy - court top Y in pixels
 * @param {number} cw - court width in pixels (94 ft)
 * @param {number} ch - court height in pixels (50 ft)
 * @param {number} totalW - full canvas width
 * @param {number} totalH - full canvas height
 */
export function paintTeamCourtCanvas(ctx, homeTeam, ox, oy, cw, ch, totalW, totalH) {
  const theme = getTeamCourtTheme(homeTeam);
  const sx = cw / 94;
  const sy = ch / 50;

  // 1. Out-of-bounds apron
  ctx.fillStyle = theme.apronColor;
  ctx.fillRect(0, 0, totalW, totalH);

  // Subtle apron trim frame
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = Math.max(2, sx * 0.25);
  ctx.strokeRect(ox - sx * 3.5, oy - sy * 3.2, cw + sx * 7, ch + sy * 6.4);

  // 2. Hardwood floor base
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, cw, ch);
  ctx.clip();

  ctx.fillStyle = theme.woodMid;
  ctx.fillRect(ox, oy, cw, ch);

  if (theme.woodPattern === 'parquet') {
    // Classic Boston-style alternating square parquet tiles
    const tile = Math.max(12, Math.round(sx * 3.4));
    let row = 0;
    for (let y = oy; y < oy + ch; y += tile, row++) {
      let col = 0;
      for (let x = ox; x < ox + cw; x += tile, col++) {
        const horiz = (row + col) % 2 === 0;
        const shades = [theme.woodLight, theme.woodMid, theme.woodDark];
        ctx.fillStyle = shades[(row * 5 + col * 3) % 3];
        ctx.fillRect(x, y, tile, tile);
        ctx.strokeStyle = 'rgba(70, 38, 12, 0.20)';
        ctx.lineWidth = 1;
        const slats = 4;
        for (let s = 1; s < slats; s++) {
          ctx.beginPath();
          if (horiz) {
            const yy = y + (tile * s) / slats;
            ctx.moveTo(x, yy);
            ctx.lineTo(x + tile, yy);
          } else {
            const xx = x + (tile * s) / slats;
            ctx.moveTo(xx, y);
            ctx.lineTo(xx, y + tile);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(60, 32, 10, 0.28)';
        ctx.strokeRect(x, y, tile, tile);
      }
    }
  } else if (theme.woodPattern === 'herringbone') {
    // Subtle chevron / herringbone planks (Brooklyn / San Antonio / Minnesota / Sacramento)
    const plankH = Math.max(5, sy * 1.15);
    const segW = Math.max(18, sx * 4.5);
    const shades = [theme.woodLight, theme.woodMid, theme.woodDark];
    let r = 0;
    for (let y = oy; y < oy + ch + plankH; y += plankH, r++) {
      let c = 0;
      for (let x = ox - segW; x < ox + cw + segW; x += segW, c++) {
        const slant = (c % 2 === 0 ? 1 : -1) * plankH * 0.65;
        ctx.fillStyle = shades[(r * 3 + c * 7) % 3];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + segW, y + slant);
        ctx.lineTo(x + segW, y + plankH + slant);
        ctx.lineTo(x, y + plankH);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(40, 28, 16, 0.14)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
  } else {
    // Authentic horizontal maple boards with staggered butt-joints
    const rows = 42;
    const rowH = ch / rows;
    const shades = [theme.woodLight, theme.woodMid, theme.woodDark, theme.woodMid];
    for (let r = 0; r < rows; r++) {
      const y = oy + r * rowH;
      let x = ox - ((r * 37) % Math.max(24, Math.round(sx * 9)));
      let seg = 0;
      while (x < ox + cw) {
        const boardW = sx * (7 + ((r * 13 + seg * 17) % 9));
        ctx.fillStyle = shades[(r + seg * 3) % shades.length];
        ctx.fillRect(x, y, boardW, rowH + 0.5);
        ctx.strokeStyle = 'rgba(65, 35, 10, 0.15)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rowH);
        ctx.stroke();
        x += boardW;
        seg++;
      }
      ctx.strokeStyle = 'rgba(65, 35, 10, 0.14)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(ox, y);
      ctx.lineTo(ox + cw, y);
      ctx.stroke();
    }
  }

  // Subtle two-tone staining inside 3pt arcs (authentic modern NBA lacquer contrast)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.beginPath();
  ctx.arc(ox + 5.25 * sx, oy + 25 * sy, 23.75 * sx, -Math.PI * 0.44, Math.PI * 0.44);
  ctx.lineTo(ox, oy + 47 * sy);
  ctx.lineTo(ox, oy + 3 * sy);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(ox + 88.75 * sx, oy + 25 * sy, 23.75 * sx, Math.PI - Math.PI * 0.44, Math.PI + Math.PI * 0.44);
  ctx.lineTo(ox + cw, oy + 3 * sy);
  ctx.lineTo(ox + cw, oy + 47 * sy);
  ctx.closePath();
  ctx.fill();

  // Warm overhead arena gloss gradient
  const sheen = ctx.createRadialGradient(
    ox + cw * 0.5, oy + ch * 0.46, ch * 0.08,
    ox + cw * 0.5, oy + ch * 0.5, cw * 0.62
  );
  sheen.addColorStop(0, 'rgba(255, 250, 236, 0.16)');
  sheen.addColorStop(0.55, 'rgba(255, 245, 220, 0.04)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(ox, oy, cw, ch);

  // 3. Painted Keys (Left & Right)
  const keyW = 19 * sx;
  const keyH = 16 * sy;
  const keyTop = oy + (25 - 8) * sy;

  [ox, ox + cw - keyW].forEach((kx) => {
    ctx.fillStyle = theme.keyColor;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(kx, keyTop, keyW, keyH);
    ctx.globalAlpha = 1;

    // Subtle key inner highlight
    ctx.strokeStyle = theme.keyBorder;
    ctx.lineWidth = Math.max(2, sx * 0.22);
    ctx.strokeRect(kx, keyTop, keyW, keyH);
  });

  // 4. NBA Court Lines
  const lw = Math.max(2, sx * 0.18);
  ctx.strokeStyle = theme.lineColor;
  ctx.lineWidth = lw;

  // Outer boundary
  ctx.strokeRect(ox, oy, cw, ch);

  // Half-court line
  ctx.beginPath();
  ctx.moveTo(ox + cw / 2, oy);
  ctx.lineTo(ox + cw / 2, oy + ch);
  ctx.stroke();

  // Center jump circles
  ctx.beginPath();
  ctx.arc(ox + cw / 2, oy + ch / 2, 6 * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + cw / 2, oy + ch / 2, 2 * sx, 0, Math.PI * 2);
  ctx.stroke();

  // Free throw circles (solid outer half, dashed inner half)
  [19, 75].forEach((ftx, idx) => {
    const cx = ox + ftx * sx;
    const cy = oy + 25 * sy;
    ctx.beginPath();
    ctx.arc(cx, cy, 6 * sx, idx === 0 ? -Math.PI / 2 : Math.PI / 2, idx === 0 ? Math.PI / 2 : Math.PI * 1.5);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([sx * 0.75, sx * 0.75]);
    ctx.beginPath();
    ctx.arc(cx, cy, 6 * sx, idx === 0 ? Math.PI / 2 : -Math.PI / 2, idx === 0 ? Math.PI * 1.5 : Math.PI / 2);
    ctx.stroke();
    ctx.restore();

    // Lane rebound hash marks
    [7, 8, 11, 14].forEach((d) => {
      const hx = idx === 0 ? ox + d * sx : ox + (94 - d) * sx;
      ctx.beginPath();
      ctx.moveTo(hx, keyTop - sy * 0.7);
      ctx.lineTo(hx, keyTop);
      ctx.moveTo(hx, keyTop + keyH);
      ctx.lineTo(hx, keyTop + keyH + sy * 0.7);
      ctx.stroke();
    });
  });

  // Restricted area arcs (4ft radius from rim center)
  ctx.beginPath();
  ctx.arc(ox + 5.25 * sx, oy + 25 * sy, 4 * sx, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + 88.75 * sx, oy + 25 * sy, 4 * sx, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();

  // 3-Point arcs + corner lines (NBA exact: 23.75ft arc, 22ft corners at 3ft from sidelines)
  const cornerDist = Math.sqrt(23.75 * 23.75 - 22 * 22); // ~8.94 ft from hoop x
  const cornerXLeft = 5.25 + cornerDist; // 14.19 ft
  const cornerXRight = 88.75 - cornerDist; // 79.81 ft
  const arcAngle = Math.asin(22 / 23.75);

  ctx.beginPath();
  ctx.moveTo(ox, oy + 3 * sy);
  ctx.lineTo(ox + cornerXLeft * sx, oy + 3 * sy);
  ctx.arc(ox + 5.25 * sx, oy + 25 * sy, 23.75 * sx, -arcAngle, arcAngle);
  ctx.lineTo(ox, oy + 47 * sy);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ox + cw, oy + 3 * sy);
  ctx.lineTo(ox + cornerXRight * sx, oy + 3 * sy);
  ctx.arc(ox + 88.75 * sx, oy + 25 * sy, 23.75 * sx, Math.PI - arcAngle, Math.PI + arcAngle);
  ctx.lineTo(ox + cw, oy + 47 * sy);
  ctx.stroke();

  // Coach box / substitution sideline marks
  [28, 66].forEach((mx) => {
    ctx.beginPath();
    ctx.moveTo(ox + mx * sx, oy);
    ctx.lineTo(ox + mx * sx, oy + 3 * sy);
    ctx.moveTo(ox + mx * sx, oy + ch);
    ctx.lineTo(ox + mx * sx, oy + ch - 3 * sy);
    ctx.stroke();
  });

  // 5. Center-Court Custom Team Emblem
  drawEmblemShape(
    ctx,
    theme.emblem,
    ox + cw / 2,
    oy + ch / 2,
    6.4 * sx,
    homeTeam?.primary || theme.keyColor,
    homeTeam?.secondary || theme.keyBorder,
    homeTeam?.abbr || 'HD'
  );

  ctx.restore();

  // 6. Baseline & Sideline Painted Wordmarks on Apron
  const wordSize = Math.max(11, Math.round(sy * 2.5));
  ctx.save();
  ctx.font = `900 ${wordSize}px "Inter", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.ledSecondary;

  // Left baseline wordmark (rotated vertically)
  ctx.save();
  ctx.translate(ox - sx * 2.1, oy + ch / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(theme.wordmark, 0, 0);
  ctx.restore();

  // Right baseline wordmark
  ctx.save();
  ctx.translate(ox + cw + sx * 2.1, oy + ch / 2);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(theme.wordmark, 0, 0);
  ctx.restore();

  // Top & bottom sideline arena tag
  ctx.font = `800 ${Math.max(9, Math.round(sy * 1.55))}px "Inter", sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillText(theme.arenaTag, ox + cw / 2, oy - sy * 1.65);
  ctx.fillText(theme.arenaTag, ox + cw / 2, oy + ch + sy * 1.65);
  ctx.restore();
}
