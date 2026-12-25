//! 17 knockout games: 18 schools, then 16, 8, 4, 2 and a champion.
//!
//! - Version: 2.0.0 (2 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-25 03:54 CST by Marek Babala (any order of the 18 lines, and a rule for a tied game)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//!
//! Purpose: plays the knockout rounds, so that one champion is left.
//!
//! Inputs: the 153 point differences, their season, and who stands on which of the 18 `Lines` of the sheet.
//!
//! Outputs: 17 `Game`s in playing order, and the champion with the margin of the final.
//!
//! Run: `cargo test -p referee bracket`

use crate::{League, NOBODY, PAIRS, SCHOOLS, Season};

/// Two games for the last places, then eight, four, two and one.
pub const GAMES: usize = 17;

/// Who stands on which line of the sheet, from top to bottom. Everything else follows from this: the
/// winners of neighbouring lines meet, until one school is left.
pub type Lines = [u8; SCHOOLS];

/// The sheet when nothing is left to chance: which seed stands on which line. Seed 1 is written as 0
/// because Rust counts from zero. The order keeps the two best seeds apart until the final.
const BY_SEED: [usize; SCHOOLS] = [15, 16, 0, 7, 8, 4, 11, 3, 12, 5, 10, 2, 13, 6, 9, 1, 14, 17];

/// What decided a game.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub enum Reason {
    /// One school took more points.
    #[default]
    Points,
    /// The points were equal, and one school has the better season.
    Record,
    /// Even the seasons are the same. The upper line went through, so it was the luck of the draw.
    Lot,
}

/// One knockout game.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Game {
    /// The school that comes from higher up on the sheet.
    pub upper: u8,
    /// The school that comes from further down.
    pub lower: u8,
    /// The school that goes on to the next round.
    pub winner: u8,
    /// How far `upper` leads. Negative means that `lower` won. Zero means that the game was tied.
    pub lead: f32,
    /// Why the winner goes on.
    pub reason: Reason,
}

impl Season {
    /// The lines of a sheet that rewards a good season.
    pub fn lines(&self) -> Lines {
        BY_SEED.map(|seed| self.seeds[seed])
    }
}

impl League {
    /// Plays the knockout. The games come back in order: the first two, then 8, 4, 2 and the final.
    ///
    /// Eighteen schools are two too many for a sheet of sixteen. So the first game, at the top, and the
    /// second one, at the bottom, are for the last two places.
    #[inline]
    pub fn bracket(
        &self,
        differences: &[f32; PAIRS],
        season: &Season,
        lines: &Lines,
    ) -> [Game; GAMES] {
        let play = |upper: u8, lower: u8| {
            let lead = self.lead(differences, upper as usize, lower as usize);
            let (upper_wins, reason) = if lead != 0.0 {
                (lead > 0.0, Reason::Points)
            } else if season.better(upper, lower) || season.better(lower, upper) {
                (season.better(upper, lower), Reason::Record)
            } else {
                (true, Reason::Lot)
            };
            Game {
                upper,
                lower,
                winner: if upper_wins { upper } else { lower },
                lead,
                reason,
            }
        };

        let mut games = [Game::default(); GAMES];
        games[0] = play(lines[0], lines[1]);
        games[1] = play(lines[16], lines[17]);

        // The sixteen that are left, from top to bottom.
        let mut left = [0u8; 16];
        left[0] = games[0].winner;
        left[1..15].copy_from_slice(&lines[2..16]);
        left[15] = games[1].winner;

        // Neighbours meet. Whoever wins moves up in the list, and after each round only half of it counts.
        let (mut number, mut size) = (2, left.len());
        while size > 1 {
            size /= 2;
            for i in 0..size {
                games[number] = play(left[2 * i], left[2 * i + 1]);
                left[i] = games[number].winner;
                number += 1;
            }
        }
        games
    }

