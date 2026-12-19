// TypeScript port of Lyricify Lyrics Helper Decrypter/Qrc/XmlUtils.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: System.Xml.XmlDocument is replaced by the minimal XML tree parser
// below (elements, attributes, text, CDATA; comments, processing instructions
// and DOCTYPE are skipped), so it runs in browsers and Node alike. Like
// XmlDocument.LoadXml it decodes entities but does not normalize whitespace in
// attribute values (QRC's LyricContent keeps its line breaks). `create` throws
// when both attempts fail to parse, as LoadXml does. .NET `\w`/`\s` are Unicode
// classes here too, and `Match.Result` substitutions ($1, $$, …) are emulated.

export interface XmlNode {
  /** Element name as written (prefix included), or '#document'. */
  name: string;
  attributes: Map<string, string>;
  children: (XmlNode | string)[];
}

const W = String.raw`[\p{L}\p{Mn}\p{Nd}\p{Pc}]`;
const S = String.raw`\s`;
const AMP_REGEX = /&(?![a-zA-Z]{2,6};|#[0-9]{2,4};)/g;
const QUOT_REGEX = new RegExp(
  String.raw`(${S}+(?:${W}|[:.\-])+${S}*=${S}*")(([^"]*)((")((?!${S}+(?:${W}|[:.\-])+${S}*=${S}*"|${S}*(?:\/?|\?)>))[^"]*)*)"`,
  'gu',
);

export function create(content: string): XmlNode {
  content = removeIllegalContent(content);
  content = replaceAmp(content);
  const replaced = replaceQuot(content);
  try {
    return loadXml(replaced);
  } catch {
    return loadXml(content);
  }
}

function replaceAmp(content: string): string {
  // replace & symbol
  return content.replace(AMP_REGEX, '&amp;');
}

/** .NET `Match.Result(replacement)`: expands $n, ${n}, $$, $&, $`, $', $+ and $_. */
function matchResult(m: RegExpExecArray, input: string, replacement: string): string {
  return replacement.replace(/\$(\$|&|`|'|\+|_|\{(\d+)\}|(\d+))/g, (tok, kind: string, braced?: string, plain?: string) => {
    if (kind === '$') return '$';
    if (kind === '&') return m[0];
    if (kind === '`') return input.slice(0, m.index);
    if (kind === "'") return input.slice(m.index + m[0].length);
    if (kind === '+') return m[m.length - 1] ?? '';
    if (kind === '_') return input;
    const n = Number(braced ?? plain);
    if (braced === undefined) {
      // .NET takes the longest digit run that names an existing group.
      for (let len = plain!.length; len > 0; len--) {
        const g = Number(plain!.slice(0, len));
        if (g < m.length) return (m[g] ?? '') + plain!.slice(len);
      }
      return tok;
    }
    return n < m.length ? (m[n] ?? '') : tok;
  });
}

function replaceQuot(content: string): string {
  let sb = '';
  let currentPos = 0;
  QUOT_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = QUOT_REGEX.exec(content))) {
    if (match[0].length === 0) {
      QUOT_REGEX.lastIndex++;
      continue;
    }
    sb += content.substring(currentPos, match.index);
    const f = matchResult(match, content, match[1] + match[2].replaceAll('"', '&quot;').replaceAll('<', '&lt;')) + '"';
    sb += f;
    currentPos = match.index + match[0].length;
  }
  sb += content.substring(currentPos);
  return sb;
}

function removeIllegalContent(content: string): string {
  let left = 0;
  let i = 0;
  while (i < content.length) {
    if (content[i] === '<') left = i;
    // 闭区间
    if (i > 0 && content[i] === '>' && content[i - 1] === '/') {
      const part = content.substring(left, i + 1);
      // 存在有且只有一个等号
      if (part.includes('=') && part.indexOf('=') === part.lastIndexOf('=')) {
        // 等号和左括号之间没有空格 <a="b" />
        const part1 = content.substr(left, part.indexOf('='));
        if (!part1.trim().includes(' ')) {
          content = content.substring(0, left) + content.substring(i + 1);
          i = 0;
          continue;
        }
      }
    }
    i++;
  }
  return content.trim();
}

export function recursionFindElement(xmlNode: XmlNode, mappingDict: Record<string, string>, resDict: Map<string, XmlNode>): void {
  const value = Object.hasOwn(mappingDict, xmlNode.name) ? mappingDict[xmlNode.name] : undefined;
  if (value !== undefined) resDict.set(value, xmlNode);
  for (const child of xmlNode.children) if (typeof child !== 'string') recursionFindElement(child, mappingDict, resDict);
}

