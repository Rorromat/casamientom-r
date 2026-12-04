#!/usr/bin/env node
/* MCP local (stdio): para Claude Desktop, Claude Code, Cursor, etc. */
'use strict';
const { manejar } = require('./core');
const readline = require('readline');
readline.createInterface({ input: process.stdin }).on('line', async line => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const r = await manejar(msg);
  if (r) process.stdout.write(JSON.stringify(r) + '\n');
});
