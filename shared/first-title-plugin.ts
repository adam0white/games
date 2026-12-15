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

/**
 * If the first script itself does not arrive, nothing can say so. So the page starts with a plain link that loads it
 * again, unseen for ten seconds, and the first script takes it away. The rules are marked important because some
 * games stop every animation for a player who asked for less motion, and this one must still appear.
 */
const LATE = `<style>
      @keyframes first-late { to { visibility: visible } }
      a[data-first-late][data-first-late] {
        position: fixed; z-index: 60; inset: auto 12px 92px; box-sizing: border-box; min-height: 48px; padding: 13px 12px;
        border: 1px solid #6b6157; border-radius: 10px; background: #fffaf0; color: #2b2622;
        font: 16px/1.3 Georgia, serif; text-align: center; visibility: hidden;
        animation: first-late 1ms 10s forwards !important;
      }
    </style>`;
const LINK = '<a data-first-late href="">The game has not loaded. Load the page again</a>';

export function firstTitlePage() {
  return {
    name: 'first-title',
    transformIndexHtml: {
      order: 'post' as const,
      handler(source: string, { bundle, chunk }: Page): string {
        if (!source.includes('data-first-title')) return source;
        const html = source
          .replace('</head>', () => `  ${LATE}\n  </head>`)
          .replace('</body>', () => `  ${LINK}\n  </body>`);
        if (!bundle || !chunk) return html;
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
