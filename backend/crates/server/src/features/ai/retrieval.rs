//! Rank accessible lesson passages using Vietnamese terms. No extra index service or replica.
use super::tutor::plain;
use crate::features::{accounts::user::User, courses::access::blocked};
use quiz_platform::{App, error::ApiResult};
use serde_json::{Value, json};
use std::collections::BTreeSet;
use uuid::Uuid;

const LIMIT: usize = 3;
const PASSAGE: usize = 760;

fn terms(question: &str) -> Vec<String> {
    let stop = " và với tôi mình bạn cho của các được là gì có hãy theo từ nào trong một này viết giải thích giúp thế như sao làm để tìm bài liệu tài về chỉ ví dụ code lỗi ";
    let mut seen = BTreeSet::new();
    question
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| {
            (2..=48).contains(&t.chars().count()) && !stop.contains(&format!(" {t} ")) && seen.insert(t.to_string())
        })
        .take(12)
        .map(str::to_owned)
        .collect()
}

fn best(text: &str, tokens: &[String]) -> (usize, String) {
    let chars: Vec<_> = plain(text, 60_000).chars().collect();
    (0..chars.len())
        .step_by(PASSAGE - 120)
        .map(|i| {
            let part = chars[i..(i + PASSAGE).min(chars.len())].iter().collect::<String>();
            let lower = part.to_lowercase();
            let score = tokens.iter().filter(|t| lower.contains(t.as_str())).count();
            (score, part)
        })
        .max_by_key(|(score, part)| (*score, part.len()))
        .unwrap_or_default()
}

pub(super) async fn search(app: &App, user: &User, question: &str, path: &str) -> ApiResult<Vec<Value>> {
    let tokens = terms(question);
    if tokens.is_empty() {
        return Ok(vec![]);
    }
    let course = path
        .strip_prefix("/courses/")
        .and_then(|p| p.split('/').next())
        .and_then(|id| Uuid::parse_str(id).ok());
    let mut db = app.db.acquire().await?;
    let denied: Vec<Uuid> = blocked(app, &mut db, user).await?.into_iter().collect();
    let rows:Vec<(Uuid,Uuid,String,String)>=sqlx::query_as(
        "WITH docs AS (SELECT l.id,t.subject_id,l.title,left(l.content,60000) AS body
        FROM lessons l JOIN topics t ON l.topic_id=t.id
        WHERE NOT (t.subject_id=ANY($1::uuid[])) AND length(l.content)>0),
        q AS (SELECT to_tsquery('simple',$2) AS query)
        SELECT id,subject_id,title,body FROM docs CROSS JOIN q
        WHERE to_tsvector('simple',title||' '||body) @@ query
        ORDER BY (subject_id=$3::uuid) DESC NULLS LAST, ts_rank(to_tsvector('simple',title||' '||body),query) DESC,id LIMIT 20")
        .bind(denied).bind(tokens.join(" | ")).bind(course).fetch_all(&mut *db).await?;
    drop(db);
    let mut ranked = Vec::new();
    for (id, sid, title, text) in rows {
        let (hits, excerpt) = best(&text, &tokens);
        let lower = title.to_lowercase();
        let score = hits * 2
            + tokens.iter().filter(|t| lower.contains(t.as_str())).count() * 3
            + usize::from(course == Some(sid));
        if score > 0 && !excerpt.is_empty() {
            ranked.push((
                score,
                json!({"title":title,"path":format!("/courses/{sid}/lessons/{id}"),"excerpt":excerpt}),
            ));
        }
    }
    ranked.sort_by_key(|x| std::cmp::Reverse(x.0));
    Ok(ranked.into_iter().take(LIMIT).map(|(_, v)| v).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn finds_passage_near_end() {
        let words = terms("Giải thích hồi quy HỒI cho mình");
        assert_eq!(words, ["hồi", "quy"]);
        let (hits, text) = best(&format!("{} Hồi quy tuyến tính", "abc ".repeat(3500)), &words);
        assert_eq!(hits, 2);
        assert!(text.contains("Hồi quy"));
    }
    #[test]
    fn only_terms_enter_query() {
        assert!(terms("|| ! & : * <-> mình").is_empty());
        assert_eq!(terms("TCP/IP"), ["tcp", "ip"]);
    }
}
