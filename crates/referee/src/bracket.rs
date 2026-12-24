//! 17 knockout games: 18 schools, then 16, 8, 4, 2 and a champion.
//!
//! - Version: 1.0.1 (1 edit)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:19 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 04:56 CST by Marek Babala (explains every part, and what a level game means)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: plays the knockout rounds, so that one champion is left.
//!
//! Inputs: the 153 point differences and the seeds of the season.
//!
//! Outputs: 17 `Game`s in playing order, and the champion with the margin of the final.
//!
//! Run: `cargo test -p referee bracket`

use crate::{League, NOBODY, PAIRS, SCHOOLS, Season};

/// Two play-in games, then eight, four, two and one.
pub const GAMES: usize = 17;

/// Who meets whom in the round of 16, by seed. Seed 1 is written as 0 because Rust counts from
/// zero. The order keeps the two best seeds apart until the final.
const FIRST_ROUND: [(usize, usize); 8] = [
    (0, 15),
    (7, 8),
    (4, 11),
    (3, 12),
    (5, 10),
    (2, 13),
    (6, 9),
    (1, 14),
];

/// One knockout game.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Game {
    /// The better seed.
    pub a: u8,
    /// The other school.
    pub b: u8,
    /// The school that goes on to the next round.
    pub winner: u8,
    /// How far `a` leads. Negative means an upset. Zero means that the game ended level, and `a` went
    /// through because of its better season.
    pub lead: f32,
}

impl League {
    /// Plays the bracket. Games come back in order: 2 play-ins, then 8, 4, 2 and the final.
    #[inline]
    pub fn bracket(&self, differences: &[f32; PAIRS], season: &Season) -> [Game; GAMES] {
        let mut rank = [0u8; SCHOOLS];
        for (place, school) in season.seeds.iter().enumerate() {
            rank[*school as usize] = place as u8;
        }
        // The better seed is always written first, and goes through if the game is tied.
        let play = |x: u8, y: u8| {
            let (a, b) = if rank[x as usize] <= rank[y as usize] {
                (x, y)
            } else {
                (y, x)
            };
            let lead = self.lead(differences, a as usize, b as usize);
            Game {
                a,
                b,
                winner: if lead >= 0.0 { a } else { b },
                lead,
            }
        };

        let seeds = &season.seeds;
        let mut games = [Game::default(); GAMES];
        games[0] = play(seeds[15], seeds[16]);
        games[1] = play(seeds[14], seeds[17]);
        let (last_place, second_last) = (games[0].winner, games[1].winner);
        let entrant = |seed: usize| match seed {
            15 => last_place,
            14 => second_last,
            _ => seeds[seed],
        };
        for (i, (high, low)) in FIRST_ROUND.into_iter().enumerate() {
            games[2 + i] = play(entrant(high), entrant(low));
        }

        // Every later round pairs up neighbouring winners: 8 games feed 4, 4 feed 2, 2 feed 1.
        let (mut from, mut to, mut size) = (2, 10, 8);
        while size > 1 {
            for i in 0..size / 2 {
                games[to + i] = play(games[from + 2 * i].winner, games[from + 2 * i + 1].winner);
            }
            from = to;
            size /= 2;
            to += size;
        }
        games
    }

    /// The champion, and the winning margin in the final as a share of the points at stake. A margin of
    /// zero means that the final ended level and the better season decided.
    #[inline]
    pub fn champion(&self, differences: &[f32; PAIRS], stake: f32) -> (u8, f32) {
        if stake <= 0.0 {
            return (NOBODY, 0.0);
        }
        let games = self.bracket(differences, &self.season(differences));
        let last = games[GAMES - 1];
        (last.winner, last.lead.abs() / stake)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{BANDS, Dice, Mix, league::practice_league, stake};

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
        for _ in 0..500 {
            let differences = league.differences(&league.random_mix(&mut dice));
            let games = league.bracket(&differences, &league.season(&differences));
            for game in &games {
                assert_ne!(game.a, game.b);
                assert_eq!(game.winner, if game.lead >= 0.0 { game.a } else { game.b });
            }
            for (from, to, size) in [(2, 10, 8), (10, 14, 4), (14, 16, 2)] {
                for i in 0..size / 2 {
                    let next = games[to + i];
                    let (x, y) = (games[from + 2 * i].winner, games[from + 2 * i + 1].winner);
                    assert!((next.a, next.b) == (x, y) || (next.a, next.b) == (y, x));
                }
            }
        }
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
