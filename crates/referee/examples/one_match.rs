//! Plays one real match in the terminal: Northwestern against Illinois.
//!
//! - Version: 1.1.7 (8 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:20 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 08:52 CST by Marek Babala (reads the table of all 18 schools)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: shows the referee at work in the terminal, with real numbers and no browser.
//!
//! Inputs: two schools of data/ten-measures.csv, and the four mixes written in this file.
//!
//! Outputs: four score sheets on the screen.
//!
//! Run: `cargo run -p referee --example one_match`
//!
//! Things to try: change a number in one of the mixes below and run it again. What is the
//! smallest change that flips the winner? Then put two other schools into TEAMS.

use referee::{BANDS, League, Mix, SCHOOLS, stake};

/// The two schools of this match, by the names they have in data/ten-measures.csv.
const TEAMS: [&str; 2] = ["Northwestern", "Illinois"];

/// Four sets of wishes. The ten faders stand in the order of data/ten-measures.csv.
const MIXES: [(&str, Mix); 4] = [
    //                   get  camp city sun  afar on   pric borr clas fini
    //                   in   size size      camp      e    ow   ses  sh
    (
        "Money matters",
        [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 11.0, 8.0, 0.0, 0.0],
    ),
    (
        "Know my teachers",
        [0.0, -6.0, 0.0, 0.0, 0.0, 5.0, 2.0, 0.0, 11.0, 6.0],
    ),
    (
        "Big and sunny",
        [4.0, 9.0, 0.0, 7.0, 0.0, 0.0, 3.0, 0.0, 0.0, 4.0],
    ),
    ("I don't care", [0.0; BANDS]),
];

struct Measure {
    label: String,
    unit: String,
    values: [f64; 2],
    /// -1 when less is better, so that pushing the fader up always means "this matters to me".
    direction: f64,
    one_way: u8,
}

/// Turns the text of the table into measures. Each number is found by the names of its measure and
/// its school, so the rows may stand in any order.
fn read_measures(table: &str) -> Vec<Measure> {
    // The first six fields have no commas inside, so splitting on commas is enough.
    let rows: Vec<Vec<&str>> = table
        .lines()
        .skip(1)
        .map(|line| line.split(',').collect())
        .collect();
    let number = |band: &str, school: &str| -> f64 {
        rows.iter()
            .find(|row| row[0] == band && row[4] == school)
            .unwrap_or_else(|| panic!("there should be a row for {band} of {school}"))[5]
            .parse()
            .expect("the value should be a number")
    };
    rows.iter()
        .filter(|row| row[4] == TEAMS[0])
        .map(|row| Measure {
            label: row[1].to_string(),
            unit: row[3].to_string(),
            values: TEAMS.map(|school| number(row[0], school)),
            direction: if row[2] == "less" { -1.0 } else { 1.0 },
            one_way: (row[2] != "either") as u8,
        })
        .collect()
}

fn main() {
    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/ten-measures.csv");
    let table =
        std::fs::read_to_string(file).expect("data/ten-measures.csv should be in the repository");
    let measures = read_measures(&table);

    // The referee always works with 18 schools. The other 16 stay empty in this match.
    let mut values = vec![f64::NAN; SCHOOLS * BANDS];
    for (band, measure) in measures.iter().enumerate() {
        for school in 0..2 {
            values[school * BANDS + band] = measure.values[school] * measure.direction;
        }
    }
    let one_way: Vec<u8> = measures.iter().map(|measure| measure.one_way).collect();
    let league = League::new(&values, &one_way);

    for (name, mix) in MIXES {
        let duel = league.duel(0, 1, &mix);
        println!("\n{name}");
        for round in duel.rounds.iter().filter(|round| mix[round.band] != 0.0) {
            let measure = &measures[round.band];
            let winner = TEAMS[if round.points > 0.0 { 0 } else { 1 }];
            let (label, [first, second]) = (&measure.label, measure.values);
            let points = round.points.abs();
            println!(
                "  {label:<20} {first:>11} {second:>11}  {winner} +{points}   ({})",
                measure.unit
            );
        }
        let result = match duel.lead() {
            lead if lead > 0.0 => format!("{} wins", TEAMS[0]),
            lead if lead < 0.0 => format!("{} wins", TEAMS[1]),
            _ if stake(&mix) == 0.0 => "Nobody wins, because nothing matters yet".to_string(),
            _ => "A draw".to_string(),
        };
        // The winner's points come first, as people say it: "wins, 11 to 8".
        let (more, less) = (
            duel.points_a.max(duel.points_b),
            duel.points_a.min(duel.points_b),
        );
        println!("  {result}, {more} to {less}.");
        if let Some(tip) = league.tipping_point(0, 1, &mix) {
            let (from, label) = (mix[tip.band], &measures[tip.band].label);
            println!(
                "  The smallest change: move \"{label}\" from {from} to {}, and the other school wins.",
                tip.fader
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_rows_may_stand_in_any_order() {
        let price = [
            "price,Price,less,$,Northwestern,9",
            "price,Price,less,$,Illinois,5",
        ];
        let sun = [
            "sun,Sun,either,hours,Northwestern,1",
            "sun,Sun,either,hours,Illinois,2",
        ];
        let by_measure = [price[0], price[1], sun[0], sun[1]];
        let by_school = [price[0], sun[0], price[1], sun[1]];
        for rows in [by_measure, by_school] {
            let table = format!("the names of the columns\n{}", rows.join("\n"));
            let values: Vec<_> = read_measures(&table).iter().map(|m| m.values).collect();
            assert_eq!(values, [[9.0, 5.0], [1.0, 2.0]]);
        }
    }
}
