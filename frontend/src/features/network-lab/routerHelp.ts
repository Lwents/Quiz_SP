import captured from './nativeRouterHelp.json';
import type { ConsoleMode } from './routerCli';

const EXTRA_HELP: Partial<Record<ConsoleMode | 'show', string[]>> = {
  privileged: [
    '  clear       Reset functions',
    '  erase       Erase a filesystem',
    '  reload      Halt and perform a cold restart',
    '  traceroute  Trace route to destination',
  ],
  config: [
    '  banner      Define a login banner',
    '  enable      Modify enable password parameters',
    '  ip          Global IP configuration subcommands (ip route ...)',
  ],
  rip: [
    '  auto-summary  Enable automatic network number summarization',
    '  no            Negate a command or set its defaults',
    '  version       Set routing protocol version (1 or 2)',
  ],
  show: [
    '  controllers   Interface controller status (DCE/DTE clock rate)',
    '  flash         Display information about flash: file system',
  ],
};

function mergeHelp(base: string[], extra?: string[]): string[] {
  if (!extra?.length) return base;
  const seen = new Set(base.map(line => line.trimStart().split(/\s+/)[0]));
  return [...base, ...extra.filter(line => !seen.has(line.trimStart().split(/\s+/)[0]))];
}

export function routerHelp(mode: ConsoleMode, input: string): string[] {
  const query = input.toLowerCase().replace(/\?/g, '').replace(/\s+/g, ' ');
  if (/^clock rate$/.test(query.trim())) return [
    '', '        Speed (bits per second)', '  1200', '  2400', '  4800', '  9600', '  14400', '  19200', '  28800', '  32000',
    '  38400', '  56000', '  57600', '  64000', '  72000', '  115200', '  125000', '  128000', '  148000', '  500000', '  800000', '  1000000',
  ];
  const key: keyof typeof captured = mode === 'vlan' ? 'config' : mode === 'privileged' ? 'privileged' : mode;
  if (!query.trim()) return mergeHelp(captured[key], EXTRA_HELP[mode]);
  if (/^sh(?:ow)?\s*$/.test(query)) return mergeHelp(captured.show, EXTRA_HELP.show);
  if (/^sh(?:ow)? ip\s*$/.test(query)) return captured['show ip'];
  const words = query.trimEnd().split(' ');
  const tail = words.pop() || '';
  const parent = words.join(' ');
  const source = /^sh(?:ow)? ip$/.test(parent)
    ? captured['show ip']
    : /^sh(?:ow)?$/.test(parent)
      ? mergeHelp(captured.show, EXTRA_HELP.show)
      : mergeHelp(captured[key], EXTRA_HELP[mode]);
  const rows = source.filter(line => line.trimStart().split(/\s+/)[0]?.startsWith(tail));
  return rows.length ? rows : ['% Unrecognized command'];
}

export function completeRouterCommand(mode: ConsoleMode, input: string): string {
  if (!input || input.endsWith(' ')) return input;
  const token = input.split(/\s+/).at(-1)!;
  const prefix = input.slice(0, input.length - token.length);
  const candidates = routerHelp(mode, `${prefix}${token}?`).map(line => line.trim().split(/\s+/)[0]).filter(word => /^[a-z][a-z0-9-]*$/i.test(word) && word.startsWith(token.toLowerCase()));
  if (!candidates.length) return input;
  let common = candidates[0];
  for (const next of candidates) { while (!next.startsWith(common)) common = common.slice(0, -1); }
  return prefix + common + (candidates.length === 1 ? ' ' : '');
}
