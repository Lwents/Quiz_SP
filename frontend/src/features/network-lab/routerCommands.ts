import displays from './nativeRouterDisplays.json';
import { cableIsActive, classfulNetwork, ipNumber, lanPeers, maskPrefix, networkInfo, ripEnabledFor, simulateRouterPing, type Device, type Topology } from './model';
import { interfaceName, routerPrompt, runTeacherRouterCommand, type RouterSession } from './routerCli';

export type InteractiveRouterSession = RouterSession & { pending?: 'configure' | 'copy-startup' | 'erase-startup' | 'reload'; };
const aliases: Record<string, string> = { sh: 'show', wr: 'write', conf: 'configure', int: 'interface', tr: 'traceroute', trace: 'traceroute' };

export function normalizeRouterCommand(input: string): string {
  const words = input.trim().toLowerCase().replace(/\s+/g, ' ').split(' ');
  words[0] = aliases[words[0]] || words[0];
  let cmd = words.join(' ');
  cmd = cmd.replace(/^configure t(?:erminal)?$/, 'configure terminal')
    .replace(/^show run(?:ning-config)?$/, 'show running-config')
    .replace(/^show start(?:up-config)?$/, 'show startup-config')
    .replace(/^show ip ro(?:ute)?$/, 'show ip route')
    .replace(/^show ip prot(?:ocols)?$/, 'show ip protocols')
    .replace(/^show ip int(?:erface)? br(?:ief)?$/, 'show ip interface brief')
    .replace(/^show int(?:erfaces?)? br(?:ief)?$/, 'show ip interface brief')
    .replace(/^show int\b/, 'show interfaces')
    .replace(/^show cont(?:rollers?)?(?=$| )/, 'show controllers')
    .replace(/^show cdp nei(?:ghbors)?$/, 'show cdp neighbors')
    .replace(/^show ver(?:sion)?$/, 'show version')
    .replace(/^show fl(?:ash)?$/, 'show flash')
    .replace(/^write er(?:ase)?$/, 'erase startup-config')
    .replace(/^erase start(?:up-config)?$/, 'erase startup-config')
    .replace(/^copy run(?:ning-config)? start(?:up-config)?$/, 'copy running-config startup-config')
    .replace(/^copy start(?:up-config)? run(?:ning-config)?$/, 'copy startup-config running-config');
  return cmd;
}

export function interactivePrompt(device: Device, session: InteractiveRouterSession) {
  if (session.pending === 'copy-startup') return 'Destination filename [startup-config]? ';
  if (session.pending === 'configure') return 'Configuring from terminal, memory, or network [terminal]? ';
  if (session.pending === 'erase-startup') return 'Erasing the nvram filesystem will remove all configuration files! Continue? [confirm] ';
  if (session.pending === 'reload') return 'Proceed with reload? [confirm] ';
  return routerPrompt(device, session);
}

export function defaultStartup(device: Device): NonNullable<Device['startupConfig']> {
  return {
    name: device.kind === 'router' ? 'Router' : 'Switch',
    ports: device.ports.map(p => ({ name: p.name, ip: '', mask: '255.255.255.0', enabled: device.kind !== 'router' })),
    ripNetworks: [],
  };
}

