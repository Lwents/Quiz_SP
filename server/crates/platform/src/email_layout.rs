//! The HTML frame of every email: tables and inline styles, because mail clients need them.

pub const BRAND: &str = "Lwent Pro";

pub fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#x27;")
}

pub struct Layout<'a> {
    pub preheader: &'a str,
    pub title: &'a str,
    pub intro: &'a str,
    /// Trusted HTML; every value inside it must already be escaped.
    pub content: &'a str,
    pub footer: &'a str,
}

impl Layout<'_> {
    pub fn render(&self) -> String {
        let mut out = String::new();
        let mut rest = include_str!("email_layout.html");
        while let Some((before, after)) = rest.split_once("{{") {
            out.push_str(before);
            let (name, tail) = after.split_once("}}").unwrap_or((after, ""));
            match name {
                "preheader" => out.push_str(&escape(self.preheader)),
                "title" => out.push_str(&escape(self.title)),
                "intro" => out.push_str(&escape(self.intro)),
                "footer" => out.push_str(&escape(self.footer)),
                "content" => out.push_str(self.content),
                _ => {}
            }
            rest = tail;
        }
        out + rest
    }
}

pub fn button(link: &str, label: &str) -> String {
    format!(
        r#"<a href="{}" style="display:inline-block;padding:14px 24px;border-radius:10px;background:#245bff;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">{}</a>"#,
        escape(link),
        escape(label)
    )
}

#[cfg(test)]
mod tests {
    use super::Layout;

    #[test]
    fn values_are_escaped_and_cannot_add_placeholders() {
        let html = Layout {
            preheader: "p",
            title: "<b>{{content}}</b>",
            intro: "i",
            content: "<p>c</p>",
            footer: "f",
        }
        .render();
        assert!(html.contains("&lt;b&gt;{{content}}&lt;/b&gt;"));
        assert_eq!(html.matches("<p>c</p>").count(), 1);
    }
}
