import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = require(path.join(ROOT, 'admin', 'theme-studio-data.js'));

function readYaml(file) {
  return yaml.load(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}

const config = readYaml('admin/config.yml');
const theme = readYaml('_data/theme.yml');
const palettes = readYaml('_data/palettes.yml');
const fonts = readYaml('_data/fonts.yml');
const errors = [];
const warnings = [];

const themeCollection = config.collections.find((collection) => collection.name === 'theme');
const themeFile = themeCollection && themeCollection.files.find((file) => file.name === 'theme');
const themeFields = themeFile ? themeFile.fields : [];
const fieldNames = themeFields.map((field) => field.name);

const labelKeys = Object.keys(DATA.labels || {});
const defaultKeys = Object.keys(DATA.defaults || {});
const templateFields = DATA.templateFields || [];
const paletteFields = DATA.paletteFields || [];
const globalFields = DATA.globalFields || [];
const resetFields = [...new Set([...templateFields, ...paletteFields, ...globalFields])];

for (const name of fieldNames) {
  if (!DATA.labels[name]) errors.push(`Campo do tema sem entrada em labels: ${name}`);
  if (!(name in DATA.defaults)) errors.push(`Campo do tema sem default: ${name}`);
  const field = themeFields.find((item) => item.name === name);
  if (!field.hint || !String(field.hint).trim()) errors.push(`Campo do tema sem hint: ${name}`);
}
for (const name of labelKeys) {
  if (!fieldNames.includes(name)) errors.push(`Label do Estúdio sem campo no config: ${name}`);
}
for (const name of defaultKeys) {
  if (!fieldNames.includes(name)) errors.push(`Default do Estúdio sem campo no config: ${name}`);
}

const missingFromCategories = fieldNames.filter(
  (name) => name !== 'template' && name !== 'palette' && !resetFields.includes(name),
);
if (missingFromCategories.length) {
  errors.push(`Campos sem categoria de reset: ${missingFromCategories.join(', ')}`);
}
for (const name of resetFields) {
  if (!fieldNames.includes(name)) errors.push(`Campo de reset inexistente no config: ${name}`);
}

for (const group of DATA.groups || []) {
  if (!fieldNames.includes(group.start)) errors.push(`Grupo ${group.id} começa num campo inexistente: ${group.start}`);
}

const configTemplates = themeFields.find((field) => field.name === 'template')?.options?.map((item) => item.value) || [];
const configPalettes = themeFields.find((field) => field.name === 'palette')?.options?.map((item) => item.value) || [];
const studioTemplates = (DATA.templates || []).map((item) => item.value);
const studioPalettes = (DATA.palettes || []).map((item) => item.value);

for (const value of configTemplates) {
  if (!studioTemplates.includes(value)) errors.push(`Template do config fora do catálogo: ${value}`);
}
for (const value of studioTemplates) {
  if (!configTemplates.includes(value)) errors.push(`Template do catálogo fora do config: ${value}`);
}
for (const value of configPalettes) {
  if (!studioPalettes.includes(value)) errors.push(`Paleta do config fora do catálogo: ${value}`);
}
for (const value of studioPalettes) {
  if (!configPalettes.includes(value)) errors.push(`Paleta do catálogo fora do config: ${value}`);
}
for (const key of Object.keys(palettes || {})) {
  if (!studioPalettes.includes(key)) errors.push(`Paleta de _data/palettes.yml fora do catálogo: ${key}`);
}

const settingsCollection = config.collections.find((collection) => collection.name === 'settings');
const general = settingsCollection && settingsCollection.files.find((file) => file.name === 'general');
const generalLabels = general ? general.fields.map((field) => field.label) : [];
for (const group of DATA.settingsGroups || []) {
  if (!generalLabels.includes(group.start)) errors.push(`Grupo de Geral começa numa label inexistente: ${group.start}`);
}

const fontKeys = Object.keys(fonts.fonts || {});
const fontOptions = themeFields
  .filter((field) => field.name === 'font_body' || field.name === 'font_headings')
  .flatMap((field) => field.options?.map((item) => item.value) || []);
for (const key of fontKeys) {
  if (!fontOptions.includes(key)) warnings.push(`Fonte de _data/fonts.yml fora dos selects: ${key}`);
}

if (theme.template && !studioTemplates.includes(theme.template)) {
  errors.push(`Template atual desconhecido: ${theme.template}`);
}
if (theme.palette && !studioPalettes.includes(theme.palette)) {
  errors.push(`Paleta atual desconhecida: ${theme.palette}`);
}
if (config.publish_mode !== 'editorial_workflow') {
  errors.push('publish_mode deixou de ser editorial_workflow.');
}
if (!config.backend || config.backend.name !== 'github') {
  errors.push('O backend do CMS deixou de ser github.');
}

if (warnings.length) {
  console.log('Avisos:');
  for (const warning of warnings) console.log(`- ${warning}`);
}
if (errors.length) {
  console.error('Erros:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `Estúdio de Tema válido: ${fieldNames.length} campos, ${studioTemplates.length} templates, ${studioPalettes.length} paletas, ${resetFields.length} campos com reset.`,
);
