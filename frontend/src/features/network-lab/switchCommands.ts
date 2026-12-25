import { ipNumber, lanPeers, networkInfo, type Device, type Topology } from './model';
import { type RouterSession } from './routerCli';
import { cdpNeighborTable, normalizeRouterCommand } from './routerCommands';

/** Maps Cisco switch interface tokens (fa0/1, f0/1, e0/1, f0/26, p1...) to the internal port name (P1..P14). */
export function resolveSwitchPort(device: Device, raw: string): string | null {
  const token = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (/^P\d+$/.test(token)) {
    return device.ports.some(p => p.name === token) ? token : null;
  }
  const match = token.match(/^(?:FASTETHERNET|FA|F|ETHERNET|ETH|E)0\/(\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  if (device.switchModel === '1900') {
    if (num >= 1 && num <= 12) return `P${num}`;
    if (num === 26) return 'P13';
    if (num === 27) return 'P14';
    return null;
  }
  const target = `P${num}`;
  return device.ports.some(p => p.name === target) ? target : null;
}

/** Formats internal switch port name (P1..P14) to its authentic Cisco label (Fa0/1, E0/1, Fa0/26...). */
export function switchPortLabel(device: Device, portName: string): string {
  const num = Number(portName.replace(/^P/i, ''));
  if (!Number.isFinite(num)) return portName;
  if (device.switchModel === '1900') {
    if (num === 13) return 'Fa0/26';
    if (num === 14) return 'Fa0/27';
    return `E0/${num}`;
  }
  return `Fa0/${num}`;
}

export function runSwitchCommand(
  topology: Topology,
  id: string,
  session: RouterSession,
  input: string,
  occupied: Set<string>,
): { state: RouterSession; device: Device; output: string[]; paginate: boolean } {
  const device = topology.devices.find(d => d.id === id)!;
  const cmd = normalizeRouterCommand(input);
  let state: RouterSession = { ...session };
  let updated: Device = device;
  const output: string[] = [];
  let paginate = false;
  const model = device.switchModel || '2950';
  const config = ['config', 'interface', 'vlan'].includes(session.mode);
  const vlans: Record<number, string> = { 1: 'default', ...(device.vlans || {}) };

  const patchPort = (patch: Partial<Device['ports'][number]>) => {
    updated = { ...updated, ports: updated.ports.map(p => (p.name === session.port ? { ...p, ...patch } : p)) };
  };

  if (['enable', 'ena', 'en'].includes(cmd)) {
    state.mode = 'privileged';
  } else if (cmd === 'disable') {
    state.mode = 'user';
  } else if (['conf t', 'config t', 'configure terminal'].includes(cmd)) {
    state.mode = 'config';
    output.push('Enter configuration commands, one per line.  End with CNTL/Z.');
  } else if (cmd === 'end') {
    state.mode = 'privileged';
  } else if (cmd === 'exit') {
    state.mode = session.mode === 'interface' || session.mode === 'vlan' ? 'config' : session.mode === 'config' ? 'privileged' : 'user';
  } else if (/^hostname\s+[a-z0-9_-]+$/i.test(input.trim()) && config) {
    updated = { ...updated, name: input.trim().split(/\s+/)[1] };
    state.mode = 'config';
  } else if (/^interface\s+vlan\s*1$/i.test(cmd) && config) {
    state = { mode: 'interface', port: 'VLAN1' };
  } else if (/^interface\s+/.test(cmd) && config) {
    const rawPort = cmd.replace(/^interface\s+/, '');
    const resolved = resolveSwitchPort(updated, rawPort);
    if (resolved) state = { mode: 'interface', port: resolved };
    else output.push('% Invalid interface. Use Fa0/1..Fa0/12 (or P1..P12) or vlan 1.');
  } else if (/^vlan\s+(\d+)(?:\s+name\s+(\S+))?$/i.test(cmd) && config) {
    const match = input.trim().match(/^vlan\s+(\d+)(?:\s+name\s+(\S+))?$/i)!;
    const vid = Number(match[1]);
    if (vid < 1 || vid > 1005) output.push('% Invalid VLAN ID (1-1005).');
    else {
      const nextVlans = { ...vlans, [vid]: match[2] || vlans[vid] || `VLAN${String(vid).padStart(4, '0')}` };
      updated = { ...updated, vlans: nextVlans };
      if (!match[2]) state = { mode: 'vlan', port: String(vid) };
    }
  } else if (/^no vlan\s+(\d+)$/i.test(cmd) && config) {
    const vid = Number(cmd.split(' ').at(-1));
    if (vid === 1) output.push('% Default VLAN 1 may not be deleted.');
    else {
      const nextVlans = { ...vlans };
      delete nextVlans[vid];
      updated = { ...updated, vlans: nextVlans, ports: updated.ports.map(p => (p.vlan === vid ? { ...p, vlan: 1 } : p)) };
    }
  } else if (/^name\s+\S+$/i.test(input.trim()) && session.mode === 'vlan') {
    const vid = Number(session.port);
    const label = input.trim().split(/\s+/)[1];
    updated = { ...updated, vlans: { ...vlans, [vid]: label } };
  } else if (/^ip default-gateway\s+\S+$/.test(cmd) && config) {
    const gw = cmd.split(' ').at(-1)!;
    if (ipNumber(gw) === null) output.push('% Invalid IP address.');
    else updated = { ...updated, gateway: gw };
  } else if (/^ip (add|address)\s+\S+\s+\S+$/.test(cmd) && session.mode === 'interface' && session.port === 'VLAN1') {
    const [, , ip, mask] = cmd.split(' ');
    if (!networkInfo(ip, mask)) output.push('% Invalid IP address or subnet mask.');
    else updated = { ...updated, vlanIp: { ip, mask, enabled: updated.vlanIp?.enabled ?? true } };
  } else if ((cmd === 'no shut' || cmd === 'no shutdown' || cmd === 'shutdown') && session.mode === 'interface') {
    const enabled = cmd !== 'shutdown';
    if (session.port === 'VLAN1') {
      updated = { ...updated, vlanIp: { ip: updated.vlanIp?.ip ?? '', mask: updated.vlanIp?.mask ?? '255.255.255.0', enabled } };
    } else {
      patchPort({ enabled });
    }
  } else if (/^switchport mode (access|trunk)$/.test(cmd) && session.mode === 'interface' && session.port !== 'VLAN1') {
    patchPort({ switchportMode: cmd.endsWith('trunk') ? 'trunk' : 'access' });
  } else if (/^switchport access vlan (\d+)$/.test(cmd) && session.mode === 'interface' && session.port !== 'VLAN1') {
    const vid = Number(cmd.split(' ').at(-1));
    if (vid < 1 || vid > 1005) output.push('% Invalid VLAN ID.');
    else {
      const nextVlans = vlans[vid] ? vlans : { ...vlans, [vid]: `VLAN${String(vid).padStart(4, '0')}` };
      updated = {
        ...updated,
        vlans: nextVlans,
        ports: updated.ports.map(p => (p.name === session.port ? { ...p, vlan: vid, switchportMode: 'access' } : p)),
      };
    }
  } else if (/^(no )?description(?: |$)/.test(cmd) && session.mode === 'interface' && session.port !== 'VLAN1') {
    patchPort({ description: cmd.startsWith('no ') ? undefined : input.trim().slice(input.indexOf(' ') + 1) });
  } else if (cmd === 'show interfaces status' || cmd === 'show int status') {
    output.push('Port      Name               Status       Vlan       Duplex  Speed Type');
    for (const p of updated.ports) {
      const linkUp = p.enabled && occupied.has(`${updated.id}:${p.name}`);
      const st = !p.enabled ? 'disabled' : linkUp ? 'connected' : 'notconnect';
      const vlanLabel = p.switchportMode === 'trunk' ? 'trunk' : String(p.vlan ?? 1);
      output.push(`${switchPortLabel(updated, p.name).padEnd(10)}${(p.description || '').slice(0, 18).padEnd(19)}${st.padEnd(13)}${vlanLabel.padEnd(11)}a-full  a-100 10/100BaseTX`);
    }
  } else if (cmd === 'show vlan brief' || cmd === 'show vlan') {
    output.push('VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------');
    for (const [vidStr, vname] of Object.entries(vlans).sort((a, b) => Number(a[0]) - Number(b[0]))) {
      const vid = Number(vidStr);
      const members = updated.ports
        .filter(p => p.switchportMode !== 'trunk' && (p.vlan ?? 1) === vid)
        .map(p => switchPortLabel(updated, p.name))
        .join(', ');
      output.push(`${String(vid).padEnd(5)}${vname.padEnd(33)}active    ${members}`);
    }
  } else if (cmd === 'show mac-address-table' || cmd === 'show mac address-table') {
    output.push('          Mac Address Table', '-------------------------------------------', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----');
    let macIdx = 1;
    for (const p of updated.ports) {
      if (!p.enabled || !occupied.has(`${updated.id}:${p.name}`)) continue;
      for (const peer of lanPeers(topology, { deviceId: updated.id, port: p.name })) {
        if (peer.deviceId === updated.id) continue;
        output.push(`${String(p.vlan ?? 1).padStart(4)}    000c.29f0.${String(macIdx++).padStart(4, '0')}    DYNAMIC     ${switchPortLabel(updated, p.name)}`);
        break;
      }
    }
  } else if (cmd === 'show ip interface brief') {
    output.push('Interface              IP-Address      OK? Method Status                Protocol');
    output.push(`${'Vlan1'.padEnd(23)}${(updated.vlanIp?.ip || 'unassigned').padEnd(16)}YES manual ${(updated.vlanIp?.enabled ? 'up' : 'administratively down').padEnd(22)}${updated.vlanIp?.enabled ? 'up' : 'down'}`);
    for (const p of updated.ports) {
      const linkUp = p.enabled && occupied.has(`${updated.id}:${p.name}`);
      output.push(`${switchPortLabel(updated, p.name).padEnd(23)}${'unassigned'.padEnd(16)}YES unset  ${(p.enabled ? (linkUp ? 'up' : 'down') : 'administratively down').padEnd(22)}${linkUp ? 'up' : 'down'}`);
    }
    paginate = true;
  } else if (cmd === 'show cdp neighbors') {
    output.push(...cdpNeighborTable(topology, updated.id));
  } else if (cmd === 'show version') {
    output.push(
      `Cisco Internetwork Operating System Software`,
      `IOS (tm) C${model} Software (C${model}-I6Q4L2-M), Version 12.1(14)EA1a, RELEASE SOFTWARE`,
      `cisco WS-C${model}-24 (RC32300) processor with 20480K bytes of memory.`,
      `${updated.ports.length} FastEthernet/IEEE 802.3 interface(s)`,
      `Configuration register is 0xF`,
    );
  } else if (cmd === 'show running-config' || cmd === 'show startup-config') {
    const snap = cmd === 'show startup-config' && updated.startupConfig ? updated.startupConfig : updated;
    output.push(
      'Building configuration...', 'Current configuration:', '!',
      `hostname ${snap.name.replace(/\s/g, '')}`, '!',
      ...snap.ports.flatMap(p => [
        `interface ${switchPortLabel(updated, p.name)}`,
        ...(p.description ? [` description ${p.description}`] : []),
        ...(p.switchportMode ? [` switchport mode ${p.switchportMode}`] : []),
        ...(p.vlan && p.vlan !== 1 ? [` switchport access vlan ${p.vlan}`] : []),
        ...(!p.enabled ? [' shutdown'] : []),
        '!',
      ]),
      'interface Vlan1',
      snap.vlanIp?.ip ? ` ip address ${snap.vlanIp.ip} ${snap.vlanIp.mask}` : ' no ip address',
      ...(snap.vlanIp?.enabled === false ? [' shutdown'] : []),
      '!',
      ...(snap.gateway ? [`ip default-gateway ${snap.gateway}`, '!'] : []),
      'end',
    );
    paginate = true;
  } else if (['write', 'write memory', 'write mem', 'copy running-config startup-config'].includes(cmd)) {
    updated = {
      ...updated,
      startupConfig: structuredClone({
        name: updated.name,
        ports: updated.ports,
        ripNetworks: [],
        gateway: updated.gateway,
        vlans: updated.vlans,
        vlanIp: updated.vlanIp,
      }),
    };
    output.push('Building configuration...', '[OK]');
  } else if (cmd === 'show ?') {
    output.push('cdp  interfaces  ip  mac-address-table  running-config  startup-config  version  vlan');
  } else if (cmd === 'help' || cmd === '?') {
    output.push(
      'enable, conf t, hostname NAME, int fa0/1 (or int p1), vlan ID, name NAME,',
      'switchport mode access|trunk, switchport access vlan ID, int vlan 1, ip address,',
      'ip default-gateway, shutdown, no shut, show vlan brief, show interfaces status,',
      'show mac-address-table, show version, show run, end, wr',
    );
  } else {
    output.push('% Invalid input detected. Type help for supported switch commands.');
  }

  return { state, device: updated, output, paginate };
}
