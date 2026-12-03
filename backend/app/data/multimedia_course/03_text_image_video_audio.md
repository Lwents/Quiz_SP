# Văn bản, ảnh, video và âm thanh: mỗi loại dữ liệu có gì đặc biệt?

**Mục tiêu:** Nêu được đặc trưng của văn bản, ảnh tĩnh, video và âm thanh, tính được dung lượng thô của ảnh và video, và hiểu vì sao dữ liệu đa phương tiện cần được nén.

## Ôn lại kiến thức cần có

- **Bit và byte.** 1 byte gồm 8 bit. $1\ \text{KB} \approx 1000$ byte, $1\ \text{MB} \approx 1000\,000$ byte (trong bài này dùng cách tính gần đúng, các số có thể lệch chút ít so với cách tính theo lũy thừa của 2).
- **$n$ bit biểu diễn được $2^n$ giá trị.** 1 bit cho 2 giá trị, 8 bit cho 256 giá trị, 24 bit cho hơn 16 triệu giá trị.
- **Sóng hình sin** (Toán và Vật lý 11): có **biên độ** (độ lớn lớn nhất), **chu kỳ** $T$ (thời gian một dao động) và **tần số** $f = 1/T$ (số dao động mỗi giây, đơn vị Hz).
- **Bước sóng** $\lambda$ liên hệ với tần số $f$ và tốc độ truyền sóng $v$ bằng công thức $\lambda = v / f$. Tốc độ âm thanh trong không khí khoảng $340$ m/s.
- **Tích của các kích thước:** diện tích hình chữ nhật $= $ rộng $\times$ cao.

## Văn bản

Văn bản là tập hợp các ký tự, mỗi ký tự được biểu diễn bởi một số bit cố định gọi là **từ mã**.

- **Mã ASCII** dùng 7 bit cho mỗi ký tự, nên biểu diễn được $2^7 = 128$ ký tự (chữ cái, chữ số, dấu câu). Trong bộ nhớ, mỗi ký tự thường được lưu thành 1 byte.
- Một trang văn bản khoảng 2000 ký tự chiếm cỡ 2000 byte, tức khoảng 2 KB. Văn bản là loại dữ liệu **nhẹ nhất**.

## Ảnh tĩnh

Ảnh là lưới các **điểm ảnh** (pixel) trong không gian hai chiều. Mỗi điểm ảnh được biểu diễn bằng một số bit nhất định, gọi là **độ sâu màu**.

| Loại ảnh | Bit mỗi điểm ảnh | Số màu hoặc mức |
| --- | --- | --- |
| Đen trắng | 1 | 2 |
| Xám 256 mức | 8 | 256 |
| Màu thực (RGB) | 24 | hơn 16 triệu màu |

**Dung lượng thô** của ảnh $= $ rộng $\times$ cao $\times$ số bit mỗi điểm ảnh, đổi ra byte bằng cách chia cho 8.

- Ảnh $100 \times 100$ đen trắng: $100 \times 100 \times 1 / 8 = 1250$ byte.
- Ảnh $1024 \times 768$ màu thực: $1024 \times 768 \times 24 / 8 = 2\,359\,296$ byte, khoảng 2,4 MB.

Chỉ một bức ảnh màu cỡ vừa đã nặng vài megabyte nếu không nén.

## Video

Video là **chuỗi các ảnh tĩnh** phát nối tiếp nhau. Ta nhìn thấy chuyển động vì mỗi giây có nhiều ảnh (gọi là **khung hình**, frame) thay nhau. Số khung hình mỗi giây là **tỷ lệ khung hình** (frame rate). Theo slide:

| Chuẩn | Khung hình mỗi giây |
| --- | --- |
| NTSC (Mỹ, Nhật Bản) | 30 |
| PAL (Châu Âu) | 25 |
| SECAM (Pháp) | 24 (theo slide) |
| HDTV | 50 hoặc 60 |
| UHDTV | 120 |

Lưu ý: nhiều tài liệu khác ghi chuẩn SECAM cũng là 25 khung hình mỗi giây. Nếu gặp câu hỏi về mốc này, hãy hỏi lại giảng viên xem đáp án theo slide.

