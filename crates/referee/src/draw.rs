//! The draw: who stands where on the sheet, by lot.
//!
//! - Version: 1.0.0 (0 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-25 03:14 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//! - Last edited: 2026-12-25 03:14 CST by Marek Babala (created)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//!
//! Purpose: shuffles the 18 schools, and answers a question that follows from it: is the champion the best
//! school for these wishes, or was it lucky?
//!
//! Inputs: the number of a draw; for the question the 153 point differences, their season, and which draws
//! to try.
//!
//! Outputs: the `Lines` of the sheet, and how many titles each school won.
//!
//! Run: `cargo test -p referee`
//!
//! Every draw has a number, and the same number always gives the same draw, on every computer. So whatever the
//! page says about "draw 4217" can be worked out again.

use std::ops::Range;

use crate::{Dice, GAMES, League, Lines, PAIRS, SCHOOLS, Season};

/// The draw with this number.
pub fn draw(number: u32) -> Lines {
    let mut lines = std::array::from_fn(|school| school as u8);
    Dice::new(number as u64).shuffle(&mut lines);
    lines
}

impl Dice {
    /// Brings a list into a new order. Every order is equally likely.
    ///
    /// The last place gets one of all, picked at random. The place before it gets one of those that are
    /// left, and so on. That is how you would draw names out of a hat.
    #[inline]
    pub fn shuffle(&mut self, list: &mut [u8]) {
        for last in (1..list.len()).rev() {
            list.swap(last, self.below(last as u32 + 1) as usize);
        }
    }
}

impl League {
    /// "And with another draw?" Plays the knockout with each of these draws and always the same wishes, and
    /// counts the titles of each school.
    pub fn draws(
        &self,
        differences: &[f32; PAIRS],
        season: &Season,
        numbers: Range<u32>,
    ) -> [u32; SCHOOLS] {
        let mut titles = [0; SCHOOLS];
        for number in numbers {
            let last = self.bracket(differences, season, &draw(number))[GAMES - 1];
            titles[last.winner as usize] += 1;
        }
        titles
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{BANDS, league::practice_league};

    #[test]
    fn a_draw_has_everybody_once_and_can_be_repeated() {
        for number in 0..1000 {
            let lines = draw(number);
            assert_eq!(lines, draw(number));
            let mut everyone = lines;
            everyone.sort();
            assert!(
                everyone
                    .iter()
                    .enumerate()
                    .all(|(i, school)| *school as usize == i)
            );
        }
        // Worked out by a second program, in Python. Another way to shuffle would give other sheets the numbers
        // that people have seen already.
        assert_eq!(
            draw(1),
            [1, 16, 0, 12, 15, 3, 7, 14, 2, 6, 5, 11, 9, 4, 17, 13, 10, 8]
        );
    }

    #[test]
    fn every_school_comes_to_every_line_equally_often() {
        let mut seen = [[0u32; SCHOOLS]; SCHOOLS];
        for number in 0..18_000 {
            for (line, school) in draw(number).into_iter().enumerate() {
                seen[line][school as usize] += 1;
            }
        }
        // About 1,000 each. Chance alone keeps almost every count within 130 of that.
        for count in seen.as_flattened() {
            assert!((840..1160).contains(count), "{count} is not about 1000");
        }
    }

    #[test]
    fn a_school_that_beats_everybody_wins_every_draw() {
        let league = practice_league();
        let mut mix = [0.0; BANDS];
        mix[0] = 11.0; // Only the first measure counts, and school 17 has the most of it.
        let differences = league.differences(&mix);
        let season = league.season(&differences);
        let titles = league.draws(&differences, &season, 0..2000);
        assert_eq!(titles[17], 2000);
    }

    #[test]
    fn a_circle_of_three_leaves_the_title_to_the_draw() {
        // 0 beats 1, 1 beats 2 and 2 beats 0, each by two measures to one. All others are far behind.
        let mut values = vec![0.0; SCHOOLS * BANDS];
        for (school, three) in [[3.0, 2.0, 1.0], [2.0, 1.0, 3.0], [1.0, 3.0, 2.0]]
            .iter()
            .enumerate()
        {
            values[school * BANDS..school * BANDS + 3].copy_from_slice(three);
        }
        let league = League::new(&values, &[0; BANDS]);
        let mut mix = [0.0; BANDS];
        mix[..3].fill(5.0);
        let differences = league.differences(&mix);
        let season = league.season(&differences);
        let titles = league.draws(&differences, &season, 0..30_000);
        assert_eq!(titles.iter().sum::<u32>(), 30_000);
        assert_eq!(titles[3..], [0; SCHOOLS - 3]);
        for won in &titles[..3] {
            assert!((9_500..10_500).contains(won), "{won} is not about a third");
        }
    }
}
