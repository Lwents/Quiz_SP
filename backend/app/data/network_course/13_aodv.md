# AODV: tìm đường và sửa đường khi mạng đổi

**Mục tiêu:** Kể đúng vai trò của RREQ, RREP, RERR, HELLO và sequence number; xử lý được tình huống bảng định tuyến mất nút kế tiếp.

## Ôn lại kiến thức cần có

- **Giao thức reactive** chỉ tìm đường khi cần gửi dữ liệu (bài *Định tuyến MANET: biết đường sẵn hay tìm khi cần?*).
- **Bảng định tuyến** ghi với mỗi đích: nút kế tiếp (next hop) và số hop. Muốn tới D thì gửi cho nút nào?
- **Broadcast (quảng bá):** gửi một tin cho mọi hàng xóm ở gần, và các hàng xóm có thể phát tiếp. **Unicast:** gửi cho một nút cụ thể.
- **Hop** là một chặng. Đường A → B → C → D dài 3 hop.
- **Số thứ tự** là con số tăng dần. Số lớn hơn nghĩa là mới hơn, giống số báo: số báo 120 mới hơn số báo 115.

## AODV là gì?

**AODV** (*Ad hoc On-demand Distance Vector*) là giao thức định tuyến **theo nhu cầu** cho mạng ad hoc. Nút không liên tục tìm mọi đường có thể. Nó chỉ khám phá tuyến khi cần gửi gói tin tới một đích chưa biết.

## Năm loại thông điệp

| Thông điệp | Viết tắt của | Làm gì |
| --- | --- | --- |
| **RREQ** | Route Request | Hỏi đường: "ai biết đường tới D?" |
| **RREP** | Route Reply | Trả lời: "tôi biết (hoặc tôi là D), đây là đường" |
| **RERR** | Route Error | Báo tuyến đã hỏng để các nút liên quan bỏ nó |
| **HELLO** | — | Nhắn định kỳ để biết hàng xóm còn đó không |
| **RREP-ACK** | — | Xác nhận đã nhận RREP, chỉ dùng khi RREP yêu cầu xác nhận |

## Ví dụ: A muốn gửi cho D

Mạng có các liên kết A–B, B–C, B–E, C–D và E–D:

```text
          C
        /   \
A ---- B     D
        \   /
          E
```

1. **A hỏi đường.** A tra bảng và không có tuyến tới D, nên A phát **RREQ** cho các hàng xóm.
2. **B chuyển tiếp.** B nhận RREQ, ghi nhớ "muốn về A thì đi qua A" (đường ngược). B không biết đường tới D nên phát tiếp RREQ cho C và E.
3. **C và E chuyển tiếp.** Cả hai ghi đường ngược về A qua B rồi phát tiếp tới D.
4. **D trả lời.** D nhận RREQ (giả sử tới từ C trước), ghi đường ngược về A qua C. Vì D chính là đích, nó gửi **RREP** ngược về theo đường D → C → B → A. RREQ tới sau từ E bị bỏ vì cùng một yêu cầu đã xử lý rồi.
5. **A có tuyến.** Mỗi nút dọc đường RREP ghi **nút kế tiếp tới D**. Bảng của A có dòng: đích D, nút kế tiếp B, số hop 3.

| Nút | Bảng định tuyến tới D sau bước 5 |
| --- | --- |
| A | Nút kế tiếp B, 3 hop |
| B | Nút kế tiếp C, 2 hop |
| C | Nút kế tiếp D, 1 hop |

A bắt đầu gửi **DATA** theo A → B → C → D.

## Khi tuyến bị đứt

Giả sử liên kết C–D mất (C di chuyển đi xa D hoặc hết pin). Chuyện gì xảy ra?

1. C phát hiện: gửi DATA cho D thất bại, hoặc không nghe **HELLO** của D trong thời gian quy định.
2. C phát **RERR** ngược về B, rồi B báo tiếp cho A. Các nút này **đánh dấu hỏng** những tuyến có phụ thuộc vào liên kết C–D.
3. Khi A còn dữ liệu cho D, A không có tuyến hợp lệ, nên phát **RREQ** mới và tìm được đường vòng A → B → E → D.

Quy tắc quan trọng: nút **không được** cứ gửi DATA lên một liên kết đã mất rồi coi như đã tới đích. Phải đánh dấu tuyến hỏng và báo lỗi.

## Sequence number và thời gian sống

Trong mạng nhiều nút, cùng một yêu cầu có thể đi vòng rồi quay lại chỗ cũ. Hai công cụ giúp chống điều đó:

- **Sequence number** đánh dấu thông tin về một đích **mới hay cũ**. Nút chỉ chấp nhận tuyến có sequence number lớn hơn; nếu bằng nhau thì chọn tuyến ít hop hơn. Khi tuyến hỏng, sequence number của đích được tăng lên nên các tuyến cũ không bị dùng lại nhầm.
- Mỗi yêu cầu tuyến còn được nhận diện bằng **nguồn và số yêu cầu**, nên một nút thấy lại cùng RREQ sẽ không xử lý lần hai.
- **TTL/lifespan** giới hạn phạm vi hoặc thời gian lan của thông điệp.

Đừng nhầm **sequence number** với **số hop**: một cái cho biết thông tin **mới hay cũ**, cái kia cho biết đường đi **dài bao nhiêu**.

## Những chỗ dễ nhầm

- **RREP không đi theo đường quảng bá.** RREQ được quảng bá, còn RREP quay về **theo đường ngược** (unicast).
- **Sequence number không phải độ dài đường đi.**
- **RERR chỉ báo tuyến hỏng, không tự tìm đường mới.** Việc tìm đường mới là do RREQ.
- **Không tuyến nào được dùng vĩnh viễn.** Tuyến có thời gian sống và có thể hết hạn khi không dùng.

## Tóm tắt

- AODV tìm đường khi cần: RREQ hỏi, RREP trả lời, RERR báo lỗi, HELLO kiểm tra hàng xóm.
- RREQ lan đi, RREP quay lại theo đường ngược, và mỗi nút ghi nút kế tiếp tới đích.
- Khi tuyến hỏng: đánh dấu, báo RERR, rồi tìm lại bằng RREQ mới.
- Sequence number cho biết độ mới của thông tin; hop cho biết độ dài đường.

## Tự kiểm tra

1. A không biết đường tới D: thông điệp đầu tiên để hỏi đường là gì? Một nút đã biết đường nhận RREQ: nó trả gì? Khi tuyến đang dùng bị đứt: thông điệp báo lỗi là gì?
2. Nút 3 đang chuyển gói qua nút 5 nhưng liên kết tới 5 mất. Nút 3 cần làm gì?
3. Vì sao cần sequence number mà không chỉ dùng số hop?

**Đáp án.** (1) Lần lượt là **RREQ**, **RREP** và **RERR**. (2) Nút 3 phải xác định các tuyến dùng nút 5 làm next hop, đánh dấu chúng hỏng và báo lỗi (RERR) cho các nút liên quan. Nó không được gửi tiếp DATA lên liên kết đã mất. (3) Số hop chỉ cho biết độ dài đường, không cho biết thông tin đó mới hay cũ. Một tuyến cũ ngắn vẫn có thể đã hỏng, nên sequence number giúp ưu tiên thông tin mới hơn và tránh lặp vô hạn.

*Đọc slide K74 số 6, trang 1–30.*
