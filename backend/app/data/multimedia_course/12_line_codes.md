# Mã đường truyền: Unipolar, Polar, Bipolar và Manchester

**Mục tiêu:** Mô tả được quy tắc của bốn loại mã đường truyền, vẽ hoặc viết được dạng tín hiệu cho một dãy bit cho trước, và so sánh ưu nhược điểm của chúng.

## Ôn lại kiến thức cần có

- **Bit và dãy bit** (dòng bit PCM): ví dụ 10110010 là tám bit liên tiếp.
- **Mức điện áp:** tín hiệu số trên dây là điện áp ở một số mức cố định, ví dụ $+V$, 0 và $-V$ (với $V$ là một giá trị điện áp dương cho trước).
- **Đồ thị theo thời gian:** trục ngang là thời gian, mỗi bit chiếm một khoảng thời gian bằng nhau gọi là **chu kỳ bit**.
- **Thành phần một chiều (DC):** nếu tín hiệu trung bình luôn lệch về một phía (luôn dương hay luôn âm) thì có thành phần một chiều. Nhiều đường truyền không chuyển được thành phần này.
- **Đồng bộ:** bên nhận phải biết chính xác lúc nào bắt đầu mỗi bit.

## Mã đường là gì?

Bit 0 và 1 là khái niệm trừu tượng. Để gửi chúng trên dây, ta phải quy ước **mỗi bit ứng với mức điện áp nào**. Cách quy ước đó gọi là **mã đường** (line code, định dạng mã đường). Cùng một dãy bit nhưng dùng mã đường khác nhau sẽ cho các dạng tín hiệu khác nhau.

Bài giảng giới thiệu năm loại: Unipolar, Polar, Bipolar, Manchester và HDB3. Bài này học bốn loại đầu, HDB3 có bài riêng.

## Mã Unipolar

- Bit **1** biểu diễn bằng mức điện áp cao $+V$.
- Bit **0** biểu diễn bằng mức **0** (còn gọi là *space*).

"Unipolar" nghĩa là chỉ có **một cực** (một phía điện áp: 0 và $+V$).

## Mã Polar

- Bit **1** biểu diễn bằng mức cao $+V$.
- Bit **0** biểu diễn bằng mức thấp $-V$.

"Polar" là **hai cực**: dùng cả mức dương và mức âm.

## Mã Bipolar

Dùng **ba mức** điện áp để biểu diễn hai loại bit nhị phân:

- Các bit **1** biểu diễn bằng sự **thay đổi mức luân phiên**: bit 1 đầu tiên là $+V$, bit 1 tiếp theo là $-V$, rồi lại $+V$, và cứ thế.
- Bit **0** biểu diễn bằng mức **0**.

Ở bài này ta giả thiết bit 1 đầu tiên của dãy là $+V$ (nếu đề không cho điều kiện ban đầu khác).

## Mã Manchester

Mỗi bit được chia làm **hai nửa** và luôn có một lần chuyển mức ở giữa bit:

- Bit **1**: mức $+V$ trong nửa đầu và $-V$ trong nửa sau.
- Bit **0**: mức $-V$ trong nửa đầu và $+V$ trong nửa sau.

(Theo quy ước của bài giảng. Một số tài liệu khác quy ước ngược lại.)

## Dạng sóng của dãy 10110010

Mỗi cột ứng với một bit (Manchester mỗi bit chiếm hai cột vì chia hai nửa):

```text
Unipolar
 +V  ───│   │─── ───│       │───│   
  0     │───│       │─── ───│   │───
 -V                                 
     1   0   1   1   0   0   1   0  

Polar
 +V  ───│   │─── ───│       │───│   
  0     │   │       │       │   │   
 -V     │───│       │─── ───│   │───
     1   0   1   1   0   0   1   0  

Bipolar
 +V  ───│       │───│               
  0     │───│   │   │─── ───│   │───
 -V         │───│           │───│   
     1   0   1   1   0   0   1   0  

Manchester
 +V  ───│       │─── ───│   │───│       │───│   │─── ───│       │───
  0     │       │       │   │   │       │   │   │       │       │   
 -V     │─── ───│       │───│   │─── ───│   │───│       │─── ───│   
       1       0       1       1       0       0       1       0    
```

