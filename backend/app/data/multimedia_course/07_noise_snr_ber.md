# Nhiễu, băng thông, tỷ số tín hiệu trên nhiễu và tỷ lệ lỗi bit

**Mục tiêu:** Kể tên các loại nhiễu, tính được băng thông của tín hiệu, tính tỷ số tín hiệu trên nhiễu (SNR) bằng dB và tính được số bit lỗi từ tỷ lệ lỗi bit (BER).

## Ôn lại kiến thức cần có

- **Công suất** đo bằng oát (W) hoặc milioát (mW); $1\ \text{W} = 1000\ \text{mW}$.
- **Logarit thập phân** (Toán 12): $\log_{10} 10 = 1$, $\log_{10} 100 = 2$, $\log_{10} 1000 = 3$, và $\log_{10} 2 \approx 0{,}301$. Logarit biến phép nhân thành phép cộng.
- **Lũy thừa của 10 âm:** $10^{-5} = 0{,}00001$, tức một phần một trăm nghìn.
- **Tần số và dải tần** (bài trước): độ rộng dải tần $= f_{\max} - f_{\min}$.
- **Tỷ số hai đại lượng:** thương của hai số, cho biết đại lượng này gấp bao nhiêu lần đại lượng kia.

## Nhiễu là gì?

**Nhiễu** là các tín hiệu ngoài ý muốn xuất hiện trong hệ thống hoặc trên đường truyền. Dưới ảnh hưởng của nhiễu, tín hiệu có thể bị biến dạng hoặc gây lỗi. Bài giảng nêu bốn loại:

| Loại nhiễu | Nguyên nhân | Đặc điểm |
| --- | --- | --- |
| **Nhiễu nhiệt** (thermal noise) | Chuyển động nhiệt của các hạt mang điện trong thiết bị | Luôn có mặt, mức khá ổn định |
| **Nhiễu xuyên âm / xuyên kênh** (crosstalk) | Tín hiệu từ đường truyền này lọt sang đường khác | Thường cùng độ lớn hoặc nhỏ hơn nhiễu nhiệt |
| **Nhiễu xung** (impulse noise) | Xung ngắn, mạnh, bất thường (sét, đóng cắt thiết bị điện) | Làm hỏng một cụm bit |
| **Nhiễu điều chế** (intermodulation noise) | Nhiều tần số dùng chung môi trường truyền; do môi trường và thiết bị thu phát không tuyến tính | Sinh ra tín hiệu có tần số bằng tổng, hiệu hoặc tích các tần số ban đầu |

Hình dung nhiễu xuyên âm như khi bạn nghe điện thoại mà thoáng nghe thấy cuộc nói chuyện của người khác.

## Cường độ tín hiệu và băng thông

- **Cường độ tín hiệu** thường được biểu diễn bằng công suất hoặc bằng điện áp trên tổng trở tải.
- **Tỷ số cường độ hai tín hiệu** dùng để mô tả **độ lợi** (tín hiệu mạnh lên) hoặc **độ suy giảm** (yếu đi) của hệ thống.
- **Băng thông** của tín hiệu là dải tần số chứa hầu hết công suất của tín hiệu: $B = f_{\max} - f_{\min}$.

Ví dụ: tín hiệu thoại từ 300 Hz đến 3400 Hz có băng thông $B = 3400 - 300 = 3100$ Hz.

## Đơn vị decibel (dB)

Tỷ số công suất rất lớn hoặc rất nhỏ nên người ta dùng **decibel**:

$$N_{\text{dB}} = 10 \log_{10} \frac{P_1}{P_2}$$

Trong đó $N_{\text{dB}}$ là tỷ số tính bằng decibel, còn $P_1$ và $P_2$ là hai công suất cần so sánh.

| Tỷ số công suất $P_1/P_2$ | Giá trị dB |
| --- | --- |
| 2 lần | khoảng 3 dB |
| 10 lần | 10 dB |
| 100 lần | 20 dB |
| 1000 lần | 30 dB |
| 1 lần (bằng nhau) | 0 dB |

Mỗi khi tăng thêm 10 dB, công suất gấp 10 lần. Số âm nghĩa là tín hiệu yếu đi (suy giảm).

