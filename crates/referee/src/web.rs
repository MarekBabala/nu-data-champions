//! The doorway to JavaScript. Every function here is one the web page can call.
//!
//! - Version: 1.4.1 (5 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:20 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-24 07:02 CST by Marek Babala (says how long the search for a mix takes)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//!
//! Purpose: the only door between the web page and the referee.
//!
//! Inputs: from JavaScript: the table of numbers, the one-way flags and a seed, then mixes and school
//! numbers.
//!
//! Outputs: a lead or a champion as one number. Longer results stay in memory, at the addresses that the
//! `..._ptr` functions give.
//!
//! Run: `scripts/build-wasm.sh referee`, then open the page
//!
//! Only numbers and short lists of numbers go through, never text or objects. Bigger answers are left in
//! this module's memory, and the page reads them where they are, using the addresses from the `..._ptr`
//! functions. Copying them across on every frame would cost more time than working them out.
//!
//! An address is good until the next call. `landscape` makes a new list when the map grows, and any call
//! may need more memory, which can move all of it. So the page asks for the address again each time.

use crate::{BANDS, Dice, GAMES, Landscape, League, Mix, NOBODY, SCHOOLS, STOPS, Titles, stake};
use wasm_bindgen::prelude::*;

/// The numbers in the score sheet: wins, points and seeds of 18 schools, then 17 games of
/// (better seed, other school, winner, lead).
const SHEET: usize = 3 * SCHOOLS + 4 * GAMES;

/// The referee, as JavaScript sees it: one league, its dice, and room for the longer answers.
#[wasm_bindgen]
pub struct Referee {
    league: League,
    dice: Dice,
    sheet: Vec<f32>,
    rounds: Vec<f32>,
    tracks: Vec<u8>,
    map: Landscape,
    titles: Titles,
    found: Vec<f32>,
}

#[wasm_bindgen]
extern "C" {
    /// `console.error` in JavaScript.
    #[wasm_bindgen(js_namespace = console)]
    fn error(message: &str);
}

/// Runs by itself when the browser has loaded this program. From then on, if something here has to stop
/// (Rust says it "panics"), the reason stands in the browser's console and not just "unreachable".
#[wasm_bindgen(start)]
fn explain_yourself() {
    std::panic::set_hook(Box::new(|reason| error(&reason.to_string())));
}

fn read(mix: &[f32]) -> Mix {
    mix.try_into().expect("a mix is ten fader positions")
}

#[wasm_bindgen]
impl Referee {
    /// `values`: 18 schools x 10 measures, school by school, `NaN` where a number is missing.
    /// `one_way`: 1 for measures whose fader only goes up. `seed`: where the dice start.
    #[wasm_bindgen(constructor)]
    pub fn new(values: &[f64], one_way: &[u8], seed: u32) -> Referee {
        Referee {
            league: League::new(values, one_way),
            dice: Dice::new(seed as u64),
            sheet: vec![0.0; SHEET],
            rounds: vec![0.0; BANDS + 2],
            tracks: vec![NOBODY; BANDS * STOPS],
            map: Landscape::default(),
            titles: Titles::default(),
            found: vec![0.0; BANDS],
        }
    }

    /// One match. Fills `rounds` with the points of each measure (positive for school `a`,
    /// negative for `b`) and then the two totals. Returns the lead of `a`.
    pub fn duel(&mut self, a: usize, b: usize, mix: &[f32]) -> f32 {
        let duel = self.league.duel(a, b, &read(mix));
        for round in duel.rounds {
            self.rounds[round.band] = round.points;
        }
        self.rounds[BANDS] = duel.points_a;
        self.rounds[BANDS + 1] = duel.points_b;
        duel.lead()
    }

    /// The smallest move of one fader that would hand the match to the other school. Fills
    /// `found` with the mix after that move. False if no single fader can do it.
    pub fn tipping_point(&mut self, a: usize, b: usize, mix: &[f32]) -> bool {
        let mix = read(mix);
        let tip = self.league.tipping_point(a, b, &mix);
        if let Some(tip) = tip {
            self.found.copy_from_slice(&mix);
            self.found[tip.band] = tip.fader;
        }
        tip.is_some()
    }

    /// A full season and bracket. Fills the score sheet and returns the champion (255: nobody).
    pub fn tournament(&mut self, mix: &[f32]) -> u8 {
        let mix = read(mix);
        let differences = self.league.differences(&mix);
        let season = self.league.season(&differences);
        let games = self.league.bracket(&differences, &season);
        for school in 0..SCHOOLS {
            self.sheet[school] = season.wins[school];
            self.sheet[SCHOOLS + school] = season.points[school];
            self.sheet[2 * SCHOOLS + school] = season.seeds[school] as f32;
        }
        let (lines, _) = self.sheet[3 * SCHOOLS..].as_chunks_mut::<4>();
        for (line, game) in lines.iter_mut().zip(&games) {
            *line = [game.a as f32, game.b as f32, game.winner as f32, game.lead];
        }
        if stake(&mix) <= 0.0 {
            NOBODY
        } else {
            games[GAMES - 1].winner
        }
    }

    /// For every fader, the champion at each of its 23 positions.
    pub fn scan_tracks(&mut self, mix: &[f32]) {
        self.league.scan_tracks(&read(mix), &mut self.tracks);
    }

