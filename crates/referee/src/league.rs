//! Who has more of what.
//!
//! - Version: 1.0.2 (2 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (refuses a match of a school against itself)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: turns raw numbers into "who has more" once, so that every later question is quick.
//!
//! Inputs: 18 x 10 numbers (`NaN` where one is missing) and, for each measure, whether only one direction
//! makes sense.
//!
//! Outputs: a `League`, which answers "how far does A lead B under this mix?" for all 153 pairs.
//!
//! Run: `cargo test -p referee league`
//!
//! Before anything is played, we compare every pair of schools on every measure and write down
//! only the answer: +1 if the first school has more, -1 if it has less, 0 if they are equal or
//! if one of them did not report the number. After that, a duel is just ten multiplications,
//! which is why the browser can play millions of them.

use crate::{BANDS, Mix, PAIRS, SCHOOLS, TOP};

/// 18 schools, compared with each other once and for all.
pub struct League {
    /// `more[band][pair]`: +1, -1 or 0, seen from the first school of the pair.
    pub(crate) more: [[f32; PAIRS]; BANDS],
    /// Measures where only one direction makes sense, such as "cheaper is better".
    one_way: [bool; BANDS],
    /// Looks up a pair's position in the lists above.
    pair: [[usize; SCHOOLS]; SCHOOLS],
}

impl League {
    /// `values` holds 18 schools x 10 measures, school by school. A missing number is `NaN`
    /// ("not a number"): it wins nothing and loses nothing.
    pub fn new(values: &[f64], one_way: &[u8]) -> League {
        assert_eq!(
            values.len(),
            SCHOOLS * BANDS,
            "expected 18 schools x 10 measures"
        );
        assert_eq!(one_way.len(), BANDS, "expected one flag per measure");
        let value = |school: usize, band: usize| values[school * BANDS + band];

        let mut league = League {
            more: [[0.0; PAIRS]; BANDS],
            one_way: std::array::from_fn(|band| one_way[band] != 0),
            pair: [[0; SCHOOLS]; SCHOOLS],
        };
        let mut number = 0;
        for a in 0..SCHOOLS {
            for b in a + 1..SCHOOLS {
                league.pair[a][b] = number;
                league.pair[b][a] = number;
                for (band, pairs) in league.more.iter_mut().enumerate() {
                    let (x, y) = (value(a, band), value(b, band));
                    // With a NaN on either side both comparisons are false, which leaves 0.
                    pairs[number] = if x > y {
                        1.0
                    } else if x < y {
                        -1.0
                    } else {
                        0.0
                    };
                }
                number += 1;
            }
        }
        league
    }

    /// The point difference of all 153 duels under one mix. Positive: the first school leads.
    #[inline]
    pub fn differences(&self, mix: &Mix) -> [f32; PAIRS] {
        let mut total = [0.0; PAIRS];
        for (fader, more) in mix.iter().zip(&self.more) {
            for (sum, sign) in total.iter_mut().zip(more) {
                *sum += fader * sign;
            }
        }
        total
    }

    /// How far school `a` leads school `b`, read from a list made by `differences`.
    #[inline]
    pub(crate) fn lead(&self, differences: &[f32; PAIRS], a: usize, b: usize) -> f32 {
        let lead = differences[self.pair[a][b]];
        if a < b { lead } else { -lead }
    }

    /// +1, -1 or 0: does school `a` have more of this measure than school `b`?
    pub(crate) fn has_more(&self, band: usize, a: usize, b: usize) -> f32 {
        assert_ne!(a, b, "a school cannot play against itself");
        let sign = self.more[band][self.pair[a][b]];
        if a < b { sign } else { -sign }
    }

    /// The lowest position this fader can take.
    #[inline]
    pub(crate) fn lowest(&self, band: usize) -> i32 {
        if self.one_way[band] { 0 } else { -TOP }
    }
}

/// A made-up league for tests: school number = its value in the first measure, the rest is random.
#[cfg(test)]
pub(crate) fn practice_league() -> League {
    let mut dice = crate::Dice::new(7);
    let mut values = vec![0.0; SCHOOLS * BANDS];
    for (i, v) in values.iter_mut().enumerate() {
        *v = if i % BANDS == 0 {
            (i / BANDS) as f64
        } else {
            dice.below(1000) as f64
        };
    }
    League::new(&values, &[0, 0, 0, 0, 0, 1, 1, 1, 1, 1])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_number_wins_nothing_and_loses_nothing() {
        let mut values = vec![1.0; SCHOOLS * BANDS];
        values[0] = f64::NAN; // school 0, measure 0
        values[BANDS] = 99.0; // school 1, measure 0
        let league = League::new(&values, &[0; BANDS]);
        assert_eq!(league.has_more(0, 0, 1), 0.0);
        assert_eq!(league.has_more(0, 1, 2), 1.0);
        assert_eq!(league.has_more(0, 2, 1), -1.0);
    }

    #[test]
    #[should_panic(expected = "cannot play against itself")]
    fn a_school_cannot_play_against_itself() {
        practice_league().has_more(0, 4, 4);
    }
}
