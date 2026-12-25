pub mod cisco_crypto;
pub mod device_factory;
pub mod ipv4;

pub use cisco_crypto::*;
pub use device_factory::*;
pub use ipv4::*;

pub fn current_time_string() -> String {
    chrono::Local::now().format("%H:%M:%S%.3f").to_string()
}

pub fn current_ios_clock() -> String {
    chrono::Local::now()
        .format("*%H:%M:%S.000 UTC %a %b %d %Y")
        .to_string()
}
