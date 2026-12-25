# LwRouterSlim 5.0 (Rust Edition)

Bản dịch ngược và xây dựng lại hoàn toàn bằng **Rust** (native GUI `eframe/egui` + CLI không phụ thuộc JRE/DLL bản quyền) từ **RouterSim CCNA Network Visualizer 5.0** (`D:\QuanTriMang\RouterSim\RouterSim\CCNA5`).

## Kiến trúc 3 tầng chuẩn Codex (`codex-rs`)

```text
D:\lwrouterslim\
├── apps\
│   ├── desktop\        # Native Rust GUI (lwrouterslim.exe): Network Visualizer, Device List, Multi-tab Console, Host IP GUI, Net Configs, Net Detective, Net Packet Monitor, Net Assessment
│   └── cli\            # Headless CLI & kiểm thử (lwrouterslim-cli.exe): inspect, console, assess, self-test
├── modules\            # Các feature module ngang hàng (không phụ thuộc chéo nội bộ)
│   ├── rsm-codec\      # Parser & Writer XML tương thích 100% NV4 (ccna4_0.xsd) & NV5 (nv5.xsd)
│   ├── sim-engine\     # L2/L3 engine: Switching/VLAN/802.1Q/ISL, RIP v1-v2, IGRP, EIGRP, OSPF, BGP, Static/Default, ACL, NAT/PAT, DHCP, CDP, Frame Relay, Ping, Traceroute, Telnet
│   ├── ios-cli\        # Trình thông dịch Cisco IOS & Host CLI (viết tắt lệnh, Tab completion, `?` help, lịch sử lệnh, đầy đủ mode)
│   ├── net-detective\  # Bộ chẩn đoán lỗi mạng tự động (Net Detective)
│   └── net-assessment\ # Bộ chấm điểm Master vs Test + xuất báo cáo HTML
├── packages\
│   ├── contracts\      # Schema, DTO và trait `SimulationOps` dùng chung
│   └── core\           # Toán học IPv4/CIDR/Wildcard/MAC, Cisco Type-7, Device Factory
├── assets\             # Icon thiết bị, template lệnh show, parser grammar và 101 file .rsm gốc
├── scripts\            # check-boundaries.mjs (kiểm tra hướng phụ thuộc 3 tầng)
└── runtime\            # Dữ liệu phát sinh cục bộ (log, báo cáo xuất ra)
```

## Chạy ứng dụng

- **Chạy GUI desktop**: mở trực tiếp `D:\lwrouterslim\run-lwrouterslim.bat` hoặc `D:\lwrouterslim\target\release\lwrouterslim.exe` (tự động nạp `assets/networks/bai1.rsm`).
- **Build & Test toàn workspace**:
  ```powershell
  cd D:\lwrouterslim
  node scripts/check-boundaries.mjs
  cargo test --workspace
  cargo build --release --workspace
  ```
- **Chạy CLI**:
  ```powershell
  .\target\release\lwrouterslim-cli.exe self-test
  .\target\release\lwrouterslim-cli.exe inspect assets\networks\bai1.rsm
  .\target\release\lwrouterslim-cli.exe console assets\networks\bai1.rsm --device HaNoi
  .\target\release\lwrouterslim-cli.exe assess --master master.rsm --test test.rsm --html runtime\report.html
  ```
