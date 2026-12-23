fn main() {
    // SQLx embeds migrations in the binary. Rebuild when files are added, too.
    println!("cargo:rerun-if-changed=../../migrations");
}