## So sánh

| Mã | Số mức | Điểm mạnh | Điểm yếu |
| --- | --- | --- | --- |
| **Unipolar** | 2 | Đơn giản nhất | Có thành phần một chiều; dãy dài toàn 0 hoặc toàn 1 làm mất đồng bộ |
| **Polar** | 2 | Mức dương và âm gần cân bằng hơn | Dãy dài toàn 0 hoặc toàn 1 vẫn khó đồng bộ |
| **Bipolar** | 3 | Không có thành phần một chiều (các bit 1 luân phiên cực) | Dãy dài toàn bit 0 cho mức 0 liên tục, mất đồng bộ |
| **Manchester** | 2 | Luôn có chuyển mức giữa bit nên bên nhận tự lấy nhịp; không có thành phần một chiều | Mỗi bit đổi mức hai lần nên cần băng thông lớn hơn |

Điểm yếu của Bipolar với chuỗi dài bit 0 là lý do ra đời mã **HDB3** (bài sau).

## Bài tập 1 (slide) và lời giải

Biểu diễn dòng bit PCM **00111010010111** theo mã **Unipolar** và **Manchester**.

Dãy gồm 14 bit: 0 0 1 1 1 0 1 0 0 1 0 1 1 1.

**Unipolar** (mỗi mức ứng với một bit):

| Bit | 0 | 0 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 1 | 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mức | 0 | 0 | +V | +V | +V | 0 | +V | 0 | 0 | +V | 0 | +V | +V | +V |

**Manchester** (mỗi bit gồm nửa đầu, nửa sau; "+" là $+V$, "-" là $-V$):

| Bit | 0 | 0 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 1 | 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hai nửa | -+ | -+ | +- | +- | +- | -+ | +- | -+ | -+ | +- | -+ | +- | +- | +- |

## Bài tập 2 (slide): Polar và Bipolar

Dòng bit **1011000110000011** (16 bit). Mã HDB3 của bài này có ở bài sau.

| Bit | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Polar** | +V | -V | +V | +V | -V | -V | -V | +V | +V | -V | -V | -V | -V | -V | +V | +V |
| **Bipolar** | +V | 0 | -V | +V | 0 | 0 | 0 | -V | +V | 0 | 0 | 0 | 0 | 0 | -V | +V |

Trong dãy Bipolar, các bit 1 theo thứ tự lần lượt là $+V, -V, +V, -V, +V, -V, +V$: luôn xen kẽ.

## Những chỗ dễ nhầm

- **Nhầm Unipolar với Polar.** Unipolar dùng 0 và $+V$; Polar dùng $-V$ và $+V$.
- **Quên luân phiên cực** của các bit 1 trong Bipolar.
- **Quên rằng bit 0 của Bipolar là mức 0,** không phải $-V$.
- **Đảo thứ tự hai nửa của Manchester.** Bit 1 là $+V$ rồi $-V$ (theo quy ước bài giảng).
- **Không nêu giả thiết** về cực của bit 1 đầu tiên khi làm Bipolar.

## Tóm tắt

- Unipolar: 1 là $+V$, 0 là 0.
- Polar: 1 là $+V$, 0 là $-V$.
- Bipolar: 0 là mức 0, các bit 1 luân phiên $+V$, $-V$.
- Manchester: mỗi bit có hai nửa; 1 là $+V$ rồi $-V$, 0 là $-V$ rồi $+V$; luôn chuyển mức giữa bit.

## Tự kiểm tra

1. Biểu diễn dòng bit 1100101 theo mã Bipolar (bit 1 đầu tiên là $+V$).
2. Biểu diễn dòng bit 0110 theo mã Manchester.
3. Mã nào có thể tự lấy nhịp vì luôn có chuyển mức giữa mỗi bit?

**Đáp án.** (1) Bit 1 xen kẽ cực: $+V, -V, 0, 0, +V, 0, -V$. (2) Bit 0 là $-+$, bit 1 là $+-$: $-+,\ +-,\ +-,\ -+$. (3) Mã Manchester.
