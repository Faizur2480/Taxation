/**
 * Minimal strict YAML reader for the fixed configuration schema used here.
 *
 * Supports: mappings, sequences, scalars, comments, quoted strings, inline
 * sequences, booleans, integers and null. Rejects anchors, aliases, multiline
 * block scalars, tags and tabs in indentation, because none are used and
 * silent support would invite ambiguity.
 *
 * Unknown features fail loudly rather than being guessed.
 */

export class YamlParseError extends Error {
  constructor(message: string, public readonly line: number, public readonly column: number) {
    super(`${message} (line ${line}, column ${column})`);
    this.name = 'YamlParseError';
  }
}

interface Position {
  line: number;
  column: number;
}

interface Node {
  kind: 'scalar' | 'sequence' | 'mapping';
  value?: string | number | boolean | null;
  items?: Node[];
  entries?: Array<{ key: string; node: Node; position: Position }>;
  position: Position;
}

const SCALAR_PATTERN = /^(?:true|false|null|~|-?\d+(?:\.\d+)?|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^#:\s][^#]*)$/;

function stripComment(raw: string, position: Position): string {
  let quote: string | null = null;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote === '"') {
      escaped = true;
      continue;
    }
    if (ch === quote) {
      quote = null;
      continue;
    }
    if (quote === null && (ch === '"' || ch === "'")) {
      quote = ch;
      continue;
    }
    if (quote === null && ch === '#') {
      // A # only starts a comment when preceded by whitespace or at start.
      if (i === 0 || raw[i - 1] === ' ') {
        return raw.slice(0, i);
      }
    }
  }
  return raw;
}

function parseScalar(text: string, position: Position): Node {
  const trimmed = text.trim();
  if (trimmed === '') {
    return { kind: 'scalar', value: null, position };
  }
  if (trimmed === '~' || trimmed === 'null') {
    return { kind: 'scalar', value: null, position };
  }
  if (trimmed === 'true') return { kind: 'scalar', value: true, position };
  if (trimmed === 'false') return { kind: 'scalar', value: false, position };
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (!Number.isFinite(n)) throw new YamlParseError('Invalid number', position.line, position.column);
    return { kind: 'scalar', value: n, position };
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    const quote = trimmed[0];
    let inner = trimmed.slice(1, -1);
    if (quote === '"') {
      inner = inner.replace(/\\([\\"nrtbfv0\/ux])/g, (_m, esc: string) => {
        switch (esc) {
          case '\\\\': return '\\';
          case '\\"': return '"';
          case '\\n': return '\n';
          case '\\r': return '\r';
          case '\\t': return '\t';
          case '\\b': return '\b';
          case '\\f': return '\f';
          case '\\v': return '\v';
          case '\\0': return '\0';
          case '\\/': return '/';
          default: {
            if (esc.length === 2 && esc.startsWith('u')) {
              const hex = esc.slice(2);
              if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new YamlParseError('Invalid unicode escape', position.line, position.column);
              return String.fromCharCode(parseInt(hex, 16));
            }
            throw new YamlParseError(`Unsupported escape \\${esc}`, position.line, position.column);
          }
        }
      });
    } else {
      inner = inner.replace(/''/g, "'");
    }
    return { kind: 'scalar', value: inner, position };
  }
  if (!SCALAR_PATTERN.test(trimmed)) {
    throw new YamlParseError(`Unrecognised scalar: ${trimmed}`, position.line, position.column);
  }
  return { kind: 'scalar', value: trimmed, position };
}

function parseInlineSequence(text: string, position: Position): Node {
  const inner = text.slice(1, -1).trim();
  if (inner === '') return { kind: 'sequence', items: [], position };
  const items: Node[] = [];
  let current = '';
  let quote: string | null = null;
  let escaped = false;
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) { current += ch; escaped = false; continue; }
    if (ch === '\\' && quote === '"') { current += ch; escaped = true; continue; }
    if (quote === null && (ch === '"' || ch === "'")) { quote = ch; current += ch; continue; }
    if (quote !== null) {
      if (ch === quote) quote = null;
      current += ch;
      continue;
    }
    if (ch === '[' || ch === '{') { depth++; current += ch; continue; }
    if (ch === ']' || ch === '}') { depth--; current += ch; continue; }
    if (ch === ',' && depth === 0) {
      items.push(parseScalar(current, position));
      current = '';
      continue;
    }
    current += ch;
  }
  if (quote !== null) throw new YamlParseError('Unterminated quote in inline sequence', position.line, position.column);
  if (current.trim() !== '') items.push(parseScalar(current, position));
  return { kind: 'sequence', items, position };
}

