//! Playing thousands or millions of tournaments to answer one question.
//!
//! - Version: 1.1.2 (3 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:20 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 07:02 CST by Marek Babala (says how long the search for a mix takes)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: answers "what if?" by playing the tournaments instead of guessing.
//!
//! Inputs: a `League` and a mix; for random play also a `Dice` and how many tournaments.
//!
//! Outputs: the champion at every position of every fader, a map over two faders, titles per school, the
//! simplest mix that makes a given school champion, and how often each side of one match wins.
//!
//! Run: `cargo test -p referee search`
//!
//! One tournament takes about a microsecond. That turns questions that sound impossible into
//! something the page can answer while you drag a fader.

use crate::{BANDS, Dice, League, Mix, NOBODY, PAIRS, SCHOOLS, STOPS, TOP, stake};

/// A map over two faders: who is champion at each spot, and how clearly. Row after row.
#[derive(Default)]
pub struct Landscape {
    /// The champion at each spot, or `NOBODY`.
    pub who: Vec<u8>,
    /// The champion's margin in the final at each spot, from 0 to 1.
    pub margin: Vec<f32>,
}

/// Who won how often in a pile of random tournaments.
pub struct Titles {
    /// How many titles each school has won.
    pub won: [f64; SCHOOLS],
    /// For each champion, its winning mixes added up. Shows what those mixes have in common.
    pub lean: Vec<f64>,
}

impl Default for Titles {
    fn default() -> Titles {
        Titles {
            won: [0.0; SCHOOLS],
            lean: vec![0.0; SCHOOLS * BANDS],
        }
    }
}

/// How one match ends when the faders are set at random.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Crowd {
    /// Matches won by the first school.
    pub for_a: u32,
    /// Matches won by the second school.
    pub for_b: u32,
    /// Equal points on both sides, so nobody wins.
    pub undecided: u32,
}

impl League {
    /// "And with other wishes?" Plays the match between `a` and `b` under `count` random mixes and
    /// counts who wins.
    pub fn crowd(&self, a: usize, b: usize, count: u32, dice: &mut Dice) -> Crowd {
        // Look the ten answers up once. After that, a match is ten multiplications.
        let more: Mix = std::array::from_fn(|band| self.has_more(band, a, b));
        let mut crowd = Crowd::default();
        for _ in 0..count {
            let mix = self.random_mix(dice);
            let lead: f32 = mix
                .iter()
                .zip(&more)
                .map(|(fader, sign)| fader * sign)
                .sum();
            if lead > 0.0 {
                crowd.for_a += 1;
            } else if lead < 0.0 {
                crowd.for_b += 1;
            } else {
                crowd.undecided += 1;
            }
        }
        crowd
    }

    /// "What if I moved just this one?" For every fader, the champion at each of its 23
    /// positions while the other nine stay put.
    pub fn scan_tracks(&self, mix: &Mix, tracks: &mut [u8]) {
        let now = self.differences(mix);
        for band in 0..BANDS {
            let others = stake(mix) - mix[band].abs();
            for stop in 0..STOPS {
                let fader = stop as i32 - TOP;
                tracks[band * STOPS + stop] = if fader < self.lowest(band) {
                    NOBODY
                } else {
                    // Only one fader changed, so only its share of the points has to be redone.
                    let step = fader as f32 - mix[band];
                    let mut differences = now;
                    for (difference, more) in differences.iter_mut().zip(&self.more[band]) {
                        *difference += step * more;
                    }
                    self.champion(&differences, others + (fader as f32).abs()).0
                };
            }
        }
    }

