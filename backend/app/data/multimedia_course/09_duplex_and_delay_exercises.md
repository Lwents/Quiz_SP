# Phương thức liên lạc và bài tập tính thời gian truyền

**Mục tiêu:** Phân biệt đơn công, bán song công và song công; vận dụng các công thức trễ để tính tổng thời gian hai trạm trao đổi xong dữ liệu.

## Ôn lại kiến thức cần có

- **Công thức trễ** (bài trước): $t_s = N / v$ (số bit chia tốc độ phát) và $t_p = S / v_p$ (khoảng cách chia tốc độ lan truyền).
- **Trễ xử lý:** mỗi gói tốn một khoảng thời gian xử lý khi thu và phát; tổng trễ xử lý $=$ số gói $\times$ trễ xử lý mỗi gói.
- **Đổi đơn vị:** 1 byte $= 8$ bit; 1 s $= 1000$ ms.
- **Hàm max:** $\max(a, b)$ là số lớn hơn trong hai số.
- **Hai việc xảy ra đồng thời thì thời gian chung là thời gian của việc lâu hơn;** hai việc nối tiếp thì cộng lại.

## Ba phương thức liên lạc

| Phương thức | Hướng truyền | Ví dụ |
| --- | --- | --- |
| **Đơn công** (simplex) | Dữ liệu chỉ đi **một hướng** | Phát thanh, truyền hình |
| **Bán song công** (half duplex) | Đi được hai hướng nhưng **tại một thời điểm chỉ một hướng** | Bộ đàm |
| **Song công** (full duplex) | Đi **hai hướng đồng thời** | Điện thoại |

Hình dung bằng con đường: đơn công như đường một chiều; bán song công như cầu hẹp chỉ cho xe đi một hướng mỗi lần; song công như đường hai làn cho xe đi cả hai hướng cùng lúc.

Phương thức liên lạc ảnh hưởng trực tiếp tới thời gian trao đổi:

- Bán song công: hai bên **thay phiên**, nên tổng thời gian là **tổng** hai chiều.
- Song công: hai chiều chạy **đồng thời**, nên tổng thời gian là chiều **lâu hơn**.

## Bài tập 1: chưa nói rõ phương thức

**Đề (slide):** Trạm A có 10 gói tin truyền cho B; trạm B có 12 gói tin truyền cho A. Mỗi gói 300 byte. Biết tốc độ phát $v = 33\,600$ b/s, trễ xử lý khi thu và phát một gói là $T_{xl} = 2$ ms. Tính tổng thời gian truyền để A, B trao đổi xong dữ liệu.

Đề không cho khoảng cách nên **bỏ qua trễ truyền dẫn**. Đề cũng chưa nói phương thức liên lạc, nên hãy nêu giả thiết rõ ràng trong bài làm.

**Chiều A sang B** (10 gói):

- Số bit: $10 \times 300 \times 8 = 24\,000$ bit.
- Trễ đồng bộ: $24\,000 / 33\,600 \approx 0{,}7143$ s $\approx 714{,}3$ ms.
- Trễ xử lý: $10 \times 2 = 20$ ms.
- $T_{A \to B} \approx 714{,}3 + 20 = 734{,}3$ ms.

**Chiều B sang A** (12 gói):

- Số bit: $12 \times 300 \times 8 = 28\,800$ bit.
- Trễ đồng bộ: $28\,800 / 33\,600 \approx 0{,}8571$ s $\approx 857{,}1$ ms.
- Trễ xử lý: $12 \times 2 = 24$ ms.
- $T_{B \to A} \approx 857{,}1 + 24 = 881{,}1$ ms.

| Giả thiết | Tổng thời gian |
| --- | --- |
| Song công (hai chiều đồng thời) | $\max(734{,}3;\ 881{,}1) = 881{,}1$ ms |
| Bán song công (lần lượt) | $734{,}3 + 881{,}1 = 1615{,}4$ ms |

## Bài tập 2: song công toàn phần và có khoảng cách

**Đề (slide):** Trạm A có 11 gói truyền cho B; trạm B có 8 gói truyền cho A. Mỗi gói 300 byte. $v = 33\,600$ b/s, $T_{xl} = 2$ ms mỗi gói, khoảng cách $S_{AB} = 1000$ m. A và B trao đổi theo phương thức **song công toàn phần**. Tính tổng thời gian trao đổi xong dữ liệu.

Vì song công nên hai chiều chạy đồng thời và tổng thời gian là $\max(T_{A \to B},\ T_{B \to A})$. Trễ truyền dẫn cho mỗi chiều (tốc độ lan truyền $2 \times 10^8$ m/s):

$$t_p = \frac{1000}{2 \times 10^8} = 5 \times 10^{-6}\ \text{s} = 0{,}005\ \text{ms}$$