/** `XmlNode.InnerText`: all descendant text and CDATA, in order. */
export function innerText(node: XmlNode): string {
  let s = '';
  for (const c of node.children) s += typeof c === 'string' ? c : innerText(c);
  return s;
}

// --- minimal XML parser ------------------------------------------------------

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (all, e: string) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(cp);
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e] ?? all;
  });
}

const NAME = /^[^\s/>=]+/;

/** Parse a document; throws on malformed markup (unclosed or mismatched tags, stray `<`). */
export function loadXml(xml: string): XmlNode {
  const doc: XmlNode = { name: '#document', attributes: new Map(), children: [] };
  const stack: XmlNode[] = [doc];
  let i = 0;
  let sawRoot = false;
  const top = () => stack[stack.length - 1];
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    const textEnd = lt === -1 ? xml.length : lt;
    if (textEnd > i) {
      const text = xml.slice(i, textEnd);
      if (stack.length === 1) {
        if (text.trim()) throw new Error('text outside the root element');
      } else top().children.push(decodeEntities(text));
    }
    if (lt === -1) break;
    i = lt;
    if (xml.startsWith('<!--', i)) {
      const e = xml.indexOf('-->', i + 4);
      if (e === -1) throw new Error('unterminated comment');
      i = e + 3;
    } else if (xml.startsWith('<![CDATA[', i)) {
      const e = xml.indexOf(']]>', i + 9);
      if (e === -1) throw new Error('unterminated CDATA');
      if (stack.length === 1) throw new Error('CDATA outside the root element');
      top().children.push(xml.slice(i + 9, e));
      i = e + 3;
    } else if (xml.startsWith('<?', i)) {
      const e = xml.indexOf('?>', i + 2);
      if (e === -1) throw new Error('unterminated processing instruction');
      i = e + 2;
    } else if (xml.startsWith('<!', i)) {
      const e = xml.indexOf('>', i + 2);
      if (e === -1) throw new Error('unterminated declaration');
      i = e + 1;
    } else if (xml.startsWith('</', i)) {
      const e = xml.indexOf('>', i + 2);
      if (e === -1) throw new Error('unterminated end tag');
      const name = xml.slice(i + 2, e).trim();
      const open = stack.pop();
      if (!open || open === doc || open.name !== name) throw new Error(`mismatched end tag </${name}>`);
      i = e + 1;
    } else {
      // Start tag.
      let j = i + 1;
      const nameMatch = NAME.exec(xml.slice(j));
      if (!nameMatch) throw new Error('invalid start tag');
      const node: XmlNode = { name: nameMatch[0], attributes: new Map(), children: [] };
      j += nameMatch[0].length;
      let selfClosing = false;
      for (;;) {
        while (j < xml.length && /\s/.test(xml[j])) j++;
        if (j >= xml.length) throw new Error('unterminated start tag');
        if (xml[j] === '>') {
          j++;
          break;
        }
        if (xml.startsWith('/>', j)) {
          selfClosing = true;
          j += 2;
          break;
        }
        const an = NAME.exec(xml.slice(j));
        if (!an) throw new Error('invalid attribute');
        j += an[0].length;
        while (/\s/.test(xml[j] ?? '')) j++;
        if (xml[j] !== '=') throw new Error('attribute without value');
        j++;
        while (/\s/.test(xml[j] ?? '')) j++;
        const q = xml[j];
        if (q !== '"' && q !== "'") throw new Error('unquoted attribute');
        const end = xml.indexOf(q, j + 1);
        if (end === -1) throw new Error('unterminated attribute');
        const raw = xml.slice(j + 1, end);
        if (raw.includes('<')) throw new Error("'<' in attribute value");
        if (node.attributes.has(an[0])) throw new Error('duplicate attribute');
        node.attributes.set(an[0], decodeEntities(raw));
        j = end + 1;
      }
      if (stack.length === 1) {
        if (sawRoot) throw new Error('multiple root elements');
        sawRoot = true;
      }
      top().children.push(node);
      if (!selfClosing) stack.push(node);
      i = j;
    }
  }
  if (stack.length !== 1) throw new Error('unclosed element');
  if (!sawRoot) throw new Error('no root element');
  return doc;
}
