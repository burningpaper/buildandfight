/**
 * Small helpers for cutting SVG out of the design pages: the design tools
 * (extract-design, extract-robots) both read markup the same way.
 */

/** The template writes viewBox as a placeholder attribute; turn it back. */
export function cleanMarkup(markup: string): string {
  return markup.replace(/sc-camel-view-box=/g, 'viewBox=');
}

/** Splits markup into its top-level elements, keeping each one's raw text. */
export function topLevelElements(markup: string): string[] {
  const elements: string[] = [];
  const tag = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g;
  let depth = 0;
  let start = 0;
  for (let m = tag.exec(markup); m; m = tag.exec(markup)) {
    const [, closing, , , selfClosing] = m;
    if (closing) {
      depth -= 1;
      if (depth === 0) elements.push(markup.slice(start, m.index + m[0].length).trim());
    } else {
      if (depth === 0) start = m.index;
      if (selfClosing) {
        if (depth === 0) elements.push(m[0]);
      } else depth += 1;
    }
  }
  return elements;
}

export function innerOf(element: string): string {
  return element.slice(element.indexOf('>') + 1, element.lastIndexOf('</'));
}

/** Gradient definitions by id, from the hidden <defs> each screen carries. */
export function readGradients(template: string): Map<string, string> {
  const defs = template.match(/<defs>([\s\S]*?)<symbol/)?.[1] ?? '';
  const gradients = new Map<string, string>();
  for (const element of topLevelElements(defs)) {
    const id = element.match(/id="([^"]+)"/)?.[1];
    if (id) gradients.set(id, element);
  }
  return gradients;
}

/** Wraps a body into a standalone SVG, bringing along only the gradients it uses. */
export function standaloneSvg(viewBox: string, body: string, gradients: Map<string, string>): string {
  const used = [...new Set([...body.matchAll(/url\(#([a-z]+)\)/g)].map((m) => m[1] ?? ''))];
  const defs = used.map((id) => {
    const gradient = gradients.get(id);
    if (!gradient) throw new Error(`gradient #${id} is used but not defined`);
    return gradient;
  });
  const [, , w, h] = viewBox.split(/\s+/);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}">`,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    body.trim(),
    '</svg>',
    '',
  ].join('\n');
}