    /// Fills an `n` x `n` map for two faders, `x` and `y`. The other eight stay put.
    pub fn landscape(&self, mix: &Mix, x: usize, y: usize, n: usize, map: &mut Landscape) {
        assert!(n >= 2, "a map needs at least two spots on each side");
        map.who.resize(n * n, NOBODY);
        map.margin.resize(n * n, 0.0);
        let mut rest = *mix;
        rest[x] = 0.0;
        rest[y] = 0.0;
        let base = self.differences(&rest);
        let others = stake(&rest);
        let position = |band: usize, spot: usize| {
            let low = self.lowest(band) as f32;
            low + (TOP as f32 - low) * spot as f32 / (n - 1) as f32
        };
        let add = |to: &[f32; PAIRS], band: usize, amount: f32| -> [f32; PAIRS] {
            std::array::from_fn(|pair| to[pair] + amount * self.more[band][pair])
        };
        for row in 0..n {
            let fader_y = position(y, row);
            let along_row = add(&base, y, fader_y);
            for column in 0..n {
                let fader_x = position(x, column);
                let differences = add(&along_row, x, fader_x);
                let stake = others + fader_x.abs() + fader_y.abs();
                let (who, margin) = self.champion(&differences, stake);
                map.who[row * n + column] = who;
                map.margin[row * n + column] = margin;
            }
        }
    }

    /// Plays `count` tournaments, each with a random mix, and adds the results to `titles`.
    pub fn random_tournaments(&self, count: u32, dice: &mut Dice, titles: &mut Titles) {
        for _ in 0..count {
            let mix = self.random_mix(dice);
            let (who, _) = self.champion(&self.differences(&mix), stake(&mix));
            if who == NOBODY {
                continue;
            }
            let who = who as usize;
            titles.won[who] += 1.0;
            for (sum, fader) in titles.lean[who * BANDS..].iter_mut().zip(&mix) {
                *sum += *fader as f64;
            }
        }
    }

