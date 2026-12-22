//! The tables of this database as PostgreSQL describes them, so a new table or column is
//! part of every backup without touching this code.

use sqlx::PgConnection;
use std::collections::{HashMap, HashSet};

pub struct Column {
    pub name: String,
    /// The PostgreSQL type name, e.g. `uuid`, `timestamptz` or an enum's own name.
    pub kind: String,
    /// The labels when the type is an enum.
    pub labels: Option<Vec<String>>,
    pub required: bool,
    pub max_length: Option<usize>,
}

pub struct Table {
    pub name: String,
    pub columns: Vec<Column>,
    pub primary: Vec<String>,
    /// Primary key and unique constraints.
    pub uniques: Vec<Vec<String>>,
    /// Column and the table it refers to; every reference points to a one-column primary key.
    pub references: Vec<(String, String)>,
}

/// Leaves out our migration log and tables that older versions created and no longer use.
const APPLICATION_TABLES: &str = "SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = current_schema() AND c.relkind = 'r' AND c.relname NOT IN ('_sqlx_migrations', 'question_pins', 'announcement_images')";

/// Every table, parents before the tables that refer to them.
pub async fn tables(db: &mut PgConnection) -> anyhow::Result<Vec<Table>> {
    type ColumnRow = (String, String, String, Option<Vec<String>>, bool, i32);
    let columns: Vec<ColumnRow> = sqlx::query_as(&format!(
        "SELECT a.attrelid::regclass::text, a.attname::text, t.typname::text,
                CASE WHEN t.typtype = 'e' THEN ARRAY(SELECT e.enumlabel::text FROM pg_enum e WHERE e.enumtypid = t.oid) END,
                a.attnotnull, CASE WHEN t.typname = 'varchar' THEN a.atttypmod - 4 ELSE -1 END
         FROM pg_attribute a JOIN pg_type t ON t.oid = a.atttypid
         WHERE a.attrelid IN ({APPLICATION_TABLES}) AND a.attnum > 0 AND NOT a.attisdropped ORDER BY 1, a.attnum"
    ))
    .fetch_all(&mut *db)
    .await?;
    let uniques: Vec<(String, bool, Vec<String>)> = sqlx::query_as(&format!(
        "SELECT i.indrelid::regclass::text, i.indisprimary,
                ARRAY(SELECT a.attname::text FROM unnest(i.indkey::int2[]) WITH ORDINALITY k(num, position)
                      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.num ORDER BY k.position)
         FROM pg_index i WHERE i.indrelid IN ({APPLICATION_TABLES}) AND i.indisunique AND i.indexprs IS NULL AND i.indpred IS NULL"
    ))
    .fetch_all(&mut *db)
    .await?;
    let references: Vec<(String, String, String)> = sqlx::query_as(&format!(
        "SELECT k.conrelid::regclass::text, a.attname::text, k.confrelid::regclass::text
         FROM pg_constraint k JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
         WHERE k.contype = 'f' AND k.conrelid IN ({APPLICATION_TABLES}) ORDER BY 1, 2"
    ))
    .fetch_all(&mut *db)
    .await?;

    let mut tables: Vec<Table> = Vec::new();
    for (table, name, kind, labels, required, length) in columns {
        if tables.last().is_none_or(|t| t.name != table) {
            tables.push(Table {
                name: table,
                columns: vec![],
                primary: vec![],
                uniques: vec![],
                references: vec![],
            });
        }
        if let Some(table) = tables.last_mut() {
            table.columns.push(Column {
                name,
                kind,
                labels,
                required,
                max_length: usize::try_from(length).ok(),
            });
        }
    }
    let index: HashMap<String, usize> = tables.iter().enumerate().map(|(i, t)| (t.name.clone(), i)).collect();
    for (table, primary, columns) in uniques {
        let table = &mut tables[index[&table]];
        if primary {
            table.primary = columns.clone();
        }
        table.uniques.push(columns);
    }
    for (table, column, parent) in references {
        tables[index[&table]].references.push((column, parent));
    }
    parents_first(tables)
}

fn parents_first(mut waiting: Vec<Table>) -> anyhow::Result<Vec<Table>> {
    let mut sorted: Vec<Table> = Vec::with_capacity(waiting.len());
    let mut done: HashSet<String> = HashSet::new();
    while !waiting.is_empty() {
        let ready = |t: &Table| {
            t.references
                .iter()
                .all(|(_, parent)| *parent == t.name || done.contains(parent))
        };
        let (next, later): (Vec<Table>, Vec<Table>) = waiting.into_iter().partition(ready);
        anyhow::ensure!(!next.is_empty(), "tables refer to each other in a circle");
        done.extend(next.iter().map(|t| t.name.clone()));
        sorted.extend(next);
        waiting = later;
    }
    Ok(sorted)
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub fn column(name: &str, kind: &str, required: bool) -> Column {
        Column {
            name: name.into(),
            kind: kind.into(),
            labels: None,
            required,
            max_length: None,
        }
    }

    pub fn table(name: &str, columns: Vec<Column>, references: &[(&str, &str)]) -> Table {
        let references = references.iter().map(|(c, p)| (c.to_string(), p.to_string())).collect();
        Table {
            name: name.into(),
            columns,
            primary: vec!["id".into()],
            uniques: vec![vec!["id".into()]],
            references,
        }
    }

    #[test]
    fn parents_come_first() {
        let tables = vec![
            table("a", vec![], &[("b_id", "b")]),
            table("b", vec![], &[("b_id", "b"), ("c_id", "c")]),
            table("c", vec![], &[]),
        ];
        let sorted = parents_first(tables).expect("sortable");
        assert_eq!(
            sorted.iter().map(|t| t.name.as_str()).collect::<Vec<_>>(),
            ["c", "b", "a"]
        );
        assert!(
            parents_first(vec![
                table("a", vec![], &[("b_id", "b")]),
                table("b", vec![], &[("a_id", "a")])
            ])
            .is_err()
        );
    }
}
