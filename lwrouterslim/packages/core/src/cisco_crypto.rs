/// Cisco IOS Type-7 (Vigenere) password obfuscation & display formatting.
const VIGENERE_KEY: &[u8] = b"dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87";

pub fn cisco_type7_encrypt(plain: &str, seed: usize) -> String {
    let s = seed % 16;
    let mut out = format!("{:02}", s);
    for (i, b) in plain.as_bytes().iter().enumerate() {
        let key_byte = VIGENERE_KEY[(s + i) % VIGENERE_KEY.len()];
        out.push_str(&format!("{:02X}", b ^ key_byte));
    }
    out
}

pub fn format_ios_password(plain: &str, encrypt: bool) -> String {
    if encrypt {
        format!("7 {}", cisco_type7_encrypt(plain, 2))
    } else {
        plain.to_string()
    }
}

pub fn format_ios_secret(plain: &str) -> String {
    // Deterministic lightweight Cisco-style $1$ token for show running-config display
    let mut h: u64 = 0xcbf29ce484222325;
    for b in plain.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("5 $1$mERr${:016x}Lw", h)
}