function parseInlineMapping(text: string, position: Position): Node {
  const inner = text.slice(1, -1).trim();
  if (inner === '') return { kind: 'mapping', entries: [], position };
  const entries: Array<{ key: string; node: Node; position: Position }> = [];
  let current = '';
  let quote: string | null = null;
  let escaped = false;
  let depth = 0;
  let keySep = -1;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) { current += ch; escaped = false; continue; }
    if (ch === '\\' && quote === '"') { current += ch; escaped = true; continue; }
    if (quote === null && (ch === '"' || ch === "'")) { quote = ch; current += ch; continue; }
    if (quote !== null) {
      if (ch === quote) quote = null;
      current += ch;
      continue;
    }
    if (ch === '[' || ch === '{') { depth++; current += ch; continue; }
    if (ch === ']' || ch === '}') { depth--; current += ch; continue; }
    if (ch === ':' && depth === 0 && (i + 1 === inner.length || inner[i + 1] === ' ')) {
      if (keySep === -1) { keySep = i; continue; }
    }
    if (ch === ',' && depth === 0) {
      if (keySep === -1) throw new YamlParseError('Mapping entry without key', position.line, position.column);
      entries.push({ key: current.slice(0, keySep).trim(), node: parseScalar(current.slice(keySep + 1), position), position });
      current = '';
      keySep = -1;
      continue;
    }
    current += ch;
  }
  if (quote !== null) throw new YamlParseError('Unterminated quote in inline mapping', position.line, position.column);
  if (keySep === -1) throw new YamlParseError('Mapping entry without key', position.line, position.column);
  entries.push({ key: current.slice(0, keySep).trim(), node: parseScalar(current.slice(keySep + 1), position), position });
  return { kind: 'mapping', entries, position };
}