    /// The champion, and the winning margin in the final as a share of the points at stake. A margin of
    /// zero means that the final was tied and the better season decided. Here the season sets the lines,
    /// so chance has no part in it.
    #[inline]
    pub fn champion(&self, differences: &[f32; PAIRS], stake: f32) -> (u8, f32) {
        if stake <= 0.0 {
            return (NOBODY, 0.0);
        }
        let season = self.season(differences);
        let games = self.bracket(differences, &season, &season.lines());
        let last = games[GAMES - 1];
        (last.winner, last.lead.abs() / stake)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{BANDS, Dice, Mix, draw, league::practice_league, stake};

    fn only(band: usize, fader: f32) -> Mix {
        let mut mix = [0.0; BANDS];
        mix[band] = fader;
        mix
    }

    #[test]
    fn one_fader_up_crowns_the_most_and_down_the_least() {
        let league = practice_league();
        assert_eq!(
            league.champion(&league.differences(&only(0, 11.0)), 11.0),
            (17, 1.0)
        );
        assert_eq!(
            league.champion(&league.differences(&only(0, -11.0)), 11.0),
            (0, 1.0)
        );
    }

    #[test]
    fn if_nothing_matters_nobody_wins() {
        let league = practice_league();
        assert_eq!(
            league.champion(&league.differences(&[0.0; BANDS]), 0.0).0,
            NOBODY
        );
    }

    #[test]
    fn every_winner_really_advances() {
        let league = practice_league();
        let mut dice = Dice::new(11);
        for number in 0..500 {
            let differences = league.differences(&league.random_mix(&mut dice));
            let season = league.season(&differences);
            let lines = draw(number);
            let games = league.bracket(&differences, &season, &lines);
            for game in &games {
                assert_ne!(game.upper, game.lower);
                let ahead = if game.lead > 0.0 {
                    game.upper
                } else {
                    game.lower
                };
                assert!(game.lead == 0.0 || game.winner == ahead);
            }
            // The first two games are for the last two places on the sheet of sixteen.
            assert_eq!([games[0].upper, games[0].lower], lines[..2]);
            assert_eq!([games[1].upper, games[1].lower], lines[16..]);
            let mut sixteen = lines[1..17].to_vec();
            sixteen[0] = games[0].winner;
            sixteen[15] = games[1].winner;
            let sides = |games: &[Game]| -> Vec<u8> {
                games
                    .iter()
                    .flat_map(|game| [game.upper, game.lower])
                    .collect()
            };
            assert_eq!(sides(&games[2..10]), sixteen);
            for (from, to, size) in [(2, 10, 8), (10, 14, 4), (14, 16, 2)] {
                let winners: Vec<u8> = games[from..from + size]
                    .iter()
                    .map(|game| game.winner)
                    .collect();
                assert_eq!(sides(&games[to..to + size / 2]), winners);
            }
        }
    }

    #[test]
    fn the_season_keeps_the_two_best_apart_until_the_final() {
        let league = practice_league();
        let season = league.season(&league.differences(&[1.0; BANDS]));
        let lines = season.lines();
        let mut everyone = lines;
        everyone.sort();
        assert!(
            everyone
                .iter()
                .enumerate()
                .all(|(i, school)| *school as usize == i)
        );
        // By seed, the first against the last of sixteen, the second against the last but one, and so on: the two
        // numbers of each game add up to 17. The last two places come out of the first two games.
        let seed = |line: usize| {
            season
                .seeds
                .iter()
                .position(|school| *school == lines[line])
                .unwrap()
                + 1
        };
        assert_eq!([seed(0) + seed(1), seed(16) + seed(17)], [33, 33]);
        assert_eq!([seed(2), seed(15)], [1, 2]);
        for line in (3..15).step_by(2) {
            assert_eq!(seed(line) + seed(line + 1), 17);
        }
        // In the quarter-finals the eight best can meet so that their numbers add up to nine.
        let best = |line: usize| seed(line).min(seed(line + 1));
        assert_eq!(
            [
                1 + best(3),
                best(5) + best(7),
                best(9) + best(11),
                best(13) + 2
            ],
            [9, 9, 9, 9]
        );
        // The upper half of the sheet is the first nine lines.
        assert!(lines[..9].contains(&season.seeds[0]) && lines[9..].contains(&season.seeds[1]));
    }

    #[test]
    fn a_tied_game_goes_to_the_better_season_and_then_to_the_upper_line() {
        // School 0 has the best season, all others are the same in every way.
        let mut values = vec![0.0; SCHOOLS * BANDS];
        values[0] = 1.0; // school 0, measure 0
        values[BANDS + 1] = -1.0; // school 1, measure 1: behind everybody
        let league = League::new(&values, &[0; BANDS]);
        let mut mix = only(0, 1.0);
        mix[1] = 2.0;
        let differences = league.differences(&mix);
        let season = league.season(&differences);
        assert!(season.better(0, 2) && season.better(2, 1));
        assert!(!season.better(2, 3) && !season.better(3, 2));
        let mut lines: Lines = std::array::from_fn(|line| line as u8);
        lines.swap(0, 3); // 3 meets 1, and later 2 meets 3: level, and the same season
        let games = league.bracket(&differences, &season, &lines);
        assert_eq!(
            (games[0].winner, games[2].lead, games[2].winner),
            (3, 0.0, 3)
        );
        assert_eq!(
            (games[0].reason, games[2].reason),
            (Reason::Points, Reason::Lot)
        );
        lines.swap(0, 2);
        assert_eq!(league.bracket(&differences, &season, &lines)[2].winner, 2);

        // Level against each other, but one of them won more often against the rest.
        let mut season = season;
        season.wins[3] += 1.0;
        let game = league.bracket(&differences, &season, &lines)[2];
        assert_eq!((game.lead, game.upper, game.winner), (0.0, 2, 3));
        assert_eq!(game.reason, Reason::Record);
    }

    #[test]
    fn a_school_that_beats_everyone_always_takes_the_title() {
        let league = practice_league();
        let mut dice = Dice::new(5);
        let mut seen = 0;
        for _ in 0..5000 {
            let mix = league.random_mix(&mut dice);
            let differences = league.differences(&mix);
            let season = league.season(&differences);
            if season.wins[season.seeds[0] as usize] == 17.0 {
                assert_eq!(
                    league.champion(&differences, stake(&mix)).0,
                    season.seeds[0]
                );
                seen += 1;
            }
        }
        assert!(
            seen > 100,
            "the test should meet plenty of unbeaten schools"
        );
    }
}