    /// "Make my school win." Looks for the simplest mix that crowns `target`: as few faders as
    /// possible, then a clear win with a light touch. `None` if nothing was found.
    ///
    /// Every mix of one or two faders is tried. From three on there are too many, so `tries`
    /// random ones are tested for each number of faders.
    ///
    /// The slowest question here: it can take 20 milliseconds and more, and it cannot be cut into
    /// slices. So a page has to ask it from a Web Worker, or it would freeze (rule WEB-3).
    pub fn easiest_mix_for(&self, target: u8, tries: u32, dice: &mut Dice) -> Option<Mix> {
        let score = |mix: &Mix| -> Option<f32> {
            let (who, margin) = self.champion(&self.differences(mix), stake(mix));
            (who == target && margin > 0.0).then_some(margin * 100.0 - stake(mix) * 0.5)
        };
        let mut best: Option<(Mix, f32)> = None;
        let mut offer = |mix: Mix| {
            if let Some(new) = score(&mix)
                && best.is_none_or(|(_, old)| new > old)
            {
                best = Some((mix, new));
            }
            best.is_some()
        };

        let mut found = false;
        for band in 0..BANDS {
            for fader in (self.lowest(band)..=TOP).filter(|fader| *fader != 0) {
                let mut mix = [0.0; BANDS];
                mix[band] = fader as f32;
                found = offer(mix);
            }
        }
        if !found {
            for a in 0..BANDS {
                for b in a + 1..BANDS {
                    for fader_a in (self.lowest(a)..=TOP).filter(|fader| *fader != 0) {
                        for fader_b in (self.lowest(b)..=TOP).filter(|fader| *fader != 0) {
                            let mut mix = [0.0; BANDS];
                            mix[a] = fader_a as f32;
                            mix[b] = fader_b as f32;
                            found = offer(mix);
                        }
                    }
                }
            }
        }
        let mut faders = 3;
        while !found && faders <= BANDS {
            for _ in 0..tries {
                let mut mix = [0.0; BANDS];
                let mut left = faders;
                while left > 0 {
                    let band = dice.below(BANDS as u32) as usize;
                    if mix[band] != 0.0 {
                        continue;
                    }
                    let push = 1.0 + dice.below(TOP as u32) as f32;
                    let down = self.lowest(band) < 0 && dice.below(2) == 1;
                    mix[band] = if down { -push } else { push };
                    left -= 1;
                }
                found = offer(mix);
            }
            faders += 1;
        }
        best.map(|(mix, _)| mix)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::league::practice_league;

    /// The slow, obvious way to find a champion. The fast ways must agree with it.
    fn plainly(league: &League, mix: &Mix) -> (u8, f32) {
        league.champion(&league.differences(mix), stake(mix))
    }

    #[test]
    fn tracks_agree_with_playing_every_position() {
        let league = practice_league();
        let mut dice = Dice::new(13);
        let mut tracks = vec![0; BANDS * STOPS];
        for _ in 0..40 {
            let mix = league.random_mix(&mut dice);
            league.scan_tracks(&mix, &mut tracks);
            for band in 0..BANDS {
                for fader in league.lowest(band)..=TOP {
                    let mut moved = mix;
                    moved[band] = fader as f32;
                    let seen = tracks[band * STOPS + (fader + TOP) as usize];
                    assert_eq!(seen, plainly(&league, &moved).0);
                }
            }
        }
    }

    #[test]
    fn the_map_agrees_with_playing_every_spot() {
        let league = practice_league();
        let mix = league.random_mix(&mut Dice::new(17));
        let mut map = Landscape::default();
        league.landscape(&mix, 1, 3, STOPS, &mut map);
        for row in 0..STOPS {
            for column in 0..STOPS {
                let mut moved = mix;
                moved[1] = column as f32 - TOP as f32;
                moved[3] = row as f32 - TOP as f32;
                let (who, margin) = plainly(&league, &moved);
                assert_eq!(map.who[row * STOPS + column], who);
                assert!((map.margin[row * STOPS + column] - margin).abs() < 1e-4);
            }
        }
    }

    #[test]
    fn every_random_tournament_has_one_champion() {
        let league = practice_league();
        let mut titles = Titles::default();
        league.random_tournaments(20_000, &mut Dice::new(2), &mut titles);
        let total: f64 = titles.won.iter().sum();
        assert!(
            (19_990.0..=20_000.0).contains(&total),
            "a mix of ten zeros is the only way out"
        );
    }

    #[test]
    fn the_crowd_agrees_with_playing_every_match() {
        let league = practice_league();
        let count = 5_000;
        let crowd = league.crowd(4, 9, count, &mut Dice::new(23));
        assert_eq!(crowd.for_a + crowd.for_b + crowd.undecided, count);
        // The same dice again, but every match told measure by measure.
        let mut dice = Dice::new(23);
        let mut plain = Crowd::default();
        for _ in 0..count {
            match league.duel(4, 9, &league.random_mix(&mut dice)).lead() {
                lead if lead > 0.0 => plain.for_a += 1,
                lead if lead < 0.0 => plain.for_b += 1,
                _ => plain.undecided += 1,
            }
        }
        assert_eq!(crowd, plain);
        assert!(crowd.for_a > 0 && crowd.for_b > 0);
    }

    #[test]
    fn a_found_mix_really_works() {
        let league = practice_league();
        let mut dice = Dice::new(8);
        for school in 0..SCHOOLS as u8 {
            if let Some(mix) = league.easiest_mix_for(school, 2_000, &mut dice) {
                assert_eq!(plainly(&league, &mix).0, school);
            }
        }
        // School 17 has the most in measure 0, so one fader is enough, and one notch of it.
        let mut lightest = [0.0; BANDS];
        lightest[0] = 1.0;
        assert_eq!(league.easiest_mix_for(17, 100, &mut dice), Some(lightest));
    }

    #[test]
    #[should_panic(expected = "at least two spots")]
    fn a_map_of_one_spot_is_no_map() {
        practice_league().landscape(&[1.0; BANDS], 0, 1, 1, &mut Landscape::default());
    }
}
