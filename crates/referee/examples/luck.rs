//! How often does the draw decide who wins the knockout? Worked out from the real numbers.
//!
//! - Version: 1.0.0 (0 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-25 03:46 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//! - Last edited: 2026-12-25 03:46 CST by Marek Babala (created)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//!
//! Purpose: docs/ENGINE.md says how often one school wins whatever the draw is. This is where that number
//! comes from, and anybody can work it out again.
//!
//! Inputs: data/ten-measures.csv, and dice that always start at the same place.
//!
//! Outputs: a few lines in the terminal.
//!
//! Run: `cargo run --release -p referee --example luck`

use referee::{BANDS, Dice, League, SCHOOLS};

/// So many random sets of wishes, and so many draws for each of them.
const MIXES: u32 = 3_000;
const DRAWS: u32 = 1_000;

fn main() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/ten-measures.csv");
    let table = std::fs::read_to_string(path).expect("data/ten-measures.csv should be there");

    // The table has 18 rows for the first measure, then 18 for the second one, and so on, always with the
    // schools in the same order.
    let mut values = vec![f64::NAN; SCHOOLS * BANDS];
    let mut one_way = [0; BANDS];
    for (i, row) in table.lines().skip(1).enumerate() {
        let (band, school) = (i / SCHOOLS, i % SCHOOLS);
        let cells: Vec<&str> = row.split(',').collect();
        let (better, value) = (cells[2], cells[5]);
        one_way[band] = u8::from(better != "either");
        // An empty cell stays "not a number": it wins nothing and loses nothing.
        if let Ok(number) = value.parse::<f64>() {
            // Where less is better, a number counts upside down.
            values[school * BANDS + band] = if better == "less" { -number } else { number };
        }
    }

    let league = League::new(&values, &one_way);
    let mut dice = Dice::new(2027);
    let (mut always, mut most) = (0, 0);
    for _ in 0..MIXES {
        let differences = league.differences(&league.random_mix(&mut dice));
        let season = league.season(&differences);
        let titles = league.draws(&differences, &season, 1..DRAWS + 1);
        let champions = titles.iter().filter(|won| **won > 0).count();
        always += u32::from(champions == 1);
        most = most.max(champions);
    }
    println!("{MIXES} random sets of wishes, each played with {DRAWS} draws:");
    println!(
        "  one school wins them all    {:.0} of 100 sets",
        100.0 * always as f32 / MIXES as f32
    );
    println!(
        "  the draw has a say          {:.0} of 100 sets",
        100.0 * (MIXES - always) as f32 / MIXES as f32
    );
    println!("  most champions for one set  {most}");
}