**dBm** là mức công suất so với 1 mW: $P\ (\text{dBm}) = 10 \log_{10} (P / 1\ \text{mW})$.

| Công suất | dBm |
| --- | --- |
| 1 mW | 0 dBm |
| 10 mW | 10 dBm |
| 0,1 mW | $-10$ dBm |
| 2 dBm | khoảng 1,585 mW |
| $-22$ dBm | khoảng 0,0063 mW |

## Tỷ số tín hiệu trên nhiễu (SNR)

**SNR** (Signal to Noise Ratio) là tỷ số công suất tín hiệu có ích trên công suất nhiễu. SNR càng lớn thì tín hiệu càng "sạch". Khi cả hai công suất đều tính bằng dBm thì **SNR (dB) $=$ mức tín hiệu (dBm) $-$ mức nhiễu (dBm)**.

Ví dụ trong bài giảng: tín hiệu có công suất 2 dBm, mức nhiễu là $-22$ dBm.

$$\text{SNR} = 2 - (-22) = 24\ \text{dB}$$

(Slide ghi đơn vị là dBm, nhưng hiệu của hai mức dBm là một tỷ số nên đơn vị đúng là dB.) 24 dB nghĩa là công suất tín hiệu gấp khoảng $10^{2{,}4} \approx 251$ lần công suất nhiễu. Kiểm tra bằng mW: $1{,}585 / 0{,}0063 \approx 251$.

Một ví dụ khác: tín hiệu 10 mW, nhiễu 0,1 mW. Tỷ số $= 10 / 0{,}1 = 100$ lần, nên SNR $= 10 \log_{10} 100 = 20$ dB.

## Tỷ lệ lỗi bit (BER)

**BER** (Bit Error Ratio) là tỷ lệ bit bị lỗi:

$$\text{BER} = \frac{N_e}{N}$$

Trong đó $N_e$ là tổng số bit lỗi và $N$ là tổng số bit truyền.

Ví dụ trong bài giảng: với điện thoại, yêu cầu $\text{BER} < 10^{-5}$.

- Truyền $1\,000\,000$ bit thì số bit lỗi tối đa chấp nhận được là $1\,000\,000 \times 10^{-5} = 10$ bit.
- Một đường truyền 64 kb/s (64 000 bit mỗi giây) với BER $= 10^{-5}$ sẽ có khoảng $64\,000 \times 10^{-5} = 0{,}64$ bit lỗi mỗi giây.

SNR cao thì BER thấp; nhiễu mạnh làm tăng BER.

## Những chỗ dễ nhầm

- **Dùng tỷ số thường rồi gọi là dB.** dB là $10 \log_{10}$ của tỷ số công suất.
- **Cộng trừ công suất bằng mW và dBm lẫn lộn.** Với dBm, phép trừ hai mức cho ra dB, còn phép cộng hai mức công suất không đơn giản như cộng số.
- **Nhầm SNR với BER.** SNR đo "sạch hay bẩn" của tín hiệu; BER đo hậu quả là bao nhiêu bit sai.
- **Quên rằng nhiễu nhiệt luôn tồn tại.**

## Tóm tắt

- Có bốn loại nhiễu: nhiễu nhiệt, xuyên âm, xung, điều chế.
- Băng thông $B = f_{\max} - f_{\min}$.
- dB $= 10 \log_{10}$ (tỷ số công suất); gấp đôi công suất là khoảng 3 dB, gấp 10 lần là 10 dB.
- SNR (dB) $=$ mức tín hiệu (dBm) $-$ mức nhiễu (dBm).
- BER $=$ số bit lỗi chia tổng số bit truyền.

## Tự kiểm tra

1. Tín hiệu có công suất 5 dBm và nhiễu $-20$ dBm. SNR là bao nhiêu dB?
2. Tín hiệu có công suất 1000 lần công suất nhiễu. SNR là bao nhiêu dB?
3. Truyền $5 \times 10^6$ bit với BER $= 2 \times 10^{-6}$. Dự kiến bao nhiêu bit lỗi?

**Đáp án.** (1) $5 - (-20) = 25$ dB. (2) $10 \log_{10} 1000 = 30$ dB. (3) $5 \times 10^6 \times 2 \times 10^{-6} = 10$ bit lỗi.
