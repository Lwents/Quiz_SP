//! Keep layered diagrams compact on the model side. Only the renderer creates SVG.
use std::fmt::Write;

pub(super) fn requested(question: &str) -> bool {
    let text = question.to_lowercase();
    ["vẽ", "sơ đồ", "minh họa", "so do", "diagram", "draw"]
        .iter()
        .any(|s| text.contains(s))
        && (text.split(|c: char| !c.is_alphanumeric()).any(|s| s == "osi")
            || [" tầng", " layer", "tcp/ip"].iter().any(|s| text.contains(s)))
}

pub(super) const RULES: &str = "Vẽ sơ đồ phân tầng bằng định dạng ngắn dưới đây. Máy chủ tự dựng hình, không tự viết SVG hay HTML. Bắt đầu ngay bằng khối mã layers, mỗi dòng là số tầng | tên tiếng Việt (tối đa 20 ký tự) | chức năng hoặc ví dụ (tối đa 36 ký tự), đủ mọi tầng từ cao xuống thấp. Ví dụ một dòng: 4 | Giao vận | Truyền đầu cuối, TCP và UDP. Sau khối hãy giải thích ngắn bằng tiếng Việt.\n```layers\n...\n```";

fn label(text: &str, max: usize) -> String {
    let text = text.trim();
    let mut s = text.chars().take(max).collect::<String>();
    if text.chars().count() > max {
        s.push('…');
    }
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

pub(super) fn render(answer: &str, osi: bool) -> Option<String> {
    let (intro, rest) = answer.split_once("```layers")?;
    let (block, after) = rest.split_once("```")?;
    let rows: Vec<_> = block
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|line| {
            let mut fields = line.trim_matches('|').splitn(3, '|').map(str::trim);
            let n = fields
                .next()?
                .trim_start_matches("Tầng ")
                .trim_end_matches('.')
                .parse::<usize>()
                .ok()?;
            let name = fields.next()?;
            let info = fields.next()?;
            (!name.is_empty() && !info.is_empty()).then_some((n, name, info))
        })
        .collect::<Option<_>>()?;
    if !(2..=12).contains(&rows.len())
        || (osi && rows.len() != 7)
        || rows.iter().enumerate().any(|(i, r)| r.0 != rows.len() - i)
    {
        return None;
    }
    let title = if osi {
        "Mô hình OSI 7 tầng"
    } else {
        "Sơ đồ phân tầng"
    };
    let height = rows.len() * 52 + 82;
    let mut out = format!(
        "{intro}```svg\n<!-- title: {title} -->\n<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 630 {height}\">\n"
    );
    for (i, (n, name, info)) in rows.iter().enumerate() {
        let (bg, ink) = [
            ("#edf2ff", "#2345af"),
            ("#e0f2fe", "#075985"),
            ("#ccfbf1", "#115e59"),
            ("#fef3c7", "#92400e"),
            ("#ffedd5", "#9a3412"),
            ("#fce7f3", "#9d174d"),
            ("#ede9fe", "#5b21b6"),
        ][i % 7];
        let y = i * 52 + 10;
        let cy = y + 23;
        let ty = cy + 6;
        writeln!(out,r#"<rect x="8" y="{y}" width="614" height="46" rx="11" fill="{bg}"/><circle cx="34" cy="{cy}" r="16" fill="{ink}"/><text x="34" y="{ty}" text-anchor="middle" font-size="17" fill="white">{n}</text><text x="62" y="{ty}" font-family="sans-serif" font-weight="bold" font-size="16" fill="{ink}">{}</text><text x="275" y="{ty}" font-size="15" font-family="sans-serif" fill="{ink}">{}</text>"#,label(name,20),label(info,36)).ok()?;
    }
    Some(format!("{out}</svg>\n```\n{after}"))
}

#[test]
fn checks_layer_count_and_escapes_labels() {
    assert!(requested("Vẽ sơ đồ giải thích mô hình OSI 7 tầng"));
    assert!(!requested("OSI là gì?"));
    let sample = "```layers\n2|A|<script>&\n1|B|OK\n```\nVí dụ";
    assert!(render(sample, true).is_none());
    assert!(render(sample.replace("1|", "2|").as_str(), false).is_none());
    let out = render(sample, false).expect("valid two-layer diagram");
    assert!(out.contains("&lt;script&gt;&amp;") && out.contains("</svg>") && out.ends_with("Ví dụ"));
}