export function configurationLines(device: Pick<Device, 'name' | 'ports' | 'ripNetworks' | 'ripVersion' | 'ripAutoSummary' | 'staticRoutes' | 'enableSecret' | 'enablePassword' | 'bannerMotd'>): string[] {
  const order = ['F0/0', 'S0/0', 'F0/1', 'S0/1'];
  return [
    '!', 'version 12.2', 'service timestamps debug uptime', 'service timestamps log uptime', 'no service password-encryption', '!',
    `hostname ${device.name.replace(/\s/g, '')}`,
    ...(device.enableSecret ? [`enable secret 5 $1$mERr$${device.enableSecret.length}X9K2`] : []),
    ...(device.enablePassword ? [`enable password ${device.enablePassword}`] : []),
    '!', '!', '!', 'ip subnet-zero', '!', '!', '!', '!', '!',
    ...[...device.ports].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)).flatMap(p => [
      `interface ${interfaceName(p.name)}`, ...(p.description ? [`  description ${p.description}`] : []),
      p.ip ? `  ip address ${p.ip} ${p.mask}` : '  no ip address', '  no ip directed-broadcast',
      ...(!p.enabled ? ['  shutdown'] : []), ...(p.clockRate ? [`  clock rate ${p.clockRate}`] : []), '!',
    ]),
    ...(device.ripNetworks.length ? [
      'router rip',
      ...(device.ripVersion === 2 ? [' version 2'] : []),
      ...[...new Set(device.ripNetworks.map(classfulNetwork))].map(n => ` network ${n}`),
      ...(device.ripAutoSummary === false ? [' no auto-summary'] : []),
      '!',
    ] : []),
    '!', 'ip classless',
    ...(device.staticRoutes?.length ? device.staticRoutes.map(sr => `ip route ${sr.dest} ${sr.mask} ${sr.nextHop}`) : []),
    'no ip http server', '!', '!', '!',
    ...(device.bannerMotd ? [`banner motd ^C${device.bannerMotd}^C`, '!'] : []),
    'line con 0', 'line aux 0', 'line vty 0 4', '  login', '!', 'end', '',
  ];
}

export function interfaceBrief(device: Device): string[] {
  return ['Interface              IP-Address      OK? Method Status                Protocol', ...device.ports.map(p => {
    // The native app omits one padding character for configured IP addresses.
    const ip = p.ip ? p.ip.padEnd(15) : 'unassigned'.padEnd(16);
    return `${interfaceName(p.name).padEnd(22)}${ip}YES ${p.ip ? 'manual' : 'unset '} ${p.enabled ? 'up'.padEnd(21) : 'administratively down'} ${p.enabled ? 'up' : 'down'}`;
  })];
}

export function cdpNeighborTable(topology: Topology, id: string): string[] {
  const neighbors = topology.cables.flatMap(cable => {
    if (!cableIsActive(topology, cable)) return [];
    const local = cable.a.deviceId === id ? cable.a : cable.b.deviceId === id ? cable.b : null;
    if (!local) return [];
    const remote = local === cable.a ? cable.b : cable.a;
    const device = topology.devices.find(item => item.id === remote.deviceId);
    const localDevice = topology.devices.find(item => item.id === id);
    const localPort = localDevice?.ports.find(item => item.name === local.port);
    const remotePort = device?.ports.find(item => item.name === remote.port);
    if (!device || device.kind === 'pc' || !localPort?.enabled || !remotePort?.enabled) return [];
    const shortName = (name: string) => name.replace(/^Serial/, 'Ser').replace(/^FastEthernet/, 'Fas').replace(/^Ethernet/, 'Eth');
    const capability = device.kind === 'router' ? 'R' : 'S';
    const platform = device.kind === 'router' ? '2621' : `WS-C${device.switchModel || '2950'}-24`;
    return [`${device.name.padEnd(17)}${shortName(interfaceName(local.port)).padEnd(19)}${'170'.padEnd(11)}${capability.padEnd(10)}${platform.padEnd(10)}${shortName(interfaceName(remote.port))}`];
  });
  return [
    'Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge',
    '                  S - Switch, H - Host, I - IGMP, r - Repeater',
    '',
    'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID',
    ...neighbors,
  ];
}

function controllerSerialOutput(topology: Topology, device: Device, portName: string): string[] {
  const port = device.ports.find(p => p.name === portName);
  if (!port) return [];
  const cable = topology.cables.find(c => (c.a.deviceId === device.id && c.a.port === portName) || (c.b.deviceId === device.id && c.b.port === portName));
  const isDce = Boolean(cable?.dce && cable.dce.deviceId === device.id && cable.dce.port === portName);
  const roleLine = !cable
    ? 'No cable attached'
    : isDce
      ? port.clockRate
        ? `DCE V.35, clock rate ${port.clockRate}`
        : 'DCE V.35, no clock'
      : 'DTE V.35 TX and RX clocks detected';
  return [
    `Interface ${interfaceName(portName)}`,
    'Hardware is PowerQUICC MPC860',
    roleLine,
    'idb at 0x813CA7B4, driver data structure at 0x813D1CE8',
    'SCC Registers:',
    'General [GSMR]=0x2:0x00000000, Protocol-specific [PSMR]=0x8',
    '',
  ];
}

