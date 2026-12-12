import { createElement, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const { default: App } = await server.ssrLoadModule('/src/App.tsx');
  const markup = renderToString(createElement(StrictMode, null, createElement(App)));
  const outputPath = path.resolve('dist/index.html');
  const html = await readFile(outputPath, 'utf8');
  const root = '<div id="root"></div>';

  if (!html.includes(root)) {
    throw new Error('Could not find the empty app root in dist/index.html');
  }

  await writeFile(outputPath, html.replace(root, `<div id="root">${markup}</div>`));
} finally {
  await server.close();
 }