**Dung lượng thô của video** $= $ dung lượng một khung hình $\times$ số khung hình mỗi giây $\times$ thời gian.

Ví dụ video $640 \times 480$, màu thực 24 bit, 25 khung hình mỗi giây:

- Một khung hình: $640 \times 480 \times 3 = 921\,600$ byte.
- Một giây: $921\,600 \times 25 = 23\,040\,000$ byte, khoảng 23 MB.
- Một giờ: $23\,040\,000 \times 3600 \approx 83$ tỷ byte, khoảng 83 GB.

Một giờ video thô chiếm 83 GB nên không ai lưu hay truyền như vậy. Đó là lý do **nén dữ liệu** (bài *Thuật toán Huffman* mở đầu cho chủ đề này) là bắt buộc trong đa phương tiện.

## Âm thanh

Âm thanh (tiếng nói, âm nhạc, tiếng ồn) là **tín hiệu tương tự một chiều biến thiên theo thời gian**. Nó lan truyền nhờ **áp suất** và tương tác giữa các phân tử trong môi trường truyền (không khí, nước…), nên không truyền được trong chân không.

Sóng âm có dạng hình sin với ba đặc trưng:

| Đặc trưng | Ý nghĩa | Cảm nhận |
| --- | --- | --- |
| **Tần số** | Số dao động mỗi giây (Hz) | Cao độ: tần số cao thì tiếng cao (thanh), tần số thấp thì tiếng trầm |
| **Bước sóng** | Quãng đường sóng đi được trong một chu kỳ | Liên hệ với tần số: $\lambda = v/f$ |
| **Biên độ** | Độ lớn của dao động | Độ to nhỏ của âm thanh |

**Tai người nghe được từ khoảng 20 Hz đến 20 000 Hz.** Giới hạn trên giảm dần theo tuổi tác.

Bước sóng tương ứng với tốc độ âm 340 m/s:

| Tần số | Bước sóng $\lambda = 340 / f$ |
| --- | --- |
| 20 Hz | 17 m |
| 1000 Hz | 0,34 m |
| 20 000 Hz | 0,017 m (khoảng 1,7 cm) |

## Những chỗ dễ nhầm

- **Nhầm tần số với biên độ.** Tần số quyết định cao thấp, biên độ quyết định to nhỏ.
- **Quên nhân với độ sâu màu** khi tính dung lượng ảnh (nhân 24 bit rồi chia 8 ra byte, không phải nhân 24 ra byte).
- **Nhầm bit với byte** khi đổi đơn vị (1 byte = 8 bit).
- **Nghĩ video chỉ là một tệp lớn.** Video là chuỗi ảnh; dung lượng tăng theo số khung hình và thời gian.

## Tóm tắt

- Văn bản dùng từ mã cho mỗi ký tự (ASCII 7 bit) và rất nhẹ.
- Ảnh là lưới điểm ảnh; dung lượng $= $ rộng $\times$ cao $\times$ số bit mỗi điểm ảnh.
- Video là chuỗi ảnh theo tỷ lệ khung hình; dung lượng thô rất lớn nên phải nén.
- Âm thanh là tín hiệu tương tự có tần số, bước sóng, biên độ; tai người nghe khoảng 20 đến 20 000 Hz.

## Tự kiểm tra

1. Một ảnh màu thực $800 \times 600$ (24 bit mỗi điểm ảnh) có dung lượng thô khoảng bao nhiêu byte?
2. Một video $320 \times 240$, 24 bit, 30 khung hình mỗi giây dài 10 giây. Dung lượng thô là bao nhiêu byte?
3. Âm thanh tần số 500 Hz lan truyền trong không khí ($v = 340$ m/s) có bước sóng bao nhiêu mét?

**Đáp án.** (1) $800 \times 600 \times 24 / 8 = 1\,440\,000$ byte (khoảng 1,4 MB). (2) Một khung: $320 \times 240 \times 3 = 230\,400$ byte. Một giây: $230\,400 \times 30 = 6\,912\,000$ byte. Mười giây: $69\,120\,000$ byte (khoảng 69 MB). (3) $\lambda = 340 / 500 = 0{,}68$ m.
