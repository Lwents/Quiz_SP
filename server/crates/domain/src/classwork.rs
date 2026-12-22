//! How the attempts of one student count for one class assignment.

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::python::round;
use crate::types::AttemptStatus;

#[derive(Debug, Clone)]
pub struct Work {
    pub id: Uuid,
    pub status: AttemptStatus,
    pub started_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub score: f64,
    pub max_score: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Progress {
    NotStarted,
    InProgress,
    Done {
        attempts: usize,
        percentage: f64,
        best: Uuid,
        first_submitted_at: DateTime<Utc>,
        late: bool,
    },
}

pub fn percentage(score: f64, max_score: f64) -> f64 {
    if max_score > 0.0 {
        round(score / max_score * 100.0, 1)
    } else {
        0.0
    }
}

/// Best score among the attempts started after the quiz was assigned.
/// Handing in on time once is enough: a later retry does not make the work late.
pub fn summarize(assigned_at: DateTime<Utc>, due_at: Option<DateTime<Utc>>, attempts: &[Work]) -> Progress {
    let counted = || attempts.iter().filter(|a| a.started_at >= assigned_at);
    let done: Vec<(&Work, DateTime<Utc>)> = counted()
        .filter(|a| a.status == AttemptStatus::Graded)
        .filter_map(|a| Some((a, a.submitted_at?)))
        .collect();
    let Some(first) = done.iter().map(|(_, at)| *at).min() else {
        return if counted().next().is_some() {
            Progress::InProgress
        } else {
            Progress::NotStarted
        };
    };
    let mut best = done[0].0;
    for (work, _) in &done {
        if percentage(work.score, work.max_score) > percentage(best.score, best.max_score) {
            best = work;
        }
    }
    Progress::Done {
        attempts: done.len(),
        percentage: percentage(best.score, best.max_score),
        best: best.id,
        first_submitted_at: first,
        late: due_at.is_some_and(|due| first > due),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(hour: u32) -> DateTime<Utc> {
        format!("2026-12-01T{hour:02}:00:00Z").parse().expect("date")
    }

    fn work(id: u128, start: u32, end: Option<u32>, score: f64) -> Work {
        Work {
            id: Uuid::from_u128(id),
            status: if end.is_some() {
                AttemptStatus::Graded
            } else {
                AttemptStatus::InProgress
            },
            started_at: at(start),
            submitted_at: end.map(at),
            score,
            max_score: 10.0,
        }
    }

    #[test]
    fn counts_the_best_work_after_the_assignment() {
        assert_eq!(
            summarize(at(5), None, &[work(1, 1, Some(2), 9.0)]),
            Progress::NotStarted
        );
        assert_eq!(summarize(at(5), None, &[work(1, 6, None, 0.0)]), Progress::InProgress);
        let attempts = [work(1, 6, Some(7), 4.0), work(2, 9, Some(10), 8.0)];
        assert_eq!(
            summarize(at(5), Some(at(8)), &attempts),
            Progress::Done {
                attempts: 2,
                percentage: 80.0,
                best: Uuid::from_u128(2),
                first_submitted_at: at(7),
                late: false
            }
        );
        assert!(matches!(
            summarize(at(5), Some(at(6)), &attempts),
            Progress::Done { late: true, .. }
        ));
    }
}
