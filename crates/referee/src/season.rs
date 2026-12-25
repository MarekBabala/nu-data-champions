//! 153 duels, and the seeds that come out of them.
//!
//! - Version: 1.1.0 (2 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-25 03:54 CST by Marek Babala (says which of two schools has the better record)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//!
//! Purpose: lets everyone play everyone. A tied game in the knockout goes to the better record in this table.
//!
//! Inputs: the 153 point differences from `League::differences`.
//!
//! Outputs: a `Season`: wins, points and the seeds, best school first, and which of two schools did better.
//!
//! Run: `cargo test -p referee season`

use crate::{League, PAIRS, SCHOOLS};

/// How everyone did when everyone played everyone.
pub struct Season {
    /// Wins per school. A tied duel counts as half a win for each side.
    pub wins: [f32; SCHOOLS],
    /// Points won minus points lost, over all 17 duels.
    pub points: [f32; SCHOOLS],
    /// `seeds[0]` is the school with the best season, `seeds[17]` the one with the worst.
    pub seeds: [u8; SCHOOLS],
}

impl Season {
    /// Did school `a` do better than school `b`? More wins count first, then more points.
    #[inline]
    pub fn better(&self, a: u8, b: u8) -> bool {
        let record = |school: u8| (self.wins[school as usize], self.points[school as usize]);
        record(a) > record(b)
    }
}

impl League {
    /// Everyone plays everyone. Seeds go by wins, then by points, then by the fixed school order.
    #[inline]
    pub fn season(&self, differences: &[f32; PAIRS]) -> Season {
        let mut wins = [0.0_f32; SCHOOLS];
        let mut points = [0.0_f32; SCHOOLS];
        let mut number = 0;
        for a in 0..SCHOOLS {
            for b in a + 1..SCHOOLS {
                let lead = differences[number];
                let win = if lead > 0.0 {
                    1.0
                } else if lead < 0.0 {
                    0.0
                } else {
                    0.5
                };
                wins[a] += win;
                wins[b] += 1.0 - win;
                points[a] += lead;
                points[b] -= lead;
                number += 1;
            }
        }

        // Best season first. `total_cmp` puts two numbers in order, and asking it about `b` before `a`
        // puts the bigger one in front. If the wins are equal, the points decide. If those are equal
        // too, `sort_by` leaves both where they are, which is in school order.
        let mut seeds: [u8; SCHOOLS] = std::array::from_fn(|school| school as u8);
        seeds.sort_by(|a, b| {
            let (a, b) = (*a as usize, *b as usize);
            wins[b]
                .total_cmp(&wins[a])
                .then(points[b].total_cmp(&points[a]))
        });
        Season {
            wins,
            points,
            seeds,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Dice, league::practice_league};

    #[test]
    fn all_153_wins_are_handed_out_and_the_points_cancel() {
        let league = practice_league();
        let mut dice = Dice::new(3);
        for _ in 0..500 {
            let season = league.season(&league.differences(&league.random_mix(&mut dice)));
            assert_eq!(season.wins.iter().sum::<f32>(), PAIRS as f32);
            assert!(season.points.iter().sum::<f32>().abs() < 1e-3);
            let mut everyone = season.seeds;
            everyone.sort();
            assert!(
                everyone
                    .iter()
                    .enumerate()
                    .all(|(i, school)| i == *school as usize)
            );
        }
    }

    #[test]
    fn seeds_go_by_wins_then_by_points_then_by_school_order() {
        let league = practice_league();
        let mut dice = Dice::new(6);
        let mut equal_wins = 0;
        for _ in 0..500 {
            let season = league.season(&league.differences(&league.random_mix(&mut dice)));
            for pair in season.seeds.windows(2) {
                let (better, worse) = (pair[0] as usize, pair[1] as usize);
                let rank = |school: usize| (season.wins[school], season.points[school]);
                assert!(rank(better) >= rank(worse));
                if rank(better) == rank(worse) {
                    assert!(better < worse);
                }
                equal_wins += (season.wins[better] == season.wins[worse]) as u32;
            }
        }
        assert!(
            equal_wins > 100,
            "the test should meet plenty of equal wins"
        );
    }
}
