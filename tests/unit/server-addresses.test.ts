import type os from 'node:os';
import { describe, expect, it } from 'vitest';
import { lanAddresses } from '../../server/addresses.ts';

type Interfaces = ReturnType<typeof os.networkInterfaces>;

const entry = (address: string, family: 'IPv4' | 'IPv6', internal = false) =>
  ({ address, family, internal, netmask: '', mac: '', cidr: null }) as never;

describe('lanAddresses', () => {
  it('lists reachable IPv4 addresses with Wi-Fi first', () => {
    const interfaces: Interfaces = {
      lo0: [entry('127.0.0.1', 'IPv4', true)],
      bridge100: [entry('192.168.64.1', 'IPv4')],
      en0: [entry('fe80::1', 'IPv6'), entry('192.168.1.20', 'IPv4')],
    };
    expect(lanAddresses(interfaces)).toEqual(['192.168.1.20', '192.168.64.1']);
  });

  it('returns nothing when offline', () => {
    expect(lanAddresses({ lo0: [entry('127.0.0.1', 'IPv4', true)] })).toEqual([]);
  });
});