**Chiều A sang B** (11 gói):

- Số bit: $11 \times 300 \times 8 = 26\,400$ bit.
- Trễ đồng bộ: $26\,400 / 33\,600 \approx 0{,}7857$ s $\approx 785{,}7$ ms.
- Trễ xử lý: $11 \times 2 = 22$ ms.
- $T_{A \to B} \approx 785{,}7 + 0{,}005 + 22 \approx 807{,}7$ ms.

**Chiều B sang A** (8 gói):

- Số bit: $8 \times 300 \times 8 = 19\,200$ bit.
- Trễ đồng bộ: $19\,200 / 33\,600 \approx 0{,}5714$ s $\approx 571{,}4$ ms.
- Trễ xử lý: $8 \times 2 = 16$ ms.
- $T_{B \to A} \approx 571{,}4 + 0{,}005 + 16 \approx 587{,}4$ ms.

**Kết quả:** $T = \max(807{,}7;\ 587{,}4) \approx 807{,}7$ ms. Chiều A sang B lâu hơn nên quyết định tổng thời gian.

### Đối chiếu với bài giải mẫu

Bài giải mẫu trên lớp cho kết quả **807,005 ms**. Có hai điểm khác biệt nhỏ so với cách tính chính xác ở trên:

1. Bài giải mẫu **làm tròn xuống** $0{,}7857$ s thành 785 ms (đúng là khoảng 785,7 ms), nên tổng ra $785 + 0{,}005 + 22 = 807{,}005$ ms thay vì 807,7 ms.
2. Ở chiều B sang A, bài giải mẫu dùng trễ xử lý $2 \times 11 = 22$ ms. Trạm B chỉ gửi 8 gói nên theo cùng quy tắc là $2 \times 8 = 16$ ms.

Cả hai điểm đều **không làm đổi đáp án cuối**, vì chiều A sang B vẫn lâu hơn nhiều. Khi làm bài, hãy tính chính xác, nêu rõ cách làm tròn và nếu giảng viên yêu cầu thì đưa ra đáp án theo bài giải mẫu (khoảng 807 ms).

## Cách làm một bài tính thời gian truyền

1. Xác định **phương thức liên lạc** (song công hay bán song công).
2. Với mỗi chiều, tính **tổng số bit** $= $ số gói $\times$ byte mỗi gói $\times 8$.
3. Tính **trễ đồng bộ** $=$ tổng số bit $/$ tốc độ phát, đổi ra mili giây.
4. Tính **trễ xử lý** $=$ số gói $\times$ trễ xử lý mỗi gói.
5. Nếu có khoảng cách, tính **trễ truyền dẫn**.
6. Cộng ba trễ của từng chiều.
7. Song công lấy $\max$; bán song công lấy tổng.

## Những chỗ dễ nhầm

- **Quên nhân với số gói** khi tính trễ xử lý.
- **Quên đổi byte ra bit.**
- **Cộng hai chiều** khi đề nói song công (phải lấy chiều lâu hơn).
- **Dùng chung số gói của một chiều cho cả hai chiều.**
- **Làm tròn quá sớm** nên sai lệch tích lũy.

## Tóm tắt

- Đơn công một hướng; bán song công hai hướng nhưng lần lượt; song công hai hướng đồng thời.
- Mỗi chiều có tổng trễ gồm trễ đồng bộ, trễ xử lý và (nếu có) trễ truyền dẫn.
- Song công: lấy chiều lâu hơn; bán song công: cộng hai chiều.

## Tự kiểm tra

1. Điện thoại, bộ đàm và truyền hình lần lượt thuộc phương thức nào?
2. Trạm A gửi 5 gói, trạm B gửi 7 gói, mỗi gói 200 byte, tốc độ phát 32 000 b/s, trễ xử lý 1 ms mỗi gói, bỏ qua khoảng cách, song công. Tổng thời gian là bao nhiêu ms?
3. Vẫn đề trên nhưng bán song công. Tổng thời gian là bao nhiêu ms?

**Đáp án.** (1) Điện thoại: song công; bộ đàm: bán song công; truyền hình: đơn công. (2) Chiều A sang B: $5 \times 200 \times 8 = 8000$ bit, $8000 / 32\,000 = 0{,}25$ s $= 250$ ms, cộng $5 \times 1 = 5$ ms, được 255 ms. Chiều B sang A: $7 \times 200 \times 8 = 11\,200$ bit, $11\,200 / 32\,000 = 0{,}35$ s $= 350$ ms, cộng 7 ms, được 357 ms. Song công: $\max(255;\ 357) = 357$ ms. (3) Bán song công: $255 + 357 = 612$ ms.
