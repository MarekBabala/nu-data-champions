//! The doorway to JavaScript. Every function here is one the web page can call.
//!
//! - Version: 2.0.0 (6 edits)
//! - Created by: Marek Babala
//! - Created: 2026-12-24 02:20 CST
//! - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
//! - Last edited: 2026-12-25 03:54 CST by Marek Babala (a tournament takes the number of a draw; all draws at once)
//! - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
//!
//! Purpose: the only door between the web page and the referee.
//!
//! Inputs: from JavaScript: the table of numbers, the one-way flags and a seed, then mixes, school numbers
//! and the numbers of draws.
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

use crate::{
    BANDS, Dice, GAMES, Landscape, League, Mix, NOBODY, SCHOOLS, STOPS, Titles, draw, stake,
};
use wasm_bindgen::prelude::*;

/// The numbers in the score sheet: who stands on each of the 18 lines, how many of its 17 matches each school
/// wins, then 17 games of (upper school, lower school, winner, what decided it, points of the upper, points of the
/// lower). What decided it: 0 the points, 1 the better season, 2 the lot.
const SHEET: usize = 2 * SCHOOLS + 6 * GAMES;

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

    /// The knockout with the draw of this number. Fills the score sheet and returns the champion (255:
    /// nobody, because every fader is at zero).
    pub fn tournament(&mut self, mix: &[f32], number: u32) -> u8 {
        let mix = read(mix);
        let differences = self.league.differences(&mix);
        let season = self.league.season(&differences);
        let lines = draw(number);
        let games = self.league.bracket(&differences, &season, &lines);
        for i in 0..SCHOOLS {
            self.sheet[i] = lines[i] as f32;
            self.sheet[SCHOOLS + i] = season.wins[i];
        }
        let (rows, _) = self.sheet[2 * SCHOOLS..].as_chunks_mut::<6>();
        for (row, game) in rows.iter_mut().zip(&games) {
            let duel = self
                .league
                .duel(game.upper as usize, game.lower as usize, &mix);
            *row = [
                game.upper as f32,
                game.lower as f32,
                game.winner as f32,
                game.reason as u8 as f32,
                duel.points_a,
                duel.points_b,
            ];
        }
        if stake(&mix) <= 0.0 {
            NOBODY
        } else {
            games[GAMES - 1].winner
        }
    }

    /// The same wishes with `count` draws, the first of them with the number `from`: how many titles each of
    /// the 18 schools won. A long row of draws can be asked for piece by piece (rule WEB-3).
    pub fn draws(&self, mix: &[f32], from: u32, count: u32) -> Vec<u32> {
        let mix = read(mix);
        if stake(&mix) <= 0.0 {
            return vec![0; SCHOOLS]; // Nobody has said what matters, so nobody wins.
        }
        let differences = self.league.differences(&mix);
        let season = self.league.season(&differences);
        self.league
            .draws(&differences, &season, from..from.saturating_add(count))
            .to_vec()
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
    /// After `tournament`: the schools on the 18 lines, the wins of the 18 schools, then six numbers for each
    /// of the 17 games: upper school, lower school, winner, what decided it, points of the upper, points of the lower.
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
        let champion = referee.tournament(&mix, 7);
        let sheet = referee.sheet.clone();
        let (table, games) = sheet.split_at(2 * SCHOOLS);
        assert_eq!(table[..SCHOOLS], draw(7).map(f32::from));
        assert_eq!(table[SCHOOLS..].iter().sum::<f32>(), 153.0);
        let (games, rest) = games.as_chunks::<6>();
        assert_eq!((games.len(), rest.len()), (GAMES, 0));
        assert_eq!(games[GAMES - 1][2], champion as f32);
        for [upper, lower, winner, reason, for_upper, for_lower] in games.iter().copied() {
            let lead = referee.duel(upper as usize, lower as usize, &mix);
            assert_eq!(for_upper - for_lower, lead);
            assert_eq!(lead == 0.0, reason > 0.0);
            assert!(lead == 0.0 || winner == if lead > 0.0 { upper } else { lower });
        }
        assert_eq!(referee.tournament(&[0.0; BANDS], 7), NOBODY);
    }

    #[test]
    fn many_draws_are_the_single_ones_added_up() {
        let mut referee = referee();
        let mix = [4.0, 3.0, 0.0, 5.0, 0.0, 2.0, 0.0, 0.0, 6.0, 0.0];
        let mut titles = vec![0; SCHOOLS];
        for number in 1..=300 {
            titles[referee.tournament(&mix, number) as usize] += 1;
        }
        let pieces = [referee.draws(&mix, 1, 100), referee.draws(&mix, 101, 200)];
        let added: Vec<u32> = (0..SCHOOLS).map(|i| pieces[0][i] + pieces[1][i]).collect();
        assert_eq!(added, titles);
        assert_eq!(referee.draws(&[0.0; BANDS], 1, 100), [0; SCHOOLS]);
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
