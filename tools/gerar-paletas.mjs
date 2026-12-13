// Gera _data/palettes.yml a partir dos temas dados pelo utilizador.
// Mantém "personalizar" como está; "ardosia" é copiada do ficheiro atual
// com 3 ajustes mínimos de contraste (ver a nota no bloco ardosia abaixo).
// Temas escuros (dark-creative, gaming-esports, fitness-sports): os valores
// dados vão para o modo escuro; o modo claro é derivado (fundo claro com o
// mesmo primary). Os outros temas claros: modo escuro derivado (fundo escuro
// com o mesmo primary clarificado).
// Cada cor derivada é ajustada até passar o contraste mínimo (WCAG):
// texto 4.5, destaques 3.0, texto sobre destaque 4.5.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, '_data', 'palettes.yml');
const current = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');

function block(key) {
  const start = current.indexOf(`\n${key}:\n`);
  if (start < 0) throw new Error(`bloco ${key} não encontrado`);
  const rest = current.slice(start + 1);
  const lines = rest.split('\n');
  // acc conta a primeira linha também: sem isto o bloco perde os últimos
  // caracteres ao ser cortado (lines[0] não entrava na soma).
  let end = rest.length;
  let acc = lines[0].length + 1;
  for (let i = 1; i < lines.length; i++) {
    if (/^[a-z][a-z0-9_-]*:$/.test(lines[i])) { end = acc; break; }
    acc += lines[i].length + 1;
  }
  return rest.slice(0, end).replace(/\s+$/, '');
}

