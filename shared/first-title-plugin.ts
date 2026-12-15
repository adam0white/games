/**
 * For a page whose index.html already holds its title (shared/first-title.ts): the built page carries its own
 * stylesheet, so one answer from the server is enough to show the words, and it names the game's script, so the
 * game arrives without waiting for the first script to ask for it.
 */
interface Chunk {
  type: 'chunk';
  fileName: string;
  imports: string[];
  dynamicImports: string[];
}
interface Page {
  bundle?: Record<string, Chunk | { type: 'asset'; source: string | Uint8Array }>;
  chunk?: Chunk;
}

export function firstTitlePage() {
  return {
    name: 'first-title',
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, { bundle, chunk }: Page): string {
        if (!bundle || !chunk || !html.includes('data-first-title')) return html;
        const styled = html.replace(
          /<link rel="stylesheet"[^>]*href="[^"]*\/(assets\/[^"]+)">/g,
          (link, name) => {
            const sheet = bundle[name];
            return sheet?.type === 'asset' ? `<style>${sheet.source}</style>` : link;
          },
        );
        const game = new Set<string>();
        // With two pages in one build the script both use is an import of each page's own.
        const own = new Set([chunk.fileName]);
        for (const name of own) {
          const part = bundle[name];
          if (part?.type !== 'chunk') continue;
          for (const next of part.imports) own.add(next);
        }
        const add = (name: string) => {
          const part = bundle[name];
          if (part?.type !== 'chunk' || game.has(name) || own.has(name)) return;
          game.add(name);
          part.imports.forEach(add);
        };
        for (const name of own) {
          const part = bundle[name];
          if (part?.type === 'chunk') part.dynamicImports.forEach(add);
        }
        const base = /src="([^"]*)assets\//.exec(html)?.[1] ?? '/';
        const early = [...game].map((name) => `<link rel="modulepreload" crossorigin href="${base}${name}">`);
        return styled.replace('</head>', () => `  ${early.join('\n    ')}\n  </head>`);
      },
    },
  };
}