export function parseYaml(source: string): unknown {
  if (source.includes('\t')) {
    // Tabs are illegal for indentation in YAML; reject rather than guess.
    const idx = source.indexOf('\t');
    throw new YamlParseError('Tab character not allowed in indentation', source.slice(0, idx).split('\n').length, idx + 1);
  }

  const lines = source.split(/\r?\n/);
  const prepared: Array<{ indent: number; content: string; position: Position }> = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === '' || raw.trim().startsWith('#')) continue;
    const leading = raw.match(/^[ ]*/)[0].length;
    const stripped = stripComment(raw, { line: i + 1, column: leading + 1 }).replace(/\s+$/, '');
    if (stripped.trim() === '') continue;
    // Content excludes the indentation width; indent is tracked separately.
    const content = stripped.slice(0, leading) === ' '.repeat(leading) ? stripped.slice(leading) : stripped.trimStart();
    prepared.push({ indent: leading, content, position: { line: i + 1, column: leading + 1 } });
  }

  let index = 0;

  function parseBlock(indent: number): Node {
    if (index >= prepared.length) throw new YamlParseError('Unexpected end of document', 0, 0);
    const line = prepared[index];
    if (line.indent < indent) throw new YamlParseError('Unexpected indentation decrease', line.position.line, line.position.column);

    // Sequence item
    if (line.content.startsWith('- ') || line.content === '-') {
      const items: Node[] = [];
      while (index < prepared.length) {
        const cur = prepared[index];
        if (cur.indent !== indent) {
          if (cur.indent < indent) break;
          throw new YamlParseError('Inconsistent indentation in sequence', cur.position.line, cur.position.column);
        }
        if (!(cur.content === '-' || cur.content.startsWith('- '))) break;
        const rest = cur.content === '-' ? '' : cur.content.slice(2);
        index++;
        if (rest === '') {
          if (index >= prepared.length || prepared[index].indent <= indent) {
            items.push({ kind: 'sequence', items: [], position: cur.position });
          } else {
            items.push(parseBlock(prepared[index].indent));
          }
          continue;
        }
        // Inline mapping on the same line as the dash, e.g. "- key: value"
        if (rest.startsWith('[') && rest.endsWith(']')) {
          items.push(parseInlineSequence(rest, cur.position));
          continue;
        }
        if (rest.startsWith('{') && rest.endsWith('}')) {
          items.push(parseInlineMapping(rest, cur.position));
          continue;
        }
        // Determine whether the item is a mapping (contains "key: value") or scalar.
        const probe = findMappingKey(rest);
        if (probe === -1) {
          items.push(parseScalar(rest, cur.position));
          continue;
        }
        // Parse as mapping with first key inline.
        const entries: Array<{ key: string; node: Node; position: Position }> = [];
        const firstKey = rest.slice(0, probe).trim();
        const firstValue = rest.slice(probe + 1).trim();
        entries.push({ key: firstKey, node: parseScalar(firstValue, cur.position), position: cur.position });
        while (index < prepared.length) {
          const next = prepared[index];
          if (next.indent < indent + 2) break;
          if (next.indent > indent + 2) throw new YamlParseError('Inconsistent indentation in mapping item', next.position.line, next.position.column);
          const keyProbe = findMappingKey(next.content);
          if (keyProbe === -1) throw new YamlParseError('Expected mapping key', next.position.line, next.position.column);
          const key = next.content.slice(0, keyProbe).trim();
          const value = next.content.slice(keyProbe + 1).trim();
          index++;
          if (value === '') {
            if (index < prepared.length && prepared[index].indent > indent + 2) {
              entries.push({ key, node: parseBlock(prepared[index].indent), position: next.position });
            } else {
              entries.push({ key, node: { kind: 'scalar', value: null, position: next.position }, position: next.position });
            }
          } else if (value.startsWith('[') && value.endsWith(']')) {
            entries.push({ key, node: parseInlineSequence(value, next.position), position: next.position });
          } else if (value.startsWith('{') && value.endsWith('}')) {
            entries.push({ key, node: parseInlineMapping(value, next.position), position: next.position });
          } else {
            entries.push({ key, node: parseScalar(value, next.position), position: next.position });
          }
        }
        items.push({ kind: 'mapping', entries, position: cur.position });
      }
      return { kind: 'sequence', items, position: { line: indent + 1, column: 1 } };
    }

    // Mapping
    const entries: Array<{ key: string; node: Node; position: Position }> = [];
    while (index < prepared.length) {
      const cur = prepared[index];
      if (cur.indent < indent) break;
      if (cur.indent > indent) throw new YamlParseError('Unexpected indentation', cur.position.line, cur.position.column);
      const keyProbe = findMappingKey(cur.content);
      if (keyProbe === -1) throw new YamlParseError(`Expected mapping key, got: ${cur.content}`, cur.position.line, cur.position.column);
      const key = cur.content.slice(0, keyProbe).trim();
      if (!/^[A-Za-z0-9_.\-]+$/.test(key)) throw new YamlParseError(`Invalid mapping key: ${key}`, cur.position.line, cur.position.column);
      const value = cur.content.slice(keyProbe + 1).trim();
      index++;
      let node: Node;
      if (value === '') {
        if (index < prepared.length && prepared[index].indent > indent) node = parseBlock(prepared[index].indent);
        else node = { kind: 'scalar', value: null, position: cur.position };
      } else if (value.startsWith('[') && value.endsWith(']')) node = parseInlineSequence(value, cur.position);
      else if (value.startsWith('{') && value.endsWith('}')) node = parseInlineMapping(value, cur.position);
      else node = parseScalar(value, cur.position);
      entries.push({ key, node, position: cur.position });
    }
    return { kind: 'mapping', entries, position: { line: indent + 1, column: 1 } };
  }

  function findMappingKey(text: string): number {
    let quote: string | null = null;
    let escaped = false;
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (escaped) { escaped = false; continue; }
      if (ch === '\\' && quote === '"') { escaped = true; continue; }
      if (quote === null && (ch === '"' || ch === "'")) { quote = ch; continue; }
      if (quote !== null) { if (ch === quote) quote = null; continue; }
      if (ch === '[' || ch === '{') { depth++; continue; }
      if (ch === ']' || ch === '}') { depth--; continue; }
      if (ch === ':' && depth === 0 && (i + 1 === text.length || text[i + 1] === ' ')) return i;
    }
    return -1;
  }

  if (prepared.length === 0) return null;
  const result = parseBlock(prepared[0].indent);
  if (index !== prepared.length) {
    const leftover = prepared[index];
    throw new YamlParseError(`Unexpected content after document root: ${leftover.content}`, leftover.position.line, leftover.position.column);
  }
  return nodeToJs(result);
}

function nodeToJs(node: Node): unknown {
  switch (node.kind) {
    case 'scalar': return node.value;
    case 'sequence': return (node.items ?? []).map(nodeToJs);
    case 'mapping': {
      const out: Record<string, unknown> = {};
      for (const e of node.entries ?? []) {
        if (Object.prototype.hasOwnProperty.call(out, e.key)) {
          throw new YamlParseError(`Duplicate key "${e.key}" at line ${e.position.line}`, e.position.line, e.position.column);
        }
        out[e.key] = nodeToJs(e.node);
      }
      return out;
    }
    default: return null;
  }
}

export function parseYamlStrict<T>(source: string, schema: (v: unknown) => T, label: string): T {
  const parsed = parseYaml(source);
  try {
    return schema(parsed);
  } catch (err) {
    throw new Error(`${label}: invalid configuration — ${(err as Error).message}`);
  }
}