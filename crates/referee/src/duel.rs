//! One match, told measure by measure.
//!
//! - Version: 1.1.1 (2 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (clearer names, and no test pairs a school with itself)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: explains one match, so the page can show why a school wins and not only that it wins.
//!
//! Inputs: a `League`, two school numbers and a `Mix` of ten fader positions.
//!
//! Outputs: a `Duel`: the points each measure gave and to whom, and the total of each side.
//!
//! Run: `cargo test -p referee duel`, or `cargo run -p referee --example one_match` for a real match
//!
//! The page turns this into the show: ten rounds, each with a winner and a number of points.
//! The show can be as silly as it likes, because the result is already fixed here.

use crate::{BANDS, League, Mix, TOP};

/// One measure of a duel.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Round {
    /// Which of the ten measures this is.
    pub band: usize,
    /// Points for the first school when positive, for the second school when negative.
    /// Zero when the fader is in the middle, the values are equal, or a number is missing.
    pub points: f32,
}

/// The whole match: what each measure gave, and the final score.
#[derive(Clone, Debug, PartialEq)]
pub struct Duel {
    /// One round for each measure, in the order of the faders.
    pub rounds: [Round; BANDS],
    /// All the points of the first school.
    pub points_a: f32,
    /// All the points of the second school.
    pub points_b: f32,
}

impl Duel {
    /// How far the first school is ahead. Negative when the second one is.
    pub fn lead(&self) -> f32 {
        self.points_a - self.points_b
    }
}

/// "Move this fader to here, and the other school wins."
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TippingPoint {
    /// Which fader to move.
    pub band: usize,
    /// Where to move it.
    pub fader: f32,
}

impl League {
    /// School `a` against school `b` under this mix.
    pub fn duel(&self, a: usize, b: usize, mix: &Mix) -> Duel {
        let rounds = std::array::from_fn(|band| Round {
            band,
            points: mix[band] * self.has_more(band, a, b),
        });
        // Adding up from 0.0 keeps an empty score at 0 (Rust's own sum of nothing is -0).
        let total = |side: f32| {
            rounds
                .iter()
                .map(|round| (round.points * side).max(0.0))
                .fold(0.0, |sum, points| sum + points)
        };
        Duel {
            rounds,
            points_a: total(1.0),
            points_b: total(-1.0),
        }
    }

    /// The shortest move of a single fader that changes the winner. It shows how firm a result
    /// is, and what it hangs on. `None` if no single fader can do it, or if nobody leads now.
    pub fn tipping_point(&self, a: usize, b: usize, mix: &Mix) -> Option<TippingPoint> {
        let now = self.duel(a, b, mix).lead();
        let mut best: Option<(TippingPoint, f32)> = None;
        for band in 0..BANDS {
            for fader in self.lowest(band)..=TOP {
                let point = TippingPoint {
                    band,
                    fader: fader as f32,
                };
                let mut moved = *mix;
                moved[band] = point.fader;
                // Opposite signs multiply to a negative number: the lead has changed sides.
                if self.duel(a, b, &moved).lead() * now >= 0.0 {
                    continue;
                }
                // Between equally short moves, prefer a fader the visitor has already touched.
                let effort =
                    (point.fader - mix[band]).abs() + if mix[band] == 0.0 { 0.5 } else { 0.0 };
                if best.is_none_or(|(_, least)| effort < least) {
                    best = Some((point, effort));
                }
            }
        }
        best.map(|(point, _)| point)
    }
}

#[cfg(test)]
mod tests {
    use crate::{BANDS, Dice, SCHOOLS, TOP, league::practice_league, stake};

    #[test]
    fn the_story_agrees_with_the_season() {
        // The season adds everything up at once, the duel goes round by round. Same answer, or
        // the show would not match the bracket.
        let league = practice_league();
        let mut dice = Dice::new(21);
        for _ in 0..200 {
            let mix = league.random_mix(&mut dice);
            let differences = league.differences(&mix);
            for a in 0..SCHOOLS {
                for b in (0..SCHOOLS).filter(|b| *b != a) {
                    let duel = league.duel(a, b, &mix);
                    assert_eq!(duel.lead(), league.lead(&differences, a, b));
                    assert!(duel.points_a + duel.points_b <= stake(&mix));
                }
            }
        }
    }

    #[test]
    fn swapping_the_schools_swaps_the_score() {
        let league = practice_league();
        let mix = league.random_mix(&mut Dice::new(4));
        let (one, two) = (league.duel(3, 11, &mix), league.duel(11, 3, &mix));
        assert_eq!((one.points_a, one.points_b), (two.points_b, two.points_a));
    }

    #[test]
    fn the_tipping_point_changes_the_winner_and_nothing_shorter_does() {
        let league = practice_league();
        let mut dice = Dice::new(31);
        let (mut found, mut firm) = (0, 0);
        for _ in 0..400 {
            // Any school, and then one of the other seventeen: up to 17 steps further round the table.
            let a = dice.below(SCHOOLS as u32) as usize;
            let b = (a + 1 + dice.below(SCHOOLS as u32 - 1) as usize) % SCHOOLS;
            let mix = league.random_mix(&mut dice);
            let now = league.duel(a, b, &mix).lead();
            let tip = league.tipping_point(a, b, &mix);
            // Try every move of every fader, and measure the ones that really flip the match.
            let mut shortest = f32::INFINITY;
            for band in 0..BANDS {
                for fader in league.lowest(band)..=TOP {
                    let mut moved = mix;
                    moved[band] = fader as f32;
                    if league.duel(a, b, &moved).lead() * now < 0.0 {
                        shortest = shortest.min((fader as f32 - mix[band]).abs());
                    }
                }
            }
            match tip {
                Some(tip) => {
                    assert_eq!((tip.fader - mix[tip.band]).abs(), shortest);
                    found += 1;
                }
                None => {
                    assert_eq!(shortest, f32::INFINITY);
                    firm += 1;
                }
            }
        }
        assert!(
            found > 50 && firm > 50,
            "the test should meet both kinds ({found} and {firm})"
        );
    }
}
