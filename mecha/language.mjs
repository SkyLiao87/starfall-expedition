import {english} from './english.mjs?v=1';

const languageKey = 'starfall.language';
const han = /\p{Script=Han}/u;
const field = /\{(\d+)\}/g;
const regexEscape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phrases = new Map();
const templates = [];

for (const [source, result] of Object.entries(english)) {
  const pieces = source.split(field);
  if (pieces.length === 1) {
    phrases.set(source, result);
    continue;
  }
  const anchors = pieces.filter((_, index) => index % 2 === 0);
  const pattern = new RegExp('^' + anchors.map(regexEscape).join('(.*?)') + '$', 'u');
  const identifiers = pieces.filter((_, index) => index % 2 === 1);
  const hint = anchors.filter(piece => han.test(piece)).sort((a, b) => b.length - a.length)[0];
  const specificity = anchors.reduce((total, piece) => total + piece.length, 0);
  if (hint) templates.push({pattern, identifiers, result, hint, specificity});
}
templates.sort((a, b) => b.specificity - a.specificity);
const phrasePattern = new RegExp([...phrases.keys()].sort((a, b) => b.length - a.length).map(regexEscape).join('|'), 'gu');
const recent = new Map();

function storedLanguage() {
  try { return localStorage.getItem(languageKey) === 'zh' ? 'zh' : 'en'; }
  catch { return 'en'; }
}

export let language = storedLanguage();

export function switchLanguage() {
  language = language === 'en' ? 'zh' : 'en';
  try { localStorage.setItem(languageKey, language); } catch {}
}

export function applyDocumentLanguage() {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
}

function translate(source) {
  if (phrases.has(source)) return phrases.get(source);
  for (const {hint, pattern, identifiers, result} of templates) {
    if (!source.includes(hint)) continue;
    const values = pattern.exec(source);
    if (values) return result.replace(field, (_, id) => t(values[identifiers.indexOf(id) + 1]));
  }
  if (source.startsWith('· ')) return '· ' + t(source.slice(2));
  const clauses = source.split(' · ');
  if (clauses.length > 1) return [t(clauses[0]), ...clauses.slice(1).map(part => t('· ' + part))].join(' ');
  const sentences = source.match(/[^。]*。|[^。]+$/g);
  if (sentences?.length > 1) return sentences.map(part => t(part.trim())).join(' ');
  const result = source.replace(phrasePattern, phrase => phrases.get(phrase));
  return han.test(result) ? result : result.replaceAll('，', ', ').replaceAll('、', ', ').replaceAll('。', '. ').replaceAll('：', ': ').trimEnd();
}

export function t(value) {
  if (language !== 'en' || typeof value !== 'string' || !han.test(value)) return value;
  const key = value.trim().replace(/\s+/g, ' ');
  if (!recent.has(key)) {
    if (recent.size >= 1024) recent.clear();
    recent.set(key, translate(key));
  }
  return value.match(/^\s*/)[0] + recent.get(key) + value.match(/\s*$/)[0];
}

const textAttributes = ['title', 'alt', 'aria-label', 'aria-valuetext', 'placeholder', 'label'];

export function localizeTree(root) {
  if (language !== 'en') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = root; node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = t(node.nodeValue);
      if (value !== node.nodeValue) node.nodeValue = value;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      for (const name of textAttributes) {
        const value = node.getAttribute(name);
        const translated = t(value);
        if (translated !== value) node.setAttribute(name, translated);
      }
    }
  }
}

export function setMarkup(element, markup) {
  element.innerHTML = markup;
  localizeTree(element);
}