function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function toHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function mix(a, b, w) { // w% de a + resto de b
  const A = hexToRgb(a), B = hexToRgb(b);
  return toHex(A.map((v, i) => (v * w) / 100 + (B[i] * (100 - w)) / 100));
}
function lum(h) {
  const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function cr(a, b) {
  const L1 = lum(a), L2 = lum(b);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
}
function onColor(bg) { return lum(bg) > 0.35 ? '#111417' : '#ffffff'; }

// Ajusta `fg` até ter contraste >= min contra os fundos dados, clareando
// ou escurecendo conforme o lado dos fundos (todos escuros ou todos claros).
function ensureMany(fg, bgs, min) {
  if (bgs.every((bg) => cr(fg, bg) >= min)) return fg;
  const lightest = Math.max(...bgs.map(lum));
  const darkest = Math.min(...bgs.map(lum));
  // fundos escuros -> clarear; fundos claros -> escurecer; mistos -> clarear
  const lighten = lightest < 0.45;
  let c = fg;
  for (let i = 0; i < 300; i++) {
    c = lighten ? mix(c, '#ffffff', 92) : mix(c, '#000000', 92);
    if (bgs.every((bg) => cr(c, bg) >= min)) return c;
    if (c === '#ffffff' || c === '#000000') break;
  }
  // não conseguiu nesse lado: vai para o lado oposto
  let d = fg;
  for (let i = 0; i < 300; i++) {
    d = lighten ? mix(d, '#000000', 92) : mix(d, '#ffffff', 92);
    if (bgs.every((bg) => cr(d, bg) >= min)) return d;
    if (d === '#000000' || d === '#ffffff') break;
  }
  return lighten ? '#ffffff' : '#000000';
}
function ensureContrast(fg, bg, min) { return ensureMany(fg, [bg], min); }
// melhor lado para texto sobre um destaque: branco ou preto, o que der mais contraste
function bestOn(bg) { return cr('#ffffff', bg) >= cr('#000000', bg) ? '#ffffff' : '#111417'; }

function blockFor(entry, mode, t) {
  const darkTheme = entry.dark;
  const primary = t.primary, accent1 = t.accent1;
  let c;
  if (mode === 'light') {
    if (!darkTheme) {
      c = {
        bg: t.bgMain, surface: t.surface, surface_2: t.bgAlt,
        text: t.text, muted: t.muted, border: mix(t.text, t.bgMain, 16),
        code_bg: mix(t.bgMain, t.surface, 50),
        accent: t.primary, accent_strong: mix(t.primary, t.text, 84), accent_on: onColor(t.primary),
        accent_2: t.accent1, accent_2_strong: mix(t.accent1, t.text, 84), accent_2_on: onColor(t.accent1),
      };
    } else {
      // tema escuro: modo claro derivado
      const bg = mix('#ffffff', t.primary, 96);
      c = {
        bg, surface: mix(bg, t.primary, 90), surface_2: mix(bg, t.primary, 82),
        text: mix(t.primary, '#000000', 55), muted: mix(t.primary, bg, 45),
        border: mix(t.primary, bg, 72),
        code_bg: mix(bg, t.surface, 50),
        accent: t.primary, accent_strong: mix(t.primary, '#000000', 80), accent_on: onColor(t.primary),
        accent_2: mix(t.accent1, '#000000', 72), accent_2_strong: mix(t.accent1, '#000000', 60), accent_2_on: onColor(mix(t.accent1, '#000000', 72)),
      };
    }
  } else if (darkTheme) {
    c = {
      bg: t.bgMain, surface: t.surface, surface_2: t.bgAlt,
      text: t.text, muted: t.muted, border: mix(t.text, t.bgMain, 18),
      code_bg: mix(t.bgMain, t.surface, 50),
      accent: t.primary, accent_strong: mix(t.primary, '#ffffff', 22), accent_on: onColor(t.primary),
      accent_2: t.accent1, accent_2_strong: mix(t.accent1, '#ffffff', 22), accent_2_on: onColor(t.accent1),
    };
  } else {
    // tema claro: modo escuro derivado — fundo escuro neutro com um toque
    // do primary, texto claro com o mesmo toque.
    const bg = mix('#0B0D10', primary, 92);
    c = {
      bg, surface: mix('#12151A', primary, 90), surface_2: mix('#1A1E25', primary, 88),
      text: mix('#E8ECF2', primary, 92), muted: mix('#98A1AD', primary, 90),
      border: mix('#242931', primary, 92),
      code_bg: mix('#08090B', primary, 95),
      accent: primary,
      accent_strong: mix(primary, '#ffffff', 20), accent_on: onColor(primary),
      accent_2: accent1, accent_2_strong: mix(accent1, '#ffffff', 20), accent_2_on: onColor(accent1),
    };
  }

  // --- ajustes de contraste (WCAG) -------------------------------------
  // texto 4.5 contra os três fundos (passa contra todos ao mesmo tempo)
  c.text = ensureMany(c.text, [c.bg, c.surface, c.surface_2], 4.5);
  // texto suave 3.0 contra bg e surface
  c.muted = ensureMany(c.muted, [c.bg, c.surface], 3.0);
  // destaques 3.0 contra bg e surface
  c.accent = ensureMany(c.accent, [c.bg, c.surface], 3.0);
  c.accent_2 = ensureMany(c.accent_2, [c.bg, c.surface], 3.0);
  // texto sobre destaque 4.5: primeiro escolhe o melhor lado,
  // depois clareia/escurece se esse lado não chegar (muitos âmbares
  // precisam de texto preto, não branco)
  c.accent_on = ensureContrast(bestOn(c.accent), c.accent, 4.5);
  c.accent_2_on = ensureContrast(bestOn(c.accent_2), c.accent_2, 4.5);
  // destaques fortes 3.0 contra bg
  c.accent_strong = ensureContrast(c.accent_strong, c.bg, 3.0);
  c.accent_2_strong = ensureContrast(c.accent_2_strong, c.bg, 3.0);
  return c;
}

function yamlBlock(key, entry) {
  const lines = [];
  lines.push(`${key}:`);
  lines.push(`  label: "${entry.label}"`);
  lines.push(`  swatch: "${entry.swatch}"`);
  for (const mode of ['light', 'dark']) {
    lines.push(`  ${mode}:`);
    const c = blockFor(entry, mode, entry.t);
    for (const [k, v] of Object.entries(c)) lines.push(`    ${k}: "${v}"`);
  }
  return lines.join('\n');
}

const THEMES = [
  { key: 'tech-saas', label: 'Tech / SaaS (Padrão)', swatch: '🟦', dark: false, t: { bgMain: '#F8FAFC', bgAlt: '#EFF6FF', surface: '#FFFFFF', primary: '#2563EB', accent1: '#06B6D4', accent2: '#6366F1', text: '#0F172A', muted: '#64748B' } },
  { key: 'dark-creative', label: 'Dark Criativo', swatch: '🌙', dark: true, t: { bgMain: '#0B0F19', bgAlt: '#111827', surface: '#1E293B', primary: '#8B5CF6', accent1: '#F59E0B', accent2: '#EC4899', text: '#F8FAFC', muted: '#94A3B8' } },
  { key: 'education-culture', label: 'Educação / Cultura', swatch: '📚', dark: false, t: { bgMain: '#FAF7F2', bgAlt: '#F1ECE1', surface: '#FFFFFF', primary: '#1E3A8A', accent1: '#D97706', accent2: '#0F766E', text: '#1C1917', muted: '#57534E' } },
  { key: 'health-wellness', label: 'Saúde / Bem-Estar', swatch: '🩺', dark: false, t: { bgMain: '#F4F9F8', bgAlt: '#E6F2F0', surface: '#FFFFFF', primary: '#0D9488', accent1: '#38BDF8', accent2: '#10B981', text: '#134E4A', muted: '#5F7A78' } },
  { key: 'finance-corporate', label: 'Finanças / Corporativo', swatch: '💼', dark: false, t: { bgMain: '#F3F4F6', bgAlt: '#E5E7EB', surface: '#FFFFFF', primary: '#111827', accent1: '#059669', accent2: '#2563EB', text: '#111827', muted: '#4B5563' } },
  { key: 'ecommerce-minimal', label: 'E-Commerce Minimal', swatch: '🛍️', dark: false, t: { bgMain: '#FFFFFF', bgAlt: '#F5F5F4', surface: '#FAFAF9', primary: '#18181B', accent1: '#C2410C', accent2: '#A16207', text: '#18181B', muted: '#71717A' } },
  { key: 'gastronomy-cafe', label: 'Gastronomia / Café', swatch: '☕', dark: false, t: { bgMain: '#FFFBF5', bgAlt: '#F5ECE1', surface: '#FFFFFF', primary: '#7C2D12', accent1: '#15803D', accent2: '#D97706', text: '#29150E', muted: '#6E554B' } },
  { key: 'sustainability', label: 'Sustentabilidade', swatch: '🌿', dark: false, t: { bgMain: '#F6F8F5', bgAlt: '#E9F0E6', surface: '#FFFFFF', primary: '#166534', accent1: '#84CC16', accent2: '#0284C7', text: '#14261B', muted: '#4D6656' } },
  { key: 'architecture-engineering', label: 'Arquitetura / Engenharia', swatch: '🏗️', dark: false, t: { bgMain: '#F4F4F5', bgAlt: '#E4E4E7', surface: '#FFFFFF', primary: '#27272A', accent1: '#B45309', accent2: '#475569', text: '#18181B', muted: '#52525B' } },
  { key: 'gaming-esports', label: 'Gaming / Esports', swatch: '🎮', dark: true, t: { bgMain: '#09090B', bgAlt: '#121216', surface: '#1C1C22', primary: '#EC4899', accent1: '#22D3EE', accent2: '#A855F7', text: '#FAFAFA', muted: '#A1A1AA' } },
  { key: 'legal-consulting', label: 'Jurídico / Consultoria', swatch: '⚖️', dark: false, t: { bgMain: '#F8F7F4', bgAlt: '#EFECE6', surface: '#FFFFFF', primary: '#172554', accent1: '#A16207', accent2: '#4B5563', text: '#1E293B', muted: '#64748B' } },
  { key: 'real-estate', label: 'Imobiliária / Interiores', swatch: '🏠', dark: false, t: { bgMain: '#F9FAFB', bgAlt: '#F0FDFA', surface: '#FFFFFF', primary: '#0F766E', accent1: '#D97706', accent2: '#B45309', text: '#1F2937', muted: '#6B7280' } },
  { key: 'fitness-sports', label: 'Fitness / Desporto', swatch: '🏋️', dark: true, t: { bgMain: '#111214', bgAlt: '#181A1F', surface: '#22252C', primary: '#EF4444', accent1: '#FACC15', accent2: '#38BDF8', text: '#FFFFFF', muted: '#9CA3AF' } },
  { key: 'kids-learning', label: 'Infantil / Educativo', swatch: '🧸', dark: false, t: { bgMain: '#FFFDF7', bgAlt: '#EFF6FF', surface: '#FFFFFF', primary: '#0284C7', accent1: '#F97316', accent2: '#22C55E', text: '#1E293B', muted: '#475569' } },
  { key: 'digital-brutalism', label: 'Brutalismo Digital', swatch: '🧱', dark: false, t: { bgMain: '#E5E5E5', bgAlt: '#D4D4D4', surface: '#FFFFFF', primary: '#000000', accent1: '#FF3B00', accent2: '#1D4ED8', text: '#000000', muted: '#404040' } },
];

const header = `# Catálogo de paletas de cor.
#
# Cada paleta define o fundo principal (--bg e superfícies), o texto e os
# destaques que combinam com esse fundo, para o modo claro e para o modo
# escuro. O \`_includes/theme-tokens.html\` lê este ficheiro e injeta os tokens
# no <head>; o \`theme.css\` fica apenas como reserva.
#
# \`label\` e \`swatch\` aparecem no CMS (a amostra é o quadrado colorido do
# label). Para acrescentar uma paleta, copie um bloco, mude a chave, o label,
# o swatch e as cores, e acrescente a chave em \`tools/setup.mjs\` (PALETTES),
# em \`admin/config.yml\` e em \`admin/theme-studio-data.js\`.
#
# Os 15 primeiros temas são os temas por setor dados pelo dono do site
# (Tech/SaaS é o padrão). Cada tema define, no seu modo próprio, bg, fundo
# alternativo (surface_2), superfície, destaque principal e dois destaques
# secundários. O outro modo deriva-se dessas cores para continuar legível.
# A paleta "ardosia" (Ardósia e Terracota Suave) mantém-se como estava,
# exceto três ajustes mínimos para passar no contraste: no claro a terracota
# passa de #D96B43 para #C8623E e o texto sobre ela de branco para #1A120C;
# no escuro o texto sobre o destaque 2 passa de #F2ECE6 para #FFFFFF.

tech-saas:
  label: "Tech / SaaS (Padrão)"
  swatch: "🟦"
  light:
    bg: "#F8FAFC"
    surface: "#FFFFFF"
    surface_2: "#EFF6FF"
    text: "#0F172A"
    muted: "#64748B"
    border: "#DBE3EF"
    code_bg: "#EEF3FA"
    accent: "#2563EB"
    accent_strong: "#1D4ED8"
    accent_on: "#FFFFFF"
    accent_2: "#4F46E5"
    accent_2_strong: "#4338CA"
    accent_2_on: "#FFFFFF"
  dark:
    bg: "#0A101C"
    surface: "#111A28"
    surface_2: "#182233"
    text: "#E8EDF6"
    muted: "#93A1B5"
    border: "#1F2A3B"
    code_bg: "#0E1624"
    accent: "#2563EB"
    accent_strong: "#60A5FA"
    accent_on: "#FFFFFF"
    accent_2: "#818CF8"
    accent_2_strong: "#A5B4FC"
    accent_2_on: "#0F172A"
`;

const rest = THEMES.slice(1).map((e) => yamlBlock(e.key, e)).join('\n\n');

// ardosia: copia o bloco atual e aplica só os 3 ajustes de contraste;
// personalizar mantém-se igual.
const ardosia = block('ardosia')
  .replace(/accent: "#D96B43"/, 'accent: "#C8623E"')
  .replace(/accent_on: "#FFFFFF"/, 'accent_on: "#1A120C"')
  .replace(/accent_2_on: "#F2ECE6"/, 'accent_2_on: "#FFFFFF"');
const personalizar = block('personalizar');

const out = header + '\n' + rest + '\n\n' + ardosia + '\n\n' + personalizar + '\n';
fs.writeFileSync(FILE, out, 'utf8');
console.log('escrito', FILE, out.length, 'bytes');
console.log('paletas:', THEMES.map((t) => t.key).join(', '), '+ ardosia, personalizar');