function normalizePortToken(token: string): string {
  return token.toUpperCase().replace(/^FASTETHERNET/, 'F').replace(/^FA/, 'F').replace(/^SERIAL/, 'S');
}

export function runRouterCommand(topology: Topology, id: string, session: InteractiveRouterSession, input: string) {
  const device = topology.devices.find(d => d.id === id)!;
  const cmd = normalizeRouterCommand(input);
  let state = { ...session };
  let updated = device;
  const output: string[] = [];
  let paginate = false;
  const invalid = () => output.push(`${' '.repeat(routerPrompt(device, session).length)}^`, "% Invalid input detected at '^' marker.");
  const save = () => {
    updated = {
      ...device,
      startupConfig: structuredClone({
        name: device.name,
        ports: device.ports,
        ripNetworks: device.ripNetworks,
        ripVersion: device.ripVersion,
        ripAutoSummary: device.ripAutoSummary,
        staticRoutes: device.staticRoutes,
        enableSecret: device.enableSecret,
        enablePassword: device.enablePassword,
        bannerMotd: device.bannerMotd,
      }),
    };
  };
  const restoreStartup = () => {
    const snap = structuredClone(device.startupConfig || defaultStartup(device));
    updated = {
      ...device,
      name: snap.name,
      ports: snap.ports,
      ripNetworks: snap.ripNetworks,
      ripVersion: snap.ripVersion,
      ripAutoSummary: snap.ripAutoSummary,
      staticRoutes: snap.staticRoutes,
      enableSecret: snap.enableSecret,
      enablePassword: snap.enablePassword,
      bannerMotd: snap.bannerMotd,
    };
  };

  if (session.pending) {
    delete state.pending;
    if (session.pending === 'configure') {
      if (!input.trim() || 'terminal'.startsWith(input.trim().toLowerCase())) {
        state.mode = 'config';
        output.push('Enter configuration commands, one per line.  End with CNTL/Z');
      } else {
        output.push('% Invalid input detected');
      }
    } else if (session.pending === 'copy-startup') {
      if (!input.trim() || input.trim() === 'startup-config') {
        save();
        output.push('Building configuration...', '[OK]');
      } else {
        output.push('?Bad filename', '%Error parsing filename (Bad file number)');
      }
    } else if (session.pending === 'erase-startup') {
      if (!input.trim() || /^y(es)?$/i.test(input.trim())) {
        updated = { ...device, startupConfig: undefined };
        output.push('[OK]', 'Erase of nvram: complete');
      }
    } else if (session.pending === 'reload') {
      if (!input.trim() || /^y(es)?$/i.test(input.trim())) {
        restoreStartup();
        state.mode = 'user';
        output.push('', 'System Bootstrap, Version 11.3(2)XA4, RELEASE SOFTWARE (fc1)', 'RouterSim 2600 Reload Complete.', '');
      }
    }
    return { state, device: updated, output, paginate };
  }

  const canonical = /^hostname /.test(cmd) ? `hostname ${input.trim().split(/\s+/).slice(1).join(' ')}` : cmd;
  const basic = runTeacherRouterCommand(topology, id, session, canonical);
  if (basic) return { ...basic, state: { ...state, ...basic.state }, paginate: false };

  const privileged = session.mode === 'privileged';
  const exec = session.mode === 'user' || privileged;
  const config = ['config', 'interface', 'rip'].includes(session.mode);

  if (cmd === 'disable') { if (exec) state.mode = 'user'; else invalid(); }
  else if (cmd === 'exit') { state.mode = session.mode === 'interface' || session.mode === 'rip' ? 'config' : 'user'; }
  else if (cmd === 'configure') { if (privileged) state.pending = 'configure'; else invalid(); }
  else if (['write', 'write memory', 'write mem'].includes(cmd)) { if (privileged) { save(); output.push('Building configuration...', '[OK]'); } else invalid(); }
  else if (cmd === 'copy running-config startup-config') { if (privileged) state.pending = 'copy-startup'; else invalid(); }
  else if (cmd === 'copy startup-config running-config') { if (privileged) { restoreStartup(); output.push('[OK]'); } else invalid(); }
  else if (cmd === 'erase startup-config') { if (privileged) state.pending = 'erase-startup'; else invalid(); }
  else if (cmd === 'reload') { if (privileged) state.pending = 'reload'; else invalid(); }
  else if (cmd === 'clear ip route *' || cmd === 'clear ip route') { if (privileged) output.push(''); else invalid(); }
  else if (cmd === 'no router rip') {
    if (config) {
      updated = { ...device, ripNetworks: [], ripVersion: undefined, ripAutoSummary: undefined };
      state.mode = 'config';
    } else invalid();
  }
  else if (/^version [12]$/.test(cmd) && session.mode === 'rip') {
    updated = { ...device, ripVersion: cmd.endsWith('2') ? 2 : 1 };
  }
  else if ((cmd === 'no auto-summary' || cmd === 'auto-summary') && session.mode === 'rip') {
    updated = { ...device, ripAutoSummary: cmd === 'auto-summary' };
  }
  else if (/^(no )?ip route\s+/.test(cmd)) {
    if (!config) {
      invalid();
    } else {
      const removing = cmd.startsWith('no ');
      const parts = cmd.replace(/^no /, '').split(' ');
      const [, , dest, mask, rawHop] = parts;
      const prefix = mask ? maskPrefix(mask) : null;
      const destNum = dest ? ipNumber(dest) : null;
      if (destNum === null || prefix === null || (!removing && !rawHop)) {
        output.push('% Incomplete command.');
      } else {
        const hopIsIp = rawHop && ipNumber(rawHop) !== null;
        const hopPort = rawHop ? normalizePortToken(rawHop) : '';
        const hopIsPort = rawHop ? device.ports.some(p => p.name === hopPort) : false;
        if (!removing && !hopIsIp && !hopIsPort) {
          invalid();
        } else {
          const nextHop = hopIsIp ? rawHop : hopIsPort ? hopPort : '';
          const existing = device.staticRoutes ?? [];
          if (removing) {
            updated = {
              ...device,
              staticRoutes: existing.filter(sr => !(sr.dest === dest && sr.mask === mask && (!nextHop || sr.nextHop === nextHop))),
            };
          } else {
            const exists = existing.some(sr => sr.dest === dest && sr.mask === mask && sr.nextHop === nextHop);
            updated = { ...device, staticRoutes: exists ? existing : [...existing, { dest, mask, nextHop }] };
          }
        }
      }
    }
  }
  else if (/^enable (secret|password)\s+\S+/.test(cmd) && config) {
    const [, kind, ...rest] = input.trim().split(/\s+/);
    const value = rest.join(' ');
    updated = kind.toLowerCase() === 'secret' ? { ...device, enableSecret: value } : { ...device, enablePassword: value };
  }
  else if ((cmd === 'no enable secret' || cmd === 'no enable password') && config) {
    updated = cmd.endsWith('secret') ? { ...device, enableSecret: undefined } : { ...device, enablePassword: undefined };
  }
  else if (/^banner motd\s+/.test(cmd) && config) {
    const raw = input.trim().slice(input.trim().toLowerCase().indexOf('motd') + 4).trim();
    const delim = raw[0];
    const end = delim ? raw.lastIndexOf(delim) : -1;
    const text = end > 0 ? raw.slice(1, end) : raw;
    updated = { ...device, bannerMotd: text };
  }
  else if (cmd === 'no banner motd' && config) {
    updated = { ...device, bannerMotd: undefined };
  }
  else if (cmd === 'show running-config' || cmd === 'show startup-config') {
    if (!privileged) invalid();
    else {
      const isStartup = cmd === 'show startup-config';
      const lines = configurationLines(isStartup ? device.startupConfig || defaultStartup(device) : device);
      const bytes = new TextEncoder().encode(lines.join('\n')).length + 3;
      output.push('', ...(isStartup ? [`Using ${bytes} out of 29688 bytes`] : ['Building configuration...', `Current configuration : ${bytes} bytes`]), ...lines);
      paginate = true;
    }
  } else if (cmd === 'show ip interface brief') {
    if (exec) output.push(...interfaceBrief(device));
    else invalid();
  } else if (cmd.startsWith('ping ')) {
    if (!exec) invalid();
    else {
      const destination = cmd.split(' ')[1];
      if (ipNumber(destination) === null) output.push(`Translating "${destination}"...domain server (255.255.255.255)`, '% Unknown command or computer name, or unable to find computer address');
      else {
        const result = simulateRouterPing(topology, id, destination);
        output.push('', 'Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${destination}, timeout is 2 seconds:`, result.ok ? '!!!' : '.....',
          result.ok ? 'Success rate is 100 percent (5/5), round-trip min/avg/max = 4/4/4 ms' : 'Success rate is 0 percent (0/5)');
      }
    }
  } else if (cmd.startsWith('traceroute ')) {
    if (!exec) invalid();
    else {
      const destination = cmd.split(' ')[1];
      if (ipNumber(destination) === null) output.push(`Translating "${destination}"...domain server (255.255.255.255)`, '% Unknown command or computer name, or unable to find computer address');
      else {
        const result = simulateRouterPing(topology, id, destination);
        output.push('', 'Type escape sequence to abort.', `Tracing the route to ${destination}`, '');
        if (!result.ok) {
          output.push('  1  *  *  *');
        } else {
          const hops: string[] = [];
          const routers = result.path.map(name => topology.devices.find(d => d.kind === 'router' && d.name === name)).filter(Boolean) as Device[];
          for (let i = 1; i < routers.length; i++) {
            const prev = routers[i - 1]!, curr = routers[i]!;
            const link = topology.cables.find(c => (c.a.deviceId === prev.id && c.b.deviceId === curr.id) || (c.b.deviceId === prev.id && c.a.deviceId === curr.id));
            const end = link && (link.a.deviceId === curr.id ? link.a : link.b);
            const ip = end && curr.ports.find(p => p.name === end.port)?.ip;
            if (ip && ip !== destination) hops.push(ip);
          }
          hops.push(destination);
          output.push(...hops.map((ip, idx) => `  ${idx + 1} ${ip} 4 msec 4 msec 4 msec`));
        }
      }
    }
  } else if (cmd === 'show ip protocols') {
    if (!exec) invalid();
    else if (device.ripNetworks.length) {
      const ver = device.ripVersion === 2 ? '2' : '1';
      output.push(
        'Routing Protocol is "rip"',
        '  Sending updates every 30 seconds, next due in 3 seconds',
        '  Invalid after 180 seconds, hold down 180, flushed after 240',
        '  Outgoing update filter list for all interfaces is not set',
        '  Incoming update filter list for all interfaces is not set',
        '  Redistributing: rip',
        device.ripVersion === 2 ? '  Default version control: send version 2, receive version 2' : '  Default version control: send version 1, receive any version',
        '    Interface             Send  Recv  Triggered RIP  Key-chain',
        ...[...device.ports].reverse().filter(p => p.enabled && p.ip && ripEnabledFor(device, p.ip)).map(p => `    ${interfaceName(p.name).padEnd(22)}${ver}     ${device.ripVersion === 2 ? '2' : '1 2'}`),
        device.ripAutoSummary === false ? '  Automatic network summarization is not in effect' : '  Automatic network summarization is in effect',
        '  Maximum path: 4',
        '  Routing for networks:',
        ...device.ripNetworks.map(n => `    ${classfulNetwork(n)}`),
        '  Routing information sources:',
        '    Gateway         Distance      Last Update',
      );
      const neighbors = topology.cables.flatMap(c => {
        const own = c.a.deviceId === id ? c.a : c.b.deviceId === id ? c.b : null;
        if (!own) return [];
        const peer = own === c.a ? c.b : c.a;
        const router = topology.devices.find(d => d.id === peer.deviceId);
        const p = router?.ports.find(p => p.name === peer.port);
        return router?.kind === 'router' && p?.enabled && p.ip && router.ripNetworks.length ? [`    ${p.ip.padEnd(21)}120       00:00:00`] : [];
      });
      output.push(...neighbors, '  Distance: <default is 120>', ' ');
    }
  } else if (cmd === 'show controllers' || cmd.startsWith('show controllers ')) {
    if (!exec) invalid();
    else {
      const arg = cmd.split(' ').slice(2).join('');
      const targetName = arg ? normalizePortToken(arg) : '';
      const serialPorts = device.ports.filter(p => p.name.startsWith('S') && (!targetName || p.name === targetName));
      if (!serialPorts.length) invalid();
      else {
        for (const p of serialPorts) output.push(...controllerSerialOutput(topology, device, p.name));
        paginate = true;
      }
    }
  } else if (cmd === 'show flash') {
    if (!exec) invalid();
    else {
      output.push(
        'System flash directory:',
        'File  Length   Name/status',
        '  1   8320188  c2600-i-mz.122-8.T5.bin',
        '[8320252 bytes used, 8456964 available, 16777216 total]',
        '16384K bytes of processor board System flash (Read/Write)',
      );
    }
  } else if (cmd === 'show arp') {
    if (!exec) invalid();
    else {
      const entries: string[] = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
      let idx = 1;
      for (const port of device.ports) {
        if (!port.ip) continue;
        entries.push(`Internet  ${port.ip.padEnd(17)}-          000c.29a1.000${idx++}  ARPA   ${interfaceName(port.name)}`);
        if (!port.enabled) continue;
        for (const peer of lanPeers(topology, { deviceId: device.id, port: port.name })) {
          if (peer.deviceId === device.id) continue;
          const peerDev = topology.devices.find(d => d.id === peer.deviceId);
          const peerPort = peerDev?.ports.find(p => p.name === peer.port);
          if (peerPort?.enabled && peerPort.ip) {
            entries.push(`Internet  ${peerPort.ip.padEnd(17)}0          000c.29b2.000${idx++}  ARPA   ${interfaceName(port.name)}`);
          }
        }
      }
      output.push(...entries);
    }
  } else if (cmd === 'show version') {
    if (exec) { output.push('', ...displays.version); paginate = true; } else invalid();
  } else if (/^show (interfaces?|int)( |$)/.test(cmd)) {
    if (!exec) invalid();
    else {
      const name = normalizePortToken(cmd.split(' ').slice(2).join(''));
      const ports = name ? device.ports.filter(p => p.name === name) : device.ports;
      if (!ports.length) invalid();
      for (const port of ports) {
        const net = port.ip && networkInfo(port.ip, port.mask);
        const template = port.name.startsWith('S') ? displays.serial : displays.fast;
        const original = port.name.startsWith('S') ? 'Serial0/1' : 'FastEthernet0/1';
        output.push('', ...template.map(line => {
          let text = line.replaceAll(original, interfaceName(port.name));
          if (text.startsWith(interfaceName(port.name) + ' is ')) text = `${interfaceName(port.name)} is ${port.enabled ? 'up' : 'administratively down'}, line protocol is ${port.enabled ? 'up' : 'down'}`;
          if (text.includes('Internet address is ')) text = net ? `  Internet address is ${port.ip}/${net.prefix}` : '  Internet address is unassigned';
          if (!port.enabled && text.includes('DCD=up')) text = '     DCD=down  DSR=down  DTR=down  RTS=down  CTS=down';
          return text;
        }));
      }
      paginate = true;
    }
  } else if ((cmd === 'no ip address' || cmd === 'no ip add') && session.mode === 'interface') {
    updated = { ...device, ports: device.ports.map(p => p.name === session.port ? { ...p, ip: '' } : p) };
  } else if (/^(no )?description(?: |$)/.test(cmd) && session.mode === 'interface') {
    updated = { ...device, ports: device.ports.map(p => p.name === session.port ? { ...p, description: cmd.startsWith('no ') ? undefined : input.trim().slice(input.indexOf(' ') + 1) } : p) };
  } else if (cmd.startsWith('show ') && config) {
    invalid();
  } else {
    return null;
  }
  return { state, device: updated, output, paginate };
}