    /// An `n` x `n` map of champions and margins over faders `x` and `y`.
    pub fn landscape(&mut self, mix: &[f32], x: usize, y: usize, n: usize) {
        self.league.landscape(&read(mix), x, y, n, &mut self.map);
    }

    /// Plays `count` random tournaments and adds them to the title count.
    pub fn random_tournaments(&mut self, count: u32) {
        self.league
            .random_tournaments(count, &mut self.dice, &mut self.titles);
    }

    /// One match under `count` random mixes: wins for `a`, wins for `b`, and draws. Only three
    /// numbers, so these are simply handed over.
    pub fn crowd(&mut self, a: usize, b: usize, count: u32) -> Vec<u32> {
        let crowd = self.league.crowd(a, b, count, &mut self.dice);
        vec![crowd.for_a, crowd.for_b, crowd.undecided]
    }

    /// Sets the title count back to zero, for example when the faders have moved.
    pub fn forget_titles(&mut self) {
        self.titles.won.fill(0.0);
        self.titles.lean.fill(0.0);
    }

    /// Looks for the simplest mix that makes `school` champion. False if none was found. Can take
    /// 20 milliseconds and more, so call it from a Web Worker (rule WEB-3).
    pub fn easiest_mix_for(&mut self, school: u8, tries: u32) -> bool {
        let mix = self.league.easiest_mix_for(school, tries, &mut self.dice);
        if let Some(mix) = mix {
            self.found.copy_from_slice(&mix);
        }
        mix.is_some()
    }

    /// After `duel`: the points of the ten measures, then the two totals.
    pub fn rounds_ptr(&self) -> *const f32 {
        self.rounds.as_ptr()
    }
    /// After `tournament`: 18 wins, 18 points, 18 seeds, then four numbers for each of the 17 games:
    /// better seed, other school, winner, lead.
    pub fn sheet_ptr(&self) -> *const f32 {
        self.sheet.as_ptr()
    }
    /// After `scan_tracks`: 23 champions for each of the ten faders, from the lowest position up.
    pub fn tracks_ptr(&self) -> *const u8 {
        self.tracks.as_ptr()
    }
    /// After `landscape`: the champion at each spot, row after row.
    pub fn map_who_ptr(&self) -> *const u8 {
        self.map.who.as_ptr()
    }
    /// After `landscape`: the margin at each spot, row after row.
    pub fn map_margin_ptr(&self) -> *const f32 {
        self.map.margin.as_ptr()
    }
    /// After `random_tournaments`: the titles of the 18 schools.
    pub fn titles_ptr(&self) -> *const f64 {
        self.titles.won.as_ptr()
    }
    /// After `random_tournaments`: for each school, its winning mixes added up, fader by fader.
    pub fn lean_ptr(&self) -> *const f64 {
        self.titles.lean.as_ptr()
    }
    /// After `tipping_point` or `easiest_mix_for` said true: the ten fader positions.
    pub fn found_ptr(&self) -> *const f32 {
        self.found.as_ptr()
    }
}

// Rust runs these without a browser: the doorway is made of ordinary functions.
#[cfg(test)]
mod tests {
    use super::*;

    fn referee() -> Referee {
        let mut dice = Dice::new(12);
        let values: Vec<f64> = (0..SCHOOLS * BANDS)
            .map(|_| dice.below(1000) as f64)
            .collect();
        Referee::new(&values, &[0; BANDS], 1)
    }

    #[test]
    fn the_score_sheet_holds_what_the_page_expects() {
        let mut referee = referee();
        let mix = [3.0, -2.0, 5.0, 0.0, 1.0, -7.0, 11.0, 4.0, 0.0, 6.0];
        let champion = referee.tournament(&mix);
        let (table, games) = referee.sheet.split_at(3 * SCHOOLS);
        assert_eq!(table[..SCHOOLS].iter().sum::<f32>(), 153.0);
        let mut seeds = table[2 * SCHOOLS..].to_vec();
        seeds.sort_by(f32::total_cmp);
        assert!(seeds.iter().enumerate().all(|(i, seed)| *seed == i as f32));
        assert_eq!(games.len(), 4 * GAMES);
        assert_eq!(games[4 * (GAMES - 1) + 2], champion as f32);
        assert_eq!(referee.tournament(&[0.0; BANDS]), NOBODY);
    }

    #[test]
    fn the_totals_follow_the_ten_rounds() {
        let mut referee = referee();
        let lead = referee.duel(3, 8, &[2.0; BANDS]);
        let (rounds, totals) = referee.rounds.split_at(BANDS);
        assert_eq!(rounds.iter().sum::<f32>(), lead);
        assert_eq!(totals[0] - totals[1], lead);
    }

    #[test]
    fn forgetting_the_titles_leaves_them_where_they_are() {
        let mut referee = referee();
        let before = (referee.titles_ptr(), referee.lean_ptr());
        referee.random_tournaments(50);
        assert!(referee.titles.won.iter().sum::<f64>() > 0.0);
        referee.forget_titles();
        assert_eq!(referee.titles.won.iter().sum::<f64>(), 0.0);
        assert_eq!((referee.titles_ptr(), referee.lean_ptr()), before);
    }

    #[test]
    #[should_panic(expected = "a mix is ten fader positions")]
    fn nine_faders_are_not_enough() {
        referee().duel(0, 1, &[1.0; BANDS - 1]);
    }
}
