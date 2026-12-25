use std::net::Ipv4Addr;

pub fn parse_ipv4(s: &str) -> Option<Ipv4Addr> {
    s.trim().parse::<Ipv4Addr>().ok()
}

pub fn is_valid_ipv4(s: &str) -> bool {
    parse_ipv4(s).is_some()
}

pub fn is_valid_subnet_mask(s: &str) -> bool {
    let Some(ip) = parse_ipv4(s) else {
        return false;
    };
    let bits = u32::from(ip);
    if bits == 0 {
        return true;
    }
    let inv = !bits;
    (inv & (inv.wrapping_add(1))) == 0
}

pub fn mask_to_prefix(mask: Ipv4Addr) -> u8 {
    u32::from(mask).count_ones() as u8
}

pub fn prefix_to_mask(prefix: u8) -> Ipv4Addr {
    if prefix == 0 {
        Ipv4Addr::new(0, 0, 0, 0)
    } else if prefix >= 32 {
        Ipv4Addr::new(255, 255, 255, 255)
    } else {
        Ipv4Addr::from(!0u32 << (32 - prefix))
    }
}

pub fn network_address(ip: Ipv4Addr, mask: Ipv4Addr) -> Ipv4Addr {
    Ipv4Addr::from(u32::from(ip) & u32::from(mask))
}

pub fn same_subnet(a: Ipv4Addr, mask_a: Ipv4Addr, b: Ipv4Addr, mask_b: Ipv4Addr) -> bool {
    let eff = u32::from(mask_a) & u32::from(mask_b);
    (u32::from(a) & eff) == (u32::from(b) & eff)
}

pub fn ip_in_subnet(ip: Ipv4Addr, net: Ipv4Addr, mask: Ipv4Addr) -> bool {
    let m = u32::from(mask);
    (u32::from(ip) & m) == (u32::from(net) & m)
}

/// Wildcard matching: a `0` bit in wildcard means bit MUST match; `1` means don't-care.
pub fn ip_matches_wildcard(ip: Ipv4Addr, target: Ipv4Addr, wildcard: Ipv4Addr) -> bool {
    let mask = !u32::from(wildcard);
    (u32::from(ip) & mask) == (u32::from(target) & mask)
}

pub fn classful_mask(ip: Ipv4Addr) -> Ipv4Addr {
    let first = ip.octets()[0];
    if first < 128 {
        Ipv4Addr::new(255, 0, 0, 0)
    } else if first < 192 {
        Ipv4Addr::new(255, 255, 0, 0)
    } else {
        Ipv4Addr::new(255, 255, 255, 0)
    }
}

pub fn classful_network(ip: Ipv4Addr) -> Ipv4Addr {
    network_address(ip, classful_mask(ip))
}

pub fn wildcard_to_mask(wildcard: Ipv4Addr) -> Ipv4Addr {
    Ipv4Addr::from(!u32::from(wildcard))
}

pub fn mask_to_wildcard(mask: Ipv4Addr) -> Ipv4Addr {
    Ipv4Addr::from(!u32::from(mask))
}

pub fn format_cidr(net: &str, mask: &str) -> String {
    if let (Some(n), Some(m)) = (parse_ipv4(net), parse_ipv4(mask)) {
        format!("{}/{}", network_address(n, m), mask_to_prefix(m))
    } else {
        format!("{}/{}", net, mask)
    }
}

pub fn generate_cisco_mac(seed: u64) -> String {
    let mut x = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
    let b1 = ((x >> 40) & 0xFFFF) as u16;
    x = x.wrapping_mul(6364136223846793005).wrapping_add(1);
    let b2 = ((x >> 40) & 0xFFFF) as u16;
    x = x.wrapping_mul(6364136223846793005).wrapping_add(1);
    let b3 = ((x >> 40) & 0xFFFF) as u16;
    format!("{:04x}.{:04x}.{:04x}", b1, b2, b3)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_subnet_and_wildcard() {
        assert!(is_valid_subnet_mask("255.255.255.0"));
        assert!(is_valid_subnet_mask("255.255.255.252"));
        assert!(!is_valid_subnet_mask("255.0.255.0"));
        let ip = parse_ipv4("192.168.1.5").unwrap();
        let net = parse_ipv4("192.168.1.0").unwrap();
        let mask = parse_ipv4("255.255.255.0").unwrap();
        let wc = parse_ipv4("0.0.0.255").unwrap();
        assert!(ip_in_subnet(ip, net, mask));
        assert!(ip_matches_wildcard(ip, net, wc));
        assert_eq!(mask_to_prefix(mask), 24);
    }
}